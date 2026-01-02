import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { getTenantIdFromRequest } from "../../tenant";
import { createCheckout, getCheckout } from "../../services/sumup/sumupClient";
import { prisma } from "../../lib/prisma";
import { createHostedCheckout, getCheckout as svcGetCheckout, getSoloCheckoutStatus, listReaders, mapSumUpToAttemptStatus, pairReader as svcPairReader, createSoloCheckout as svcCreateSoloCheckout, sumupRequest } from "../../services/sumup";
import { getTenantIdFromRequest } from "../../tenant";

export const sumupRouter = Router();
async function resolveTenantSumupToken(tenantId: string): Promise<string | undefined> {
  try {
    const settings = await prisma.tenantSettings.findUnique({ where: { tenantId } });
    const payments = (settings?.payments as any) || {};
    const sumup = payments.sumup || {};
    const token = sumup.accessToken as string | undefined;
    return token;
  } catch {
    return undefined;
  }
}

// SumUp settings per-tenant stored in TenantSettings.payments.sumup
sumupRouter.get("/settings", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    if (!tenantId) return res.status(400).json({ error: { message: "TENANT_REQUIRED" } });
    const settings = await prisma.tenantSettings.findUnique({ where: { tenantId } });
    const payments = (settings?.payments as any) || {};
    const sumup = payments.sumup || {};
    res.json({ ok: true, sumup });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_SETTINGS_READ_FAILED", details: e?.message || String(e) } });
  }
});

sumupRouter.put("/settings", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    if (!tenantId) return res.status(400).json({ error: { message: "TENANT_REQUIRED" } });
    const input = (req.body || {}) as any;
    const existing = await prisma.tenantSettings.findUnique({ where: { tenantId } });
    const payments = (existing?.payments as any) || {};
    const next = { ...payments, sumup: { ...(payments.sumup || {}), ...input } };
    const updated = existing
      ? await prisma.tenantSettings.update({ where: { tenantId }, data: { payments: next } })
      : await prisma.tenantSettings.create({ data: { tenantId, openingHours: {}, closures: {}, payments: next } as any });
    res.json({ ok: true, sumup: (updated.payments as any)?.sumup || {} });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_SETTINGS_WRITE_FAILED", details: e?.message || String(e) } });
  }
});

sumupRouter.post("/checkout", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const { orderId } = (req.body || {}) as { orderId?: string };
    if (!orderId) return res.status(400).json({ error: { message: "VALIDATION_ERROR", details: { orderId } } });
    if (!tenantId) return res.status(400).json({ error: { message: "TENANT_REQUIRED" } });

    if (!prisma) throw new Error("PRISMA_NOT_INITIALIZED");
    const order = await prisma.order.findFirst({ where: { id: orderId, tenantId } });
    if (!order) {
      let foundTenantId: string | undefined = undefined;
      try {
        const anyOrder = await prisma.order.findFirst({ where: { id: orderId } });
        if (anyOrder) foundTenantId = (anyOrder as any).tenantId;
      } catch {}
      return res.status(404).json({ error: { message: "ORDER_NOT_FOUND", details: { orderId, tenantId, foundTenantId } } });
    }

    const amountCents = order.totalInclVatCents || order.subtotalExclVatCents || 0;
    const reference = `${tenantId}:${orderId}`;
    const description = `Order ${order.receiptLabel || order.draftLabel || orderId}`;

    // Idempotency: if a checkout was already created for this order, reuse its provider checkout id stored on the order
    if ((order as any).paymentRef) {
      console.log("[sumup] create", { tenantId, orderId, amountCents, reused: true, checkoutId: (order as any).paymentRef });
      try {
        const token = await resolveTenantSumupToken(tenantId);
        const existing = await getCheckout((order as any).paymentRef, token);
        return res.json({ ok: true, provider: "SUMUP", providerCheckoutId: (order as any).paymentRef, status: existing.status, checkoutUrl: existing.url });
      } catch {
        return res.json({ ok: true, provider: "SUMUP", providerCheckoutId: (order as any).paymentRef, status: order.status });
      }
    }

    const token = await resolveTenantSumupToken(tenantId);
    const checkout = await createCheckout({ amountCents, currency: "EUR", reference, description }, token);
    // Store the provider checkout id on the order for reuse/polling
    await prisma.order.update({ where: { id: orderId }, data: { paymentRef: checkout.id } });

    console.log("[sumup] create", {
      tenantId,
      orderId,
      amountCents,
      reused: false,
      checkoutId: checkout.id,
    });

    res.json({ ok: true, provider: "SUMUP", providerCheckoutId: checkout.id, status: checkout.status, checkoutUrl: checkout.url });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_FAILED", details: e?.message || String(e) } });
  }
});

