import http from "../services/http";

export type OpeningWindow = { start: string; end: string; breaks?: Array<{ start: string; end: string }> };
export type OpeningHours = { id: string; tenantId: string; slotMinutes: number; prepMinutes: number };
export type OpeningHoursRule = { id: string; tenantId: string; dayOfWeek: number; isClosed: boolean; windows: OpeningWindow[] };
export type OpeningHoursException = { id: string; tenantId: string; startDate: string; endDate: string; isClosed: boolean; windows?: OpeningWindow[]; note?: string };

export async function ohGet(): Promise<{ hours: OpeningHours | null; rules: OpeningHoursRule[] }> {
  const res = await http.get("/core/opening-hours");
  return { hours: res.data?.hours || null, rules: res.data?.rules || [] };
}

export async function ohPut(payload: { slotMinutes: number; prepMinutes: number }): Promise<OpeningHours> {
  const res = await http.put("/core/opening-hours", payload);
  return res.data?.data;
}

export async function ohGetRules(): Promise<OpeningHoursRule[]> {
  const res = await http.get("/core/opening-hours/rules");
  return res.data?.rules || [];
}

export async function ohPutRules(rules: Array<{ dayOfWeek: number; isClosed: boolean; windows: OpeningWindow[] }>): Promise<OpeningHoursRule[]> {
  const res = await http.put("/core/opening-hours/rules", rules);
  return res.data?.rules || [];
}

export async function ohListExceptions(): Promise<OpeningHoursException[]> {
  const res = await http.get("/core/opening-hours/exceptions");
  return res.data?.exceptions || [];
}

export async function ohCreateException(payload: { startDate: string; endDate: string; isClosed: boolean; windows?: OpeningWindow[]; note?: string }): Promise<OpeningHoursException> {
  const res = await http.post("/core/opening-hours/exceptions", payload);
  return res.data?.data;
}

export async function ohUpdateException(id: string, patch: Partial<{ startDate: string; endDate: string; isClosed: boolean; windows?: OpeningWindow[]; note?: string }>): Promise<OpeningHoursException> {
  const res = await http.put(`/core/opening-hours/exceptions/${id}`, patch);
  return res.data?.data;
}

export async function ohDeleteException(id: string): Promise<void> {
  await http.delete(`/core/opening-hours/exceptions/${id}`);
}
