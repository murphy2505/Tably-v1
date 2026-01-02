import { prisma } from "../../lib/prisma";

type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

export async function getSumUpConnection(tenantId: string) {
  let conn: any = null;
  try {
    const delegate = (prisma as any).sumUpConnection;
    if (delegate && typeof delegate.findUnique === "function") {
      conn = await delegate.findUnique({ where: { tenantId } });
    }
  } catch {}
  if (conn) return conn;
  // Fallback: try legacy TenantSettings.payments.sumup
  const settings = await prisma.tenantSettings.findUnique({ where: { tenantId } });
  const sumup = ((settings?.payments as any)?.sumup) || {};
  if (sumup?.accessToken) {
    return {
      id: "legacy",
      tenantId,
      accessToken: sumup.accessToken as string,
      refreshToken: (sumup.refreshToken as string | undefined) || null,
      tokenExpiresAt: null,
      merchantCode: (sumup.merchantCode as string | undefined) || null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any;
  }
  return null;
}

async function refreshTokenIfNeeded(tenantId: string) {
  // Placeholder: if refreshToken/tokenExpiresAt stored, exchange and update
  const conn = await prisma.sumUpConnection.findUnique({ where: { tenantId } });
  if (!conn) return null;
  const expiresAt = conn.tokenExpiresAt ? new Date(conn.tokenExpiresAt).getTime() : 0;
  const now = Date.now();
  if (expiresAt && now < expiresAt - 60_000) return conn; // valid for >60s
  if (!conn.refreshToken) return conn; // cannot refresh; use current
  const params = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: conn.refreshToken,
    client_id: process.env.SUMUP_CLIENT_ID || "",
    client_secret: process.env.SUMUP_CLIENT_SECRET || "",
  });
  const resp = await fetch("https://api.sumup.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: params as any } as any);
  if (!resp.ok) return conn;
  const json = await resp.json();
  const accessToken = json.access_token as string | undefined;
  const refreshToken = (json.refresh_token as string | undefined) || conn.refreshToken;
  const expiresIn = Number(json.expires_in || 0);
  const tokenExpiresAt = expiresIn ? new Date(Date.now() + expiresIn * 1000) : null;
  const updated = await prisma.sumUpConnection.update({ where: { tenantId }, data: { accessToken: accessToken || conn.accessToken, refreshToken, tokenExpiresAt } });
  return updated;
}

export async function sumupRequest<T = any>(tenantId: string, method: HttpMethod, path: string, body?: any, headers?: Record<string, string>): Promise<T> {
  const base = "https://api.sumup.com";
  const fresh = await refreshTokenIfNeeded(tenantId);
  const conn = fresh || (await getSumUpConnection(tenantId));
  const token = conn?.accessToken || process.env.SUMUP_ACCESS_TOKEN || process.env.SUMUP_API_KEY || "";
  const resp = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(headers || {}) },
    body: body ? JSON.stringify(body) : undefined,
  } as any);
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`SUMUP_HTTP_${resp.status}: ${text}`);
  }
  return resp.json() as Promise<T>;
}

/** Resolve merchant context (e.g., merchantCode) from SumUp profile and persist per-tenant. */
export async function resolveMerchantContext(tenantId: string): Promise<{ merchantCode: string; merchantId?: string } | null> {
  const existing = await getSumUpConnection(tenantId);
  if (existing?.merchantCode) {
    return { merchantCode: existing.merchantCode as string, merchantId: (existing as any)?.merchantId || undefined };
  }
  try {
    const profile: any = await sumupRequest<any>(tenantId, "GET", "/v0.1/me");
    const merchantCode = (profile?.merchant_code || profile?.merchantCode || profile?.merchant?.code || "").trim();
    const merchantId = (profile?.merchant_id || profile?.merchant?.id || profile?.id || undefined) as string | undefined;
    if (!merchantCode) return null;
    try {
      const delegate = (prisma as any).sumUpConnection;
      if (delegate?.upsert) {
        await delegate.upsert({
          where: { tenantId },
          update: { merchantCode: merchantCode, merchantId: merchantId || undefined },
          create: {
            tenantId,
            accessToken: existing?.accessToken || process.env.SUMUP_ACCESS_TOKEN || process.env.SUMUP_API_KEY || "",
            merchantCode: merchantCode,
            merchantId: merchantId || undefined,
          },
        });
      }
    } catch {}
    return { merchantCode, merchantId };
  } catch {
    return null;
  }
}

