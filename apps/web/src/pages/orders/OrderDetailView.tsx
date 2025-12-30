import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiGetOrder, apiTransitionOrder, apiCancelOrder, apiUnlinkCustomerFromOrder, type OrderDTO } from "../../api/pos/orders";
import { contextLabel, euro } from "../../lib/orders/search";
import { usePosSession } from "../../stores/posSessionStore";

export default function OrderDetailView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { setActiveOrderId } = usePosSession();
  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!id) return;
    setLoading(true);
    setError(null);
    apiGetOrder(id)
      .then((o) => { if (alive) setOrder(o); })
      .catch(() => alive && setError("Kon bon niet laden"))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [id]);

  const ctx = useMemo(() => (order ? contextLabel(order) : "Bon"), [order]);
  const total = useMemo(() => euro(order?.totalInclVatCents || 0), [order]);

  async function sendToKitchen() {
    if (!order) return;
    try {
      setActing("kitchen");
      await apiTransitionOrder(order.id, "SENT");
      const fresh = await apiGetOrder(order.id);
      setOrder(fresh);
    } finally { setActing(null); }
  }

  async function cancel() {
    if (!order) return;
    try {
      setActing("cancel");
      await apiCancelOrder(order.id, "Geannuleerd via detail");
      const fresh = await apiGetOrder(order.id);
      setOrder(fresh);
    } finally { setActing(null); }
  }

  return (
    <div className="page" style={{ background: "#f9fafb", minHeight: "100vh", display: "grid", gridTemplateRows: "auto 1fr" }}>
      {/* Content */}
      <div style={{ padding: 16, display: "grid", gap: 12 }}>
        {/* Actions row */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {order && (order.status === "OPEN" || order.status === "PARKED") && (
            <button className="btn primary" disabled={!!acting} onClick={sendToKitchen}>Bevestigen & Start</button>
          )}
          <button className="btn" onClick={() => { if (id) { setActiveOrderId(id); navigate("/pos"); } }}>Verder bestellen</button>
          <button className="btn" onClick={() => id && navigate(`/tables?pickForOrder=active&returnTo=/orders/${id}`)}>Wijzig tafel</button>
          <button className="btn success" onClick={() => id && navigate("/checkout", { state: { orderId: id } })} disabled={!order || (order.lines || []).length === 0}>Betaal</button>
          <button className="btn danger" disabled={!!acting} onClick={cancel}>Annuleren</button>
          <button className="btn" onClick={() => navigate("/orders")}>Terug naar Bestellingen</button>
        </div>

        {/* Bon content in a single container */}
        <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: 12 }}>
          {loading && <div>Bezig met laden…</div>}
          {error && <div style={{ color: "#b91c1c" }}>{error}</div>}
          {order && (
            <div style={{ display: "grid", gap: 10 }}>
              {/* Optional subheader with total */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <div style={{ fontWeight: 800 }}>{ctx}</div>
                <div className="amount-box">{total}</div>
              </div>
              {(order.lines || []).map((l: any) => {
                const groups = (l?.modifiers?.groups ?? []) as any[];
                const names: string[] = [];
                for (const g of groups) {
                  const sel = (g?.selected ?? []) as any[];
                  for (const s of sel) if (s?.name) names.push(String(s.name));
                }
                return (
                  <div key={l.id} className="receipt-line">
                    <div>
                      <div className="receipt-line-title">{l.title}</div>
                      {names.length > 0 && (
                        <div className="receipt-line-sub">+ {names.join(", ")}</div>
                      )}
                    </div>
                    <div className="receipt-line-meta">
                      <span className="qty">{l.qty}×</span>
                      <span className="line-total amount-box">{euro(l.qty * l.priceCents)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
            <button className="btn danger" disabled={!!acting} onClick={cancel}>Annuleren</button>
            <button className="btn" onClick={() => navigate("/orders")}>Terug naar Bestellingen</button>
          </div>
        </div>

        {/* Lines */}
        <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: 12 }}>
          {loading && <div>Bezig met laden…</div>}
          {error && <div style={{ color: "#b91c1c" }}>{error}</div>}
          {order && (
            <div style={{ display: "grid", gap: 8 }}>
              {(order.lines || []).map((l: any) => {
                const groups = (l?.modifiers?.groups ?? []) as any[];
                const names: string[] = [];
                for (const g of groups) {
                  const sel = (g?.selected ?? []) as any[];
                  for (const s of sel) if (s?.name) names.push(String(s.name));
                }
                return (
                  <div key={l.id} style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 8 }}>
                    <div>
                      <div>{l.title}</div>
                      {names.length > 0 && (
                        <div style={{ color: "#6b7280", fontSize: 12 }}>+ {names.join(", ")}</div>
                      )}
                    </div>
                    <span>{l.qty}×</span>
                    <span style={{ fontVariantNumeric: "tabular-nums" }}>{euro(l.qty * l.priceCents)}</span>
                  </div>
                );
              })}
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800 }}>
                <span>Totaal</span>
                <span>{total}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
