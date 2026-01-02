import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { getTenantIdFromRequest } from "../../tenant";
import { validationError, notFound } from "../../lib/http";

export const putHoursSchema = z.object({ slotMinutes: z.number().int().min(5).max(60), prepMinutes: z.number().int().min(0).max(120) });
export const windowSchema = z.object({ start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/), breaks: z.array(z.object({ start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/) })).optional() });
export const rulesSchema = z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6), isClosed: z.boolean(), windows: z.array(windowSchema) }));

export async function getOpeningHours(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const hours = await prisma.openingHours.findUnique({ where: { tenantId } });
    const rules = await prisma.openingHoursRule.findMany({ where: { tenantId }, orderBy: { dayOfWeek: "asc" } });
    return res.json({ hours, rules });
  } catch (err) {
    console.error("[openingHours.get]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function putOpeningHours(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const parsed = putHoursSchema.safeParse(req.body || {});
    if (!parsed.success) return validationError(res, parsed.error.issues as any);
    const { slotMinutes, prepMinutes } = parsed.data;
    const up = await prisma.openingHours.upsert({
      where: { tenantId },
      update: { slotMinutes, prepMinutes },
      create: { tenantId, slotMinutes, prepMinutes },
    });
    return res.json({ data: up });
  } catch (err) {
    console.error("[openingHours.put]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function getRules(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const rules = await prisma.openingHoursRule.findMany({ where: { tenantId }, orderBy: { dayOfWeek: "asc" } });
    return res.json({ rules });
  } catch (err) {
    console.error("[openingHours.getRules]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function putRules(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const parsed = rulesSchema.safeParse(req.body || []);
    if (!parsed.success) return validationError(res, parsed.error.issues as any);
    // Replace all rules for tenant
    await prisma.openingHoursRule.deleteMany({ where: { tenantId } });
    const created = await prisma.openingHoursRule.createMany({ data: parsed.data.map(r => ({ tenantId, dayOfWeek: r.dayOfWeek, isClosed: r.isClosed, windows: r.windows as any })) });
    const rules = await prisma.openingHoursRule.findMany({ where: { tenantId }, orderBy: { dayOfWeek: "asc" } });
    return res.json({ rules, count: created.count });
  } catch (err) {
    console.error("[openingHours.putRules]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

const excCreateSchema = z.object({ startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), isClosed: z.boolean(), windows: z.array(windowSchema).optional(), note: z.string().max(200).optional() });
const excUpdateSchema = excCreateSchema.partial();

export async function listExceptions(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const ex = await prisma.openingHoursException.findMany({ where: { tenantId }, orderBy: { startDate: "asc" } });
    return res.json({ exceptions: ex });
  } catch (err) {
    console.error("[openingHours.listExceptions]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function createException(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const parsed = excCreateSchema.safeParse(req.body || {});
    if (!parsed.success) return validationError(res, parsed.error.issues as any);
    const { startDate, endDate, isClosed, windows, note } = parsed.data;
    const s = new Date(startDate + "T00:00:00.000Z");
    const e = new Date(endDate + "T23:59:59.999Z");
    const created = await prisma.openingHoursException.create({ data: { tenantId, startDate: s, endDate: e, isClosed, windows: windows as any, note } });
    return res.json({ data: created });
  } catch (err) {
    console.error("[openingHours.createException]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function updateException(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const id = String(req.params.id);
    const existing = await prisma.openingHoursException.findFirst({ where: { id, tenantId } });
    if (!existing) return notFound(res);
    const parsed = excUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) return validationError(res, parsed.error.issues as any);
    const d = parsed.data;
    const updated = await prisma.openingHoursException.update({
      where: { id },
      data: {
        startDate: d.startDate ? new Date(d.startDate + "T00:00:00.000Z") : existing.startDate,
        endDate: d.endDate ? new Date(d.endDate + "T23:59:59.999Z") : existing.endDate,
        isClosed: d.isClosed ?? existing.isClosed,
        windows: (d.windows as any) ?? existing.windows,
        note: d.note ?? existing.note,
      },
    });
    return res.json({ data: updated });
  } catch (err) {
    console.error("[openingHours.updateException]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export async function deleteException(req: Request, res: Response) {
  try {
    const tenantId = getTenantIdFromRequest(req);
    const id = String(req.params.id);
    const existing = await prisma.openingHoursException.findFirst({ where: { id, tenantId } });
    if (!existing) return notFound(res);
    const del = await prisma.openingHoursException.delete({ where: { id } });
    return res.json({ data: del });
  } catch (err) {
    console.error("[openingHours.deleteException]", err);
    return res.status(500).json({ error: { message: "INTERNAL_ERROR" } });
  }
}

export type OpeningWindow = { start: string; end: string; breaks?: Array<{ start: string; end: string }> };

function parseHHmmToMinutes(hhmm: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr), m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m)) return null;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export async function resolveWindowsForDay(tenantId: string, date: Date): Promise<OpeningWindow[]> {
  const dayStart = new Date(date); dayStart.setHours(0,0,0,0);
  const dayEnd = new Date(date); dayEnd.setHours(23,59,59,999);
  // Exceptions override
  const ex = await prisma.openingHoursException.findMany({ where: { tenantId, startDate: { lte: dayEnd }, endDate: { gte: dayStart } }, orderBy: { startDate: "asc" } });
  if (ex.length > 0) {
    const e = ex[0];
    if (e.isClosed) return [];
    if (e.windows) return (e.windows as any) || [];
  }
  // Week rule fallback
  const dow = date.getDay(); // 0..6, JS: 0=Sun
  // Convert JS Sunday(0) to our 0=Mon..6=Sun by mapping
  const mapDow = dow === 0 ? 6 : dow - 1;
  const rule = await prisma.openingHoursRule.findFirst({ where: { tenantId, dayOfWeek: mapDow } });
  if (!rule) return [{ start: "11:30", end: "21:00" }];
  if (rule.isClosed) return [];
  return (rule.windows as any) || [];
}

export function excludeBreaks(windows: OpeningWindow[]): OpeningWindow[] {
  // Expand breaks by splitting windows into non-break segments
  const out: OpeningWindow[] = [];
  for (const w of windows) {
    const baseStart = parseHHmmToMinutes(w.start) ?? 0;
    const baseEnd = parseHHmmToMinutes(w.end) ?? 0;
    let segments: Array<{ s: number; e: number }> = [{ s: baseStart, e: baseEnd }];
    for (const br of (w.breaks || [])) {
      const bs = parseHHmmToMinutes(br.start) ?? 0;
      const be = parseHHmmToMinutes(br.end) ?? 0;
      segments = segments.flatMap(seg => {
        if (be <= seg.s || bs >= seg.e) return [seg];
        const left = bs > seg.s ? { s: seg.s, e: bs } : null;
        const right = be < seg.e ? { s: be, e: seg.e } : null;
        return [left, right].filter(Boolean) as any;
      });
    }
    for (const seg of segments) {
      if (seg.e > seg.s) {
        const h1 = String(Math.floor(seg.s / 60)).padStart(2, "0");
        const m1 = String(seg.s % 60).padStart(2, "0");
        const h2 = String(Math.floor(seg.e / 60)).padStart(2, "0");
        const m2 = String(seg.e % 60).padStart(2, "0");
        out.push({ start: `${h1}:${m1}`, end: `${h2}:${m2}` });
      }
    }
  }
  return out;
}
