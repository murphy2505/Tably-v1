import http from "../services/http";

export type PlanningBlockKind = "CLOSED" | "NO_PICKUP" | "NO_WEBSHOP" | "CAPACITY_LIMIT";
export type PlanningBlock = {
  id: string;
  tenantId: string;
  startAt: string;
  endAt: string;
  kind: PlanningBlockKind;
  capacityLimit?: number | null;
  note?: string | null;
};

export type PlanningOrder = {
  id: string;
  label?: string | null;
  status: string;
  type?: string | null;
  source?: string | null;
  pickupAt?: string | null;
  readyAt?: string | null;
  customerId?: string | null;
  subtotalExclVatCents?: number;
  totalInclVatCents?: number;
};

export async function apiGetPlanningDay(date: string): Promise<{ orders: PlanningOrder[]; blocks: PlanningBlock[] }> {
  const res = await http.get(`/core/planning/day`, { params: { date } });
  return { orders: res.data?.orders || [], blocks: res.data?.blocks || [] };
}

export async function apiGetAvailability(date: string, kind?: "WEBSHOP" | "AFHAAL"): Promise<{ date: string; slots: Array<{ time: string; disabled: boolean; reasons: string[]; count: number }> }> {
  const res = await http.get(`/core/planning/availability`, { params: { date, kind } });
  return res.data;
}

export async function apiCreateBlock(payload: { startAt: string; endAt: string; kind: PlanningBlockKind; capacityLimit?: number; note?: string }): Promise<PlanningBlock> {
  const res = await http.post(`/core/planning/blocks`, payload);
  return res.data?.data;
}

export async function apiUpdateBlock(id: string, payload: Partial<{ startAt: string; endAt: string; kind: PlanningBlockKind; capacityLimit?: number; note?: string }>): Promise<PlanningBlock> {
  const res = await http.put(`/core/planning/blocks/${id}`, payload);
  return res.data?.data;
}

export async function apiDeleteBlock(id: string): Promise<void> {
  await http.delete(`/core/planning/blocks/${id}`);
}
