import { Router } from "express";
import { asyncHandler, validationError, notFound } from "../../lib/http";
import { prisma } from "../../lib/prisma";
import { getTenantIdFromRequest } from "../../tenant";
import { z } from "zod";

export const floorplanRouter = Router();

// GET /core/floorplan (tenant-scoped): versioned data blob
floorplanRouter.get("/core/floorplan", asyncHandler(async (req, res) => {
  const tenantId = getTenantIdFromRequest(req);
  if (!tenantId) return res.status(400).json({ error: { message: "TENANT_REQUIRED" } });
  const fp = await prisma.floorplan.findFirst({ where: { tenantId } });
  if (!fp) return res.json({ floorplan: { id: null, tenantId, name: "Standaard", version: 1, data: [], layoutJson: [] } });
  // Backwards compatibility: use data if present, else layoutJson
  const data = (fp as any).data ?? (fp as any).layoutJson ?? [];
  return res.json({ floorplan: { id: fp.id, tenantId, name: fp.name, version: (fp as any).version ?? 1, data } });
}));

// PUT /core/floorplan (tenant-scoped): save data blob and bump version
floorplanRouter.put("/core/floorplan", asyncHandler(async (req, res) => {
  const tenantId = getTenantIdFromRequest(req);
  if (!tenantId) return res.status(400).json({ error: { message: "TENANT_REQUIRED" } });
  const Body = z.object({ name: z.string().min(1).optional(), data: z.any(), version: z.number().int().nonnegative() });
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error.issues);

  const existing = await prisma.floorplan.findFirst({ where: { tenantId } });
  // Optimistic locking: require matching version, otherwise return 409 with latest
  const currentVersion = (existing as any)?.version ?? 1;
  if (existing && parsed.data.version !== currentVersion) {
    return res.status(409).json({
      error: { message: "VERSION_CONFLICT", expected: parsed.data.version, latest: currentVersion },
      floorplan: { id: existing.id, tenantId, name: existing.name, version: currentVersion, data: (existing as any).data ?? (existing as any).layoutJson ?? [] }
    });
  }
  const nextVersion = currentVersion + 1;
  const payload: any = { data: parsed.data.data, version: nextVersion };
  if (parsed.data.name) payload.name = parsed.data.name;

  let saved;
  if (existing) {
    saved = await prisma.floorplan.update({ where: { tenantId }, data: payload });
  } else {
    saved = await prisma.floorplan.create({ data: { tenantId, name: parsed.data.name ?? "Standaard", data: parsed.data.data, version: nextVersion } });
  }
  return res.json({ floorplan: { id: saved.id, tenantId, name: saved.name, version: saved.version, data: (saved as any).data } });
}));