sumupRouter.get("/checkout/:providerCheckoutId", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const providerCheckoutId = String(req.params.providerCheckoutId);
    if (!prisma) throw new Error("PRISMA_NOT_INITIALIZED");
    const token = tenantId ? await resolveTenantSumupToken(tenantId) : undefined;
    const checkout = await getCheckout(providerCheckoutId, token);

    // Try to find the order by stored paymentRef (provider checkout id)
    let order = await prisma.order.findFirst({ where: { tenantId, paymentRef: providerCheckoutId } });
    // Fallback: parse reference to derive orderId, then attach paymentRef if missing
    if (!order) {
      const ref = checkout.reference || "";
      const parts = ref.split(":");
      const orderId = parts.length >= 2 ? parts[1] : "";
      if (orderId) {
        order = await prisma.order.findFirst({ where: { id: orderId, tenantId } });
        if (order && !order.paymentRef) {
          await prisma.order.update({ where: { id: orderId }, data: { paymentRef: providerCheckoutId } });
        }
      }
    }

    console.log("[sumup] poll", {
      tenantId,
      checkoutId: providerCheckoutId,
      prevStatus: order?.status,
      nextStatus: checkout.status,
      orderId: order?.id,
    });

    if (checkout.status === "PAID" && order?.id) {
      await prisma.order.update({ where: { id: order.id }, data: { status: "PAID" as any, paidAt: new Date(), paymentMethod: "CARD", paymentRef: providerCheckoutId } });
    }

    res.json({ providerCheckoutId, status: checkout.status });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_FAILED", details: e?.message || String(e) } });
  }
});

// OAuth start — return authorize URL
sumupRouter.get("/oauth/start", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    if (!tenantId) return res.status(400).json({ error: { message: "TENANT_REQUIRED" } });
    const clientId = process.env.SUMUP_CLIENT_ID || "";
    const redirectUri = process.env.SUMUP_REDIRECT_URL || "";
    if (!clientId || !redirectUri) return res.status(400).json({ error: { message: "SUMUP_OAUTH_ENV_REQUIRED" } });
    const scopes = encodeURIComponent(["payments.checkouts.read", "payments.checkouts.write", "user.profile.read"].join(" "));
    const authorizeUrl = `https://api.sumup.com/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scopes}&state=${encodeURIComponent(tenantId)}`;
    res.json({ ok: true, authorizeUrl });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_OAUTH_START_FAILED", details: e?.message || String(e) } });
  }
});

// OAuth callback — exchange code for access token and store in TenantSettings.payments.sumup
sumupRouter.get("/oauth/callback", async (req, res) => {
  try {
    const code = String(req.query.code || "");
    const stateTenantId = String(req.query.state || "");
    if (!code || !stateTenantId) return res.status(400).json({ error: { message: "SUMUP_OAUTH_CODE_OR_STATE_MISSING" } });
    const clientId = process.env.SUMUP_CLIENT_ID || "";
    const clientSecret = process.env.SUMUP_CLIENT_SECRET || "";
    const redirectUri = process.env.SUMUP_REDIRECT_URL || "";
    if (!clientId || !clientSecret || !redirectUri) return res.status(400).json({ error: { message: "SUMUP_OAUTH_ENV_REQUIRED" } });

    const tokenRes = await fetch("https://api.sumup.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
      }),
    } as any);
    if (!tokenRes.ok) {
      const txt = await tokenRes.text().catch(() => "");
      return res.status(500).json({ error: { message: "SUMUP_OAUTH_TOKEN_FAILED", details: txt } });
    }
    const tokenJson = await tokenRes.json();
    const accessToken = tokenJson.access_token as string | undefined;
    if (!accessToken) return res.status(500).json({ error: { message: "SUMUP_OAUTH_TOKEN_EMPTY" } });

    const existing = await prisma.tenantSettings.findUnique({ where: { tenantId: stateTenantId } });
    const payments = (existing?.payments as any) || {};
    const next = { ...payments, sumup: { ...(payments.sumup || {}), accessToken } };
    const updated = existing
      ? await prisma.tenantSettings.update({ where: { tenantId: stateTenantId }, data: { payments: next } })
      : await prisma.tenantSettings.create({ data: { tenantId: stateTenantId, openingHours: {}, closures: {}, payments: next } as any });
    // Redirect back to settings page with success flag (Loyverse-like flow)
    const uiOrigin = process.env.UI_ORIGIN || "";
    const uiRedirect = uiOrigin ? `${uiOrigin}/settings/sumup?connected=1` : "";
    if (uiRedirect) {
      return res.redirect(uiRedirect);
    }
    // Fallback: JSON payload if UI origin is not configured
    res.json({ ok: true, saved: !!updated, connected: true });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_OAUTH_CALLBACK_FAILED", details: e?.message || String(e) } });
  }
});

