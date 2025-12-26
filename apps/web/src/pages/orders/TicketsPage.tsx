import * as React from "react";
import { useNavigate } from "react-router-dom";
import { apiListTickets, type OrderDTO } from "../../api/pos/orders";
import { usePosSession } from "../../stores/posSessionStore";

export default function TicketsPage() {
  const [orders, setOrders] = React.useState<OrderDTO[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const navigate = useNavigate();
  const { setActiveOrderId } = usePosSession();

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const res = await apiListTickets();
        if (!cancelled) {
          setOrders(res.orders || []);
          setError(null);
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Fout bij laden");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  function openTicket(id: string) {
    setActiveOrderId(id);
    navigate("/pos");
  }

  return (
    <div className="page" style={{ padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Bonnen</h1>
        <button className="btn" onClick={() => navigate("/pos")}>Terug naar POS</button>
      </div>

      {loading && <div>Laden…</div>}
      {error && <div style={{ color: "#dc2626" }}>{error}</div>}

      <div style={{ display: "grid", gap: 8 }}>
        {(orders || []).map((o) => {
          const label = o.receiptLabel || o.draftLabel || o.id.slice(0, 6);
          const status = o.status;
          const total = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format((o.totalInclVatCents || 0) / 100);
          const createdAt = new Date(o.createdAt).toLocaleString("nl-NL", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
          const tableName = (o as any)?.table?.name as string | undefined;
          return (
            <button key={o.id} className="btn" onClick={() => openTicket(o.id)} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontWeight: 800 }}>Bon {label}</span>
                {tableName && (
                  <span style={{ padding: "2px 8px", borderRadius: 999, fontSize: 12, border: "1px solid #e5e7eb", background: "#eef2ff", color: "#1f2937" }}>
                    🪑 {tableName}
                  </span>
                )}
                <span style={{ fontSize: 12, color: "#374151" }}>{createdAt}</span>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontWeight: 800 }}>{total}</span>
                <span style={{ padding: "2px 8px", borderRadius: 999, fontSize: 12, border: "1px solid #e5e7eb", background: status === "PARKED" ? "#fff7ed" : "#f0fdf4", color: "#1f2937" }}>
                  {status}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
