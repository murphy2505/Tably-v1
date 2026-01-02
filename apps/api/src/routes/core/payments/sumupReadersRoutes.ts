import { Router, Request, Response } from "express";
import { getTenantIdFromRequest } from "../../../tenant";
import { sumupRequest, resolveMerchantContext } from "../../../services/sumup";

const router = Router();

router.get("/", async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantIdFromRequest(req);
    if (!tenantId) return res.status(400).json({ error: { message: "TENANT_REQUIRED" } });

    const ctx = (await resolveMerchantContext(tenantId)) || null;
    const merchantCode = ctx?.merchantCode || (process.env.SUMUP_MERCHANT_CODE || "").trim();
    if (!merchantCode) {
      return res.status(401).json({ code: "SUMUP_ERROR", message: "token mist scope/terminal API niet toegestaan", details: "Merchant code ontbreekt" });
    }

    try {
      const data = await sumupRequest<any>(tenantId, "GET", `/v0.1/merchants/${encodeURIComponent(merchantCode)}/readers`);
      const items = Array.isArray(data) ? data : (data?.items || data?.readers || []);
      const readers = (items || []).map((r: any) => ({ id: r?.id || r?.reader_id || r?.serial_number || r?.uuid, label: r?.label || r?.location || "Terminal", readerId: r?.serial_number || r?.reader_id || r?.id, status: r?.status || r?.state || null }));
      return res.json({ readers });
    } catch (err: any) {
      const msg = String(err?.message || err);
      const m = msg.match(/SUMUP_HTTP_(\d+):\s*(.*)$/);
      if (m) {
        const code = parseInt(m[1], 10);
        const details = m[2];
        console.warn("[sumup readers] upstream error", { code, details: details?.slice?.(0, 400) });
        if (code === 401 || code === 403) {
          return res.status(code).json({ code: "SUMUP_ERROR", message: "token mist scope/terminal API niet toegestaan", details });
        }
        if (code === 404) {
          return res.json({ readers: [] });
        }
        const status = code >= 400 && code < 600 ? code : 502;
        return res.status(status).json({ code: "SUMUP_ERROR", message: "SumUp API fout", details });
      }
      return res.status(502).json({ code: "SUMUP_ERROR", message: "Onbekende SumUp fout", details: msg });
    }
  } catch (e: any) {
    return res.status(500).json({ error: { message: "READERS_ENDPOINT_FAILED", details: e?.message || String(e) } });
  }
});

export default router;