// Test connection — perform a lightweight authenticated request
sumupRouter.get("/test", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    if (!tenantId) return res.status(400).json({ error: { message: "TENANT_REQUIRED" } });
    const token = await resolveTenantSumupToken(tenantId);
    if (!token && !process.env.SUMUP_ACCESS_TOKEN && !process.env.SUMUP_API_KEY) {
      return res.status(400).json({ error: { message: "SUMUP_TOKEN_MISSING" } });
    }
    // Fetch recent checkouts (limit=1) just to validate token
    const resp = await fetch("https://api.sumup.com/v0.1/checkouts?limit=1", {
      method: "GET",
      headers: { Authorization: `Bearer ${token || process.env.SUMUP_ACCESS_TOKEN || process.env.SUMUP_API_KEY}` },
    } as any);
    const ok = resp.ok;
    const json = await resp.json().catch(() => ({}));
    if (!ok) return res.status(500).json({ error: { message: "SUMUP_TEST_FAILED", details: json } });
    res.json({ ok: true, details: json });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_TEST_FAILED", details: e?.message || String(e) } });
  }
});

// ===== Webshop Hosted Checkout (start + status) =====
sumupRouter.post("/shop/start", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const { orderId } = req.body || {};
    if (!tenantId || !orderId) return res.status(400).json({ error: { message: "VALIDATION_ERROR" } });
    const order = await prisma.order.findFirst({ where: { id: orderId, tenantId } });
    if (!order) return res.status(404).json({ error: { message: "ORDER_NOT_FOUND" } });
    const amountCents = order.totalInclVatCents || order.subtotalExclVatCents || 0;
    // Idempotent: reuse latest pending attempt
    let attempt = await prisma.paymentAttempt.findFirst({ where: { tenantId, orderId, provider: "SUMUP", channel: "WEBSHOP", method: "HOSTED", status: { in: ["PENDING", "REQUIRES_ACTION", "PROCESSING"] } }, orderBy: { createdAt: "desc" } as any });
    if (!attempt) {
      attempt = await prisma.paymentAttempt.create({ data: { tenantId, orderId, provider: "SUMUP" as any, channel: "WEBSHOP" as any, method: "HOSTED" as any, amountCents, currency: "EUR", status: "REQUIRES_ACTION" as any } });
    }
    const checkoutRef = attempt.sumupCheckoutRef || `order-${orderId}`;
    const returnUrl = (process.env.PUBLIC_WEB_URL || "") + `/pay/sumup/return?orderId=${encodeURIComponent(orderId)}`;
    const hosted = await createHostedCheckout(tenantId, { amountCents, currency: "EUR", checkoutRef, returnUrl, description: `Order ${order.receiptLabel || order.draftLabel || orderId}` });
    const updated = await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { sumupCheckoutId: hosted.checkoutId, sumupCheckoutRef: checkoutRef, sumupHostedUrl: hosted.hostedUrl, raw: hosted.raw } });
    res.json({ redirectUrl: updated.sumupHostedUrl, attemptId: updated.id });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_HOSTED_START_FAILED", details: e?.message || String(e) } });
  }
});

sumupRouter.get("/shop/status/:orderId", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const orderId = String(req.params.orderId);
    if (!tenantId) return res.status(400).json({ error: { message: "TENANT_REQUIRED" } });
    const attempt = await prisma.paymentAttempt.findFirst({ where: { tenantId, orderId, provider: "SUMUP", channel: "WEBSHOP", method: "HOSTED" }, orderBy: { createdAt: "desc" } as any });
    if (!attempt) return res.json({ status: "PENDING", paid: false, attempt: null });
    let status: any = attempt.status;
    if (attempt.sumupCheckoutId) {
      const co = await svcGetCheckout(tenantId, attempt.sumupCheckoutId);
      status = mapSumUpToAttemptStatus(co?.status);
      if (status !== attempt.status) {
        await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: status as any, raw: co } });
      }
    }
    if (status === "SUCCEEDED") {
      const existing = await prisma.order.findFirst({ where: { id: orderId, tenantId } });
      if (existing && existing.status !== "PAID") {
        await prisma.order.update({ where: { id: orderId }, data: { status: "PAID" as any, paidAt: new Date(), paymentMethod: "CARD", paymentRef: attempt.sumupCheckoutId || attempt.sumupClientTxnId || attempt.id } });
      }
    }
    res.json({ status, paid: status === "SUCCEEDED", attempt });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_HOSTED_STATUS_FAILED", details: e?.message || String(e) } });
  }
});

