import { useEffect, useRef, useState } from "react";
import type { OrderDTO } from "../api/pos/orders";
import { apiKdsList } from "../api/kds";

export function useKdsStream(date: string) {
  const [connected, setConnected] = useState(false);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [prepMinutes, setPrepMinutes] = useState<number>(10);
  const [slotMinutes, setSlotMinutes] = useState<number>(10);
  const backoffRef = useRef(1000);

  useEffect(() => {
    let cancelled = false;
    let es: EventSource | null = null;

    async function initial() {
      try {
        const snap = await apiKdsList(date);
        if (cancelled) return;
        setOrders(snap.orders || []);
        setPrepMinutes(snap.settings?.prepMinutes ?? 10);
        setSlotMinutes(snap.settings?.slotMinutes ?? 10);
      } catch {}
    }

    function connect() {
      if (cancelled) return;
      try {
        es = new EventSource(`/api/core/kds/stream?tenantId=&date=${encodeURIComponent(date)}`);
        es.addEventListener("open", () => setConnected(true));
        es.addEventListener("error", () => setConnected(false));
        es.addEventListener("snapshot", (ev: MessageEvent) => {
          try {
            const data = JSON.parse(ev.data || "{}");
            setOrders(data.orders || []);
            setPrepMinutes(data.settings?.prepMinutes ?? 10);
            setSlotMinutes(data.settings?.slotMinutes ?? 10);
          } catch {}
        });
        es.addEventListener("order", (_ev: MessageEvent) => {
          // On any order update, fallback to fetching current snapshot
          initial();
        });
        es.onerror = () => {
          try { es && es.close(); } catch {}
          setConnected(false);
          const wait = backoffRef.current;
          backoffRef.current = Math.min(wait * 2, 5000);
          setTimeout(() => { if (!cancelled) connect(); }, wait);
        };
      } catch {
        setConnected(false);
      }
    }

    initial().finally(connect);
    return () => { cancelled = true; try { es && es.close(); } catch {} };
  }, [date]);

  return { connected, orders, prepMinutes, slotMinutes, setOrders };
}
