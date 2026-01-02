import http from "../services/http";
import type { OrderDTO } from "./pos/orders";

export type KdsStatus = "PENDING_ACCEPT" | "IN_PROGRESS" | "READY";

export async function apiKdsList(date: string): Promise<{ date: string; settings: { prepMinutes: number; slotMinutes: number }; orders: OrderDTO[] }> {
  const res = await http.get(`/core/kds`, { params: { date } });
  return res.data;
}

export async function apiKdsSetStatus(orderId: string, nextStatus: KdsStatus): Promise<OrderDTO> {
  const res = await http.put<{ order: OrderDTO }>(`/core/orders/${orderId}/kds-status`, { nextStatus });
  return res.data.order;
}