// ===== POS Solo: readers and transactions =====
sumupRouter.post("/core/readers/pair", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const { pairingCode, label } = req.body || {};
    if (!tenantId || !pairingCode || !label) return res.status(400).json({ error: { message: "VALIDATION_ERROR" } });
    const reader = await svcPairReader(tenantId, { pairingCode, label });
    res.json({ reader });
  } catch (e: any) {
    const msg = String(e?.message || e);
    if (/SUMUP_MERCHANT_CODE_REQUIRED/.test(msg)) {
      return res.status(400).json({ error: { message: "MERCHANT_CODE_REQUIRED", details: "Vul je SumUp merchant code in bij Instellingen → SumUp" } });
    }
    const m = msg.match(/SUMUP_HTTP_(\d+):\s*(.*)$/);
    if (m) {
      const code = parseInt(m[1], 10);
      const details = m[2];
      const status = code >= 400 && code < 600 ? code : 500;
      return res.status(status).json({ error: { message: "SUMUP_API_ERROR", code, details } });
    }
    res.status(500).json({ error: { message: "SUMUP_PAIR_FAILED", details: msg } });
  }
});

// Removed: readers listing under /api/payments/sumup/core/readers to avoid double-prefixed paths.

sumupRouter.post("/core/solo/start", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const { orderId, readerId } = req.body || {};
    if (!tenantId || !orderId || !readerId) return res.status(400).json({ error: { message: "VALIDATION_ERROR" } });
    const order = await prisma.order.findFirst({ where: { id: orderId, tenantId } });
    if (!order) return res.status(404).json({ error: { message: "ORDER_NOT_FOUND" } });
    const amountCents = order.totalInclVatCents || order.subtotalExclVatCents || 0;
    const idempotencyKey = `${tenantId}:${orderId}:${amountCents}:${readerId}:SOLO`;
    // Reuse existing pending attempt by idempotencyKey
    let attempt = await prisma.paymentAttempt.findFirst({ where: { tenantId, idempotencyKey, status: { in: ["PENDING", "REQUIRES_ACTION", "PROCESSING"] } as any }, orderBy: { createdAt: "desc" } as any });
    if (!attempt) {
      attempt = await prisma.paymentAttempt.create({ data: { tenantId, orderId, provider: "SUMUP" as any, channel: "POS" as any, method: "SOLO" as any, amountCents, currency: "EUR", status: "PROCESSING" as any, sumupReaderId: readerId, idempotencyKey } });
    }
    // Only create checkout when we don't have a client txn yet
    if (!attempt.sumupClientTxnId) {
      const { clientTransactionId } = await svcCreateSoloCheckout(tenantId, { readerId, amountCents, currency: "EUR", description: `Order ${order.receiptLabel || order.draftLabel || orderId}`, reference: `pos-${orderId}`, idempotencyKey } as any);
      attempt = await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { sumupClientTxnId: clientTransactionId } });
    }
    res.json({ attemptId: attempt.id, clientTransactionId: attempt.sumupClientTxnId });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_SOLO_START_FAILED", details: e?.message || String(e) } });
  }
});

sumupRouter.get("/core/solo/status", async (req, res) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const attemptId = String(req.query.attemptId || "");
    if (!tenantId || !attemptId) return res.status(400).json({ error: { message: "VALIDATION_ERROR" } });
    const attempt = await prisma.paymentAttempt.findFirst({ where: { id: attemptId, tenantId } });
    if (!attempt || !attempt.sumupReaderId || !attempt.sumupClientTxnId) return res.status(404).json({ error: { message: "ATTEMPT_NOT_FOUND" } });
    const st = await getSoloCheckoutStatus(tenantId, { readerId: attempt.sumupReaderId, clientTransactionId: attempt.sumupClientTxnId });
    const mapped = mapSumUpToAttemptStatus(st?.status);
    if (mapped !== attempt.status) {
      await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: mapped as any, raw: st } });
    }
    if (mapped === "SUCCEEDED") {
      const order = await prisma.order.findFirst({ where: { id: attempt.orderId, tenantId } });
      if (order && order.status !== "PAID") {
        await prisma.order.update({ where: { id: order.id }, data: { status: "PAID" as any, paidAt: new Date(), paymentMethod: "CARD", paymentRef: attempt.sumupClientTxnId || attempt.id } });
      }
    }
    res.json({ status: mapped, attempt });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_SOLO_STATUS_FAILED", details: e?.message || String(e) } });
  }
});

export default sumupRouter;

// ===== Mirror routes to match Terminal Payments spec (start/poll/cancel) =====
