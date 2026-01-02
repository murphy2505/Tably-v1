import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { getTenantIdFromRequest } from "../../tenant";
import { notFound, validationError } from "../../lib/http";
import { resolveWindowsForDay, excludeBreaks } from "../openingHours/controller";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function clampDateRange(from: Date, to: Date) {
  if (to < from) return [to, from];
  return [from, to];
}

function startOfDay(d: Date) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function endOfDay(d: Date) { const x = new Date(d); x.setHours(23,59,59,999); return x; }

function parseHHmmToMinutes(hhmm: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr), m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m)) return null;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export async function listDay(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const dateStr = String(req.query.date || "");
    const ok = isoDate.safeParse(dateStr);
    if (!ok.success) return validationError(res, [{ path: ["date"], message: "YYYY-MM-DD" }]);
    const [y, m, d] = dateStr.split("-").map((x) => Number(x));
    const day = new Date(y, m - 1, d);
    const from = startOfDay(day);
    const to = endOfDay(day);

    const orders = await prisma.order.findMany({
      where: { tenantId, pickupAt: { gte: from, lte: to } },
      orderBy: { pickupAt: "asc" },
      select: {
        id: true, label: true, status: true, type: true, source: true,
        pickupAt: true, readyAt: true, customerId: true,
        subtotalExclVatCents: true, totalInclVatCents: true,
      },
    });

    const blocks = await prisma.planningBlock.findMany({
      where: { tenantId, startAt: { lte: to }, endAt: { gte: from } },
      orderBy: { startAt: "asc" },
    });

    const cfg = await prisma.openingHours.findUnique({ where: { tenantId } });
    let windows = await resolveWindowsForDay(tenantId, day);
    windows = windows || [];
    return res.json({ orders, blocks, opening: { slotMinutes: cfg?.slotMinutes ?? 10, prepMinutes: cfg?.prepMinutes ?? 10, windowsResolvedForDay: windows } });
  } catch (err) {
    console.error("[planning.listDay]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function listRange(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const fromIso = String(req.query.from || "");
    const toIso = String(req.query.to || "");
    const from = new Date(fromIso);
    const to = new Date(toIso);
    const [f, t] = clampDateRange(from, to);

    const orders = await prisma.order.findMany({
      where: { tenantId, pickupAt: { gte: f, lte: t } },
      orderBy: { pickupAt: "asc" },
      select: { id: true, label: true, status: true, type: true, source: true, pickupAt: true, readyAt: true, customerId: true },
    });

    const blocks = await prisma.planningBlock.findMany({ where: { tenantId, startAt: { lte: t }, endAt: { gte: f } }, orderBy: { startAt: "asc" } });
    return res.json({ orders, blocks });
  } catch (err) {
    console.error("[planning.listRange]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

const blockSchema = z.object({
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  kind: z.enum(["CLOSED", "NO_PICKUP", "NO_WEBSHOP", "CAPACITY_LIMIT"]),
  capacityLimit: z.number().int().min(0).optional(),
  note: z.string().max(200).optional(),
});

export async function createBlock(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const parsed = blockSchema.safeParse(req.body || {});
    if (!parsed.success) return validationError(res, parsed.error.issues as any);
    const data = parsed.data;
    const block = await prisma.planningBlock.create({
      data: {
        tenantId,
        startAt: new Date(data.startAt),
        endAt: new Date(data.endAt),
        kind: data.kind as any,
        capacityLimit: data.capacityLimit,
        note: data.note,
      },
    });
    return res.json({ data: block });
  } catch (err) {
    console.error("[planning.createBlock]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function updateBlock(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const id = String(req.params.id);
    const existing = await prisma.planningBlock.findFirst({ where: { id, tenantId } });
    if (!existing) return notFound(res);
    const parsed = blockSchema.partial().safeParse(req.body || {});
    if (!parsed.success) return validationError(res, parsed.error.issues as any);
    const data = parsed.data;
    const block = await prisma.planningBlock.update({
      where: { id },
      data: {
        startAt: data.startAt ? new Date(data.startAt) : existing.startAt,
        endAt: data.endAt ? new Date(data.endAt) : existing.endAt,
        kind: (data.kind ?? existing.kind) as any,
        capacityLimit: data.capacityLimit ?? existing.capacityLimit,
        note: data.note ?? existing.note,
      },
    });
    return res.json({ data: block });
  } catch (err) {
    console.error("[planning.updateBlock]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function deleteBlock(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const id = String(req.params.id);
    const existing = await prisma.planningBlock.findFirst({ where: { id, tenantId } });
    if (!existing) return notFound(res);
    const del = await prisma.planningBlock.delete({ where: { id } });
    return res.json({ data: del });
  } catch (err) {
    console.error("[planning.deleteBlock]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function availability(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const dateStr = String(req.query.date || "");
    const ok = isoDate.safeParse(dateStr);
    if (!ok.success) return validationError(res, [{ path: ["date"], message: "YYYY-MM-DD" }]);
    const [y, m, d] = dateStr.split("-").map((x) => Number(x));
    const day = new Date(y, m - 1, d);
    const kind = String(req.query.kind || "").toUpperCase(); // WEBSHOP|AFHAAL optional

    // Determine opening hours from OpeningHours + Rules/Exceptions, with fallback to tenant settings
    const cfg = await prisma.openingHours.findUnique({ where: { tenantId } });
    const slotSize = cfg?.slotMinutes ?? 10;
    const prepMinutes = cfg?.prepMinutes ?? 10;
    let ranges = await resolveWindowsForDay(tenantId, day);
    ranges = excludeBreaks(ranges);
    if (!ranges || ranges.length === 0) {
      const settings = await prisma.tenantSettings.findUnique({ where: { tenantId } });
      const hours = (settings?.openingHours as any)?.days || {};
      const dow = day.getDay();
      const r2 = Array.isArray(hours?.[String(dow)]) ? hours[String(dow)] : [{ start: "11:30", end: "21:00" }];
      ranges = r2 as any;
    }

    const blocks = await prisma.planningBlock.findMany({
      where: { tenantId, startAt: { lte: endOfDay(day) }, endAt: { gte: startOfDay(day) } },
    });

    // Generate slots within opening ranges based on slotSize
    const slots: Array<{ time: string; disabled: boolean; reasons: string[]; count: number }> = [];
    for (const r of ranges) {
      const sm = parseHHmmToMinutes((r as any).start) ?? 0;
      const em = parseHHmmToMinutes((r as any).end) ?? (21 * 60);
      for (let mnt = sm; mnt < em; mnt += slotSize) {
        const h = Math.floor(mnt / 60);
        const m2 = mnt % 60;
        const label = `${String(h).padStart(2, "0")}:${String(m2).padStart(2, "0")}`;
        const slotStart = new Date(day); slotStart.setHours(h, m2, 0, 0);
        const slotEnd = new Date(slotStart); slotEnd.setMinutes(slotEnd.getMinutes() + slotSize);
        // Active blocks intersecting
        const active = blocks.filter((b) => b.startAt <= slotEnd && b.endAt > slotStart);
        const reasons = active.map((b) => b.kind);
        // Capacity count
        const count = await prisma.order.count({ where: { tenantId, pickupAt: { gte: slotStart, lt: slotEnd } } });
        let disabled = false;
        if (reasons.includes("CLOSED" as any)) disabled = true;
        if (kind === "AFHAAL" && reasons.includes("NO_PICKUP" as any)) disabled = true;
        if (kind === "WEBSHOP" && reasons.includes("NO_WEBSHOP" as any)) disabled = true;
        // Prep-time: disable past slots earlier than now+prep
        const nowPlusPrep = new Date(Date.now() + prepMinutes * 60000);
        if (slotStart < nowPlusPrep) disabled = true;
        // Capacity block applies limit
        const cap = active.find((b) => b.kind === "CAPACITY_LIMIT" as any)?.capacityLimit ?? null;
        if (cap != null && count >= cap) disabled = true;
        slots.push({ time: label, disabled, reasons, count });
      }
    }

    return res.json({ date: dateStr, slots });
  } catch (err) {
    console.error("[planning.availability]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}
