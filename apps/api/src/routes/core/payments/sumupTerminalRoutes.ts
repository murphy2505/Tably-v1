import { Router, Request, Response } from "express";
import { prisma } from "../../../lib/prisma";
import { getTenantIdFromRequest } from "../../../tenant";
import { createSoloCheckout as svcCreateSoloCheckout, getSoloCheckoutStatus, mapSumUpToAttemptStatus } from "../../../services/sumup";

function normalizeKey(key: string): string {
  return String(key || "").replace(/\s+/g, "");
}

export async function terminalStart(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const { orderId, terminalId } = (req.body || {}) as { orderId?: string; terminalId?: string };
    if (!tenantId || !orderId || !terminalId) return res.status(400).json({ error: { message: "VALIDATION_ERROR" } });

    const order = await prisma.order.findFirst({ where: { id: orderId, tenantId } });
    if (!order) return res.status(404).json({ error: { message: "ORDER_NOT_FOUND" } });

    const amountCents = order.totalInclVatCents || order.subtotalExclVatCents || 0;
    if (!amountCents || amountCents <= 0) return res.status(400).json({ error: { message: "AMOUNT_REQUIRED", details: { amountCents } } });
    if ((order.status as any) === "PAID") return res.status(409).json({ error: { message: "ORDER_ALREADY_PAID" } });

    // Terminal busy lock: avoid overlapping transactions on same terminal
    const busyWindowMs = parseInt(process.env.TERMINAL_BUSY_WINDOW_MS || "45000", 10);
    const busy = await (prisma as any).paymentAttempt.findFirst({
      where: {
        tenantId,
        sumupReaderId: terminalId,
        status: { in: ["PENDING", "REQUIRES_ACTION", "PROCESSING"] as any },
      },
      orderBy: { createdAt: "desc" as any },
    });
    if (busy) {
      const ageMs = Date.now() - new Date(busy.createdAt).getTime();
      if (ageMs < busyWindowMs) {
        return res.status(409).json({ error: { message: "TERMINAL_BUSY", details: { attemptId: busy.id, ageMs } } });
      }
    }

    const rawKey = `tenantId:${tenantId}:orderId:${orderId}:amountCents:${amountCents}:EUR:TERMINAL:${terminalId}`;
    const baseKey = normalizeKey(rawKey);
    if (process.env.NODE_ENV !== "production" && /\s/.test(baseKey)) {
      console.error("[sumup-terminal] idempotencyKey contains whitespace after normalization");
    }
    if (process.env.NODE_ENV !== "production") {
      console.log("[sumup-terminal] start", { tenantId, orderId, terminalId, idempotencyKey: baseKey });
    }
    // Reuse latest pending/in-progress attempt with same base idempotency key
    let attempt = await (prisma as any).paymentAttempt.findFirst({
      where: { tenantId, idempotencyKey: baseKey, status: { in: ["PENDING", "REQUIRES_ACTION", "PROCESSING"] as any } },
      orderBy: { createdAt: "desc" as any },
    });

    // If existing attempt ended, create a new attempt with incremented retry suffix
    if (!attempt) {
      const priorAttempts = await (prisma as any).paymentAttempt.findMany({ where: { tenantId, idempotencyKey: { startsWith: baseKey } as any }, orderBy: { createdAt: "desc" as any } });
      const retryCount = (priorAttempts || []).length;
      const idempotencyKey = normalizeKey(retryCount === 0 ? baseKey : `${baseKey}:retry:${retryCount}`);
      if (process.env.NODE_ENV !== "production") {
        console.log("[sumup-terminal] createAttempt", { idempotencyKey });
      }
      attempt = await (prisma as any).paymentAttempt.create({
        data: {
          tenantId,
          orderId,
          provider: "SUMUP" as any,
          channel: "POS" as any,
          method: "SOLO" as any,
          amountCents,
          currency: "EUR",
          status: "PROCESSING" as any,
          sumupReaderId: terminalId,
          idempotencyKey,
        },
      });
    }

    // Create SumUp checkout if not yet associated
    if (!attempt.sumupClientTxnId) {
      const { clientTransactionId } = await svcCreateSoloCheckout(tenantId, {
        readerId: terminalId,
        amountCents,
        currency: "EUR",
        description: `Order ${order.receiptLabel || order.draftLabel || orderId}`,
        reference: `pos-${orderId}`,
        idempotencyKey: attempt.idempotencyKey,
      } as any);
      if (process.env.NODE_ENV !== "production") {
        console.log("[sumup-terminal] sumupClientTxn", { clientTransactionId, attemptId: attempt.id });
      }
      attempt = await (prisma as any).paymentAttempt.update({ where: { id: attempt.id }, data: { sumupClientTxnId: clientTransactionId } });
    }

    res.json({ attemptId: attempt.id, sumupPaymentId: attempt.sumupClientTxnId, status: attempt.status, amountCents });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_TERMINAL_START_FAILED", details: e?.message || String(e) } });
  }
}

export async function terminalStatus(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const attemptId = String(req.params.attemptId || "");
    if (!tenantId || !attemptId) return res.status(400).json({ error: { message: "VALIDATION_ERROR" } });

    const attempt = await (prisma as any).paymentAttempt.findFirst({ where: { id: attemptId, tenantId } });
    if (!attempt || !attempt.sumupReaderId || !attempt.sumupClientTxnId) return res.status(404).json({ error: { message: "ATTEMPT_NOT_FOUND" } });

    const st = await getSoloCheckoutStatus(tenantId, { readerId: attempt.sumupReaderId, clientTransactionId: attempt.sumupClientTxnId });
    const mapped = mapSumUpToAttemptStatus(st?.status);

    if (mapped !== attempt.status) {
      await (prisma as any).paymentAttempt.update({ where: { id: attempt.id }, data: { status: mapped as any, raw: st } });
    }

    if (mapped === "SUCCEEDED") {
      const order = await prisma.order.findFirst({ where: { id: attempt.orderId, tenantId } });
      if (order && order.status !== "PAID") {
        await prisma.order.update({ where: { id: order.id }, data: { status: "PAID" as any, paidAt: new Date(), paymentMethod: "CARD", paymentRef: attempt.sumupClientTxnId || attempt.id } });
      }
    }

    res.json({ status: mapped, attempt });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_TERMINAL_STATUS_FAILED", details: e?.message || String(e) } });
  }
}

export async function terminalCancel(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const attemptId = String(req.params.attemptId || "");
    if (!tenantId || !attemptId) return res.status(400).json({ error: { message: "VALIDATION_ERROR" } });

    const attempt = await (prisma as any).paymentAttempt.findFirst({ where: { id: attemptId, tenantId } });
    if (!attempt) return res.status(404).json({ error: { message: "ATTEMPT_NOT_FOUND" } });

    const updated = await (prisma as any).paymentAttempt.update({ where: { id: attempt.id }, data: { status: "CANCELED" as any } });
    res.json({ attempt: updated, status: updated.status });
  } catch (e: any) {
    res.status(500).json({ error: { message: "SUMUP_TERMINAL_CANCEL_FAILED", details: e?.message || String(e) } });
  }
}

const router = Router();
router.post("/start", terminalStart);
router.get("/:attemptId", terminalStatus);
router.post("/:attemptId/cancel", terminalCancel);
export default router;
