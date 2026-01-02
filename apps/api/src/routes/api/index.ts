import { Router } from "express";
import { resolveMerchantContext } from "../../services/sumup";
import sumupTerminalRouter from "../core/payments/sumupTerminalRoutes";

const apiRouter = Router();

// Dev-only: debug route listing canonical and alias bases
apiRouter.get("/debug/routes", async (req, res) => {
  const aliasEnabled = process.env.ENABLE_SUMUP_ALIAS === "true";
  const busyWindowMs = parseInt(process.env.TERMINAL_BUSY_WINDOW_MS || "45000", 10);
  const tenantId = String(req.headers["x-tenant-id"] || "");
  let sumupMerchantCodePresent = false;
  let sumupMerchantIdPresent = false;
  if (tenantId) {
    try {
      const ctx = await resolveMerchantContext(tenantId);
      sumupMerchantCodePresent = !!ctx?.merchantCode;
      sumupMerchantIdPresent = !!ctx?.merchantId;
    } catch {}
  }
  res.json({
    canonicalBase: "/core/payments/sumup/terminal",
    aliasEnabled,
    aliasBase: aliasEnabled ? "/api/payments/sumup/terminal" : undefined,
    busyWindowMs,
    idempotencyExample: "tenantId:...:orderId:...:amountCents:...:EUR:TERMINAL:...",
    sumupMerchantCodePresent,
    sumupMerchantIdPresent,
  });
});

// Optional alias for terminal payments under /api (backwards compat)
if (process.env.ENABLE_SUMUP_ALIAS === "true") {
  apiRouter.use("/payments/sumup/terminal", sumupTerminalRouter);
}

export default apiRouter;
