import { useCallback } from "react";
import { usePosSession } from "./posSessionStore";
import { apiBookOrder } from "../api/pos/tables";
import { apiCreateOrder, apiUpdateOrder, type OrderDTO } from "../api/pos/orders";

export type AttachTablePayload = {
  tableId: string;
  tableLabel?: string;
  bookingName?: string;
  partySize?: string | number;
  reservationAt?: string;
};

function buildPartyNote(name?: string, size?: string | number, resAt?: string): string | null {
  const parts: string[] = [];
  if (name && String(name).trim().length) parts.push(`Naam: ${String(name).trim()}`);
  if (size && String(size).trim().length) parts.push(`Aantal: ${String(size).trim()}`);
  if (resAt && String(resAt).trim().length) parts.push(`Reservering: ${String(resAt).trim()}`);
  return parts.length > 0 ? parts.join(" • ") : null;
}

export function usePosActions() {
  const { activeOrderId, setActiveOrderId } = usePosSession();

  const attachTableToActiveOrder = useCallback(async (payload: AttachTablePayload): Promise<OrderDTO> => {
    const { tableId, bookingName, partySize, reservationAt } = payload;
    let orderId = activeOrderId;
    if (!orderId) {
      const created = await apiCreateOrder();
      orderId = created.id;
      setActiveOrderId(orderId);
    }
    // Book table onto order
    let updated: OrderDTO = await apiBookOrder(orderId!, { type: "TABLE", tableId });
    // Attach note if present
    const note = buildPartyNote(bookingName, partySize, reservationAt);
    if (note) {
      try {
        updated = await apiUpdateOrder(orderId!, { note });
      } catch {}
    }
    // ensure POS session is synced
    setActiveOrderId(orderId!);
    return updated;
  }, [activeOrderId, setActiveOrderId]);

  return { attachTableToActiveOrder };
}
