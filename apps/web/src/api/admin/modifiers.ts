import http from "../../services/http";

export type ModifierOption = { id: string; name: string; priceDeltaCents: number; isActive?: boolean; sortOrder?: number };
export type ModifierGroup = { id: string; name: string; minSelect: number; maxSelect: number; isActive?: boolean; sortOrder?: number; options: ModifierOption[] };

export async function listGroups(): Promise<ModifierGroup[]> {
  const res = await http.get<{ groups: ModifierGroup[] }>("/core/modifiers/groups");
  return res.data?.groups ?? [];
}

export async function createGroup(input: { name: string; minSelect?: number; maxSelect?: number; sortOrder?: number; isActive?: boolean }): Promise<ModifierGroup> {
  const res = await http.post<{ group: ModifierGroup }>("/core/modifiers/groups", input);
  return res.data?.group as any;
}

export async function updateGroup(id: string, input: Partial<{ name: string; minSelect: number; maxSelect: number; sortOrder: number; isActive: boolean }>): Promise<ModifierGroup> {
  const res = await http.put<{ group: ModifierGroup }>(`/core/modifiers/groups/${id}`, input);
  return res.data?.group as any;
}

export async function createOption(groupId: string, input: { name: string; priceDeltaCents: number; sortOrder?: number; isActive?: boolean }): Promise<ModifierOption> {
  const res = await http.post<{ option: ModifierOption }>(`/core/modifiers/groups/${groupId}/options`, input);
  return res.data?.option as any;
}

export async function updateOption(id: string, input: Partial<{ name: string; priceDeltaCents: number; sortOrder: number; isActive: boolean }>): Promise<ModifierOption> {
  const res = await http.put<{ option: ModifierOption }>(`/core/modifiers/options/${id}`, input);
  return res.data?.option as any;
}

export async function deleteOption(id: string): Promise<void> {
  await http.delete(`/core/modifiers/options/${id}`);
}
