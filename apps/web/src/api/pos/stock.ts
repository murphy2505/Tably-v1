import http from "../../services/http";

// Minimal stock/sold-out endpoints; adjust to backend routes when available
const base = "/core/catalog/products";

export async function apiAdjustStock(productId: string, delta: number): Promise<{ ok: boolean }> {
  try {
    await http.post(`${base}/${productId}/stock-adjust`, { delta });
    return { ok: true };
  } catch (e) {
    return { ok: false };
  }
}

export async function apiSetSoldOut(productId: string, soldOut: boolean): Promise<{ ok: boolean }> {
  try {
    await http.put(`${base}/${productId}/sold-out`, { soldOut });
    return { ok: true };
  } catch (e) {
    return { ok: false };
  }
}