export async function createHostedCheckout(tenantId: string, input: { amountCents: number; currency?: string; checkoutRef: string; returnUrl?: string; description?: string }) {
  const currency = input.currency || "EUR";
  const amount = input.amountCents / 100;
  const payload: any = {
    amount,
    currency,
    checkout_reference: input.checkoutRef,
    checkout_description: input.description || input.checkoutRef,
  };
  if (input.returnUrl) payload.return_url = input.returnUrl;
  const data = await sumupRequest<any>(tenantId, "POST", "/v0.1/checkouts", payload);
  return { checkoutId: data?.id || data?.checkout_id || data?.uuid, hostedUrl: data?.checkout_url || data?.url, raw: data };
}

export async function getCheckout(tenantId: string, checkoutId: string) {
  const data = await sumupRequest<any>(tenantId, "GET", `/v0.1/checkouts/${encodeURIComponent(checkoutId)}`);
  return data;
}

export async function pairReader(tenantId: string, input: { pairingCode: string; label: string }) {
  const ctx = (await resolveMerchantContext(tenantId)) || null;
  const merchantCode = ctx?.merchantCode || process.env.SUMUP_MERCHANT_CODE || "";
  if (!merchantCode) throw new Error("SUMUP_MERCHANT_CODE_REQUIRED");
  const data = await sumupRequest<any>(tenantId, "POST", `/v0.1/merchants/${encodeURIComponent(merchantCode)}/readers`, { pairing_code: input.pairingCode });
  const readerId = data?.id || data?.reader_id || data?.serial_number || input.pairingCode;
  const reader = await prisma.sumUpReader.upsert({
    where: { tenantId_readerId: { tenantId, readerId } },
    update: { label: input.label, status: data?.status || null, lastSeenAt: new Date() },
    create: { tenantId, label: input.label, readerId, status: data?.status || null, lastSeenAt: new Date() },
  });
  return reader;
}

export async function listReaders(tenantId: string) {
  return prisma.sumUpReader.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } });
}

export async function createSoloCheckout(tenantId: string, input: { readerId: string; amountCents: number; currency?: string; description?: string; reference: string; idempotencyKey?: string }) {
  const ctx = (await resolveMerchantContext(tenantId)) || null;
  const merchantCode = ctx?.merchantCode || process.env.SUMUP_MERCHANT_CODE || "";
  if (!merchantCode) throw new Error("SUMUP_MERCHANT_CODE_REQUIRED");
  const currency = input.currency || "EUR";
  const amount = input.amountCents / 100;
  const payload: any = {
    amount,
    currency,
    description: input.description || input.reference,
    reference: input.reference,
  };
  const headers: Record<string, string> = {};
  if (input.idempotencyKey) headers["Idempotency-Key"] = input.idempotencyKey;
  const data = await sumupRequest<any>(tenantId, "POST", `/v0.1/merchants/${encodeURIComponent(merchantCode)}/readers/${encodeURIComponent(input.readerId)}/checkout`, payload, headers);
  const clientTxnId = data?.client_transaction_id || data?.id;
  return { clientTransactionId: clientTxnId, raw: data };
}

export async function getSoloCheckoutStatus(tenantId: string, input: { readerId: string; clientTransactionId: string }) {
  const ctx = (await resolveMerchantContext(tenantId)) || null;
  const merchantCode = ctx?.merchantCode || process.env.SUMUP_MERCHANT_CODE || "";
  if (!merchantCode) throw new Error("SUMUP_MERCHANT_CODE_REQUIRED");
  const data = await sumupRequest<any>(tenantId, "GET", `/v0.1/merchants/${encodeURIComponent(merchantCode)}/readers/${encodeURIComponent(input.readerId)}/checkouts/${encodeURIComponent(input.clientTransactionId)}`);
  return data;
}

export function mapSumUpToAttemptStatus(status?: string): "PENDING" | "REQUIRES_ACTION" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "CANCELED" {
  const s = (status || "").toUpperCase();
  if (s === "PAID" || s === "SUCCESS" || s === "SUCCEEDED") return "SUCCEEDED";
  if (s === "FAILED" || s === "DECLINED") return "FAILED";
  if (s === "CANCELED" || s === "CANCELLED") return "CANCELED";
  if (s === "PENDING" || s === "CREATED") return "PROCESSING";
  return "PROCESSING";
}
