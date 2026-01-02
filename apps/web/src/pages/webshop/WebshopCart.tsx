import { useEffect, useState } from "react";
import { apiGetOrder, apiTransitionOrder, type OrderDTO } from "../../api/pos/orders";
import { apiWebshopStartHosted } from "../../api/payments/sumup";

function formatEuro(cents: number) {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);
}

export default function WebshopCart() {
  const [orderId, setOrderId] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        // For demo, find most recent OPEN/SENT order (or saved in session)
        const saved = window.sessionStorage.getItem("webshopOrderId");
        if (saved) setOrderId(saved);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    (async () => {
      if (!orderId) return;
      try {
        const o = await apiGetOrder(orderId);
        setOrder(o);
      } catch (e) {
        setError("Kon winkelwagen niet laden");
      }
    })();
  }, [orderId]);

  useEffect(() => {
    if (!order) return;
    try { window.sessionStorage.setItem("webshopOrderId", order.id); } catch {}
  }, [order?.id]);

  async function sendToKitchen() {
    if (!order) return;
    try {
      const updated = await apiTransitionOrder(order.id, "SENT");
      setOrder(updated);
    } catch (e) {
      setError("Versturen mislukt");
    }
  }

  async function checkout() {
    if (!order) return;
    try {
      setStarting(true);
      const res = await apiWebshopStartHosted(order.id);
      const url = new URL(res.redirectUrl, window.location.origin);
      if (!url.searchParams.get("orderId")) url.searchParams.set("orderId", order.id);
      window.location.href = url.toString();
    } catch (e: any) {
      setError("SumUp checkout mislukt");
    } finally {
      setStarting(false);
    }
  }


  return (
    <div className="page" style={{ padding: 16 }}>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 22, fontWeight: 900 }}>Winkelwagen</div>
        <a className="btn" href="/webshop/menu">Verder winkelen</a>
      </div>
      <div className="page-scroll" style={{ display: "grid", gap: 12 }}>
        {error && <div style={{ color: "#991b1b" }}>{error}</div>}
        {!order ? (
          <div style={{ color: "#6b7280" }}>Geen bestelling — ga naar Menukaart</div>
        ) : (
          <div className="card" style={{ display: "grid", gap: 8 }}>
            <div style={{ fontWeight: 800 }}>Bon #{order.id.slice(-6)}</div>
            <div style={{ display: "grid", gap: 6 }}>
              {order.lines.map(l => (
                <div key={l.id} style={{ display: "flex", justifyContent: "space-between" }}>
                  <div><strong>{l.qty}×</strong> {l.title}</div>
                  <div>{formatEuro(l.qty * l.priceCents)}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
              <div>Totaal</div>
              <div style={{ fontWeight: 800 }}>{formatEuro(order.totalInclVatCents || order.subtotalExclVatCents)}</div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button className="btn" onClick={sendToKitchen}>Verstuur (SENT)</button>
              <button className="btn primary" onClick={checkout} disabled={starting}>{starting ? "Bezig…" : "Betaal online (SumUp)"}</button>
            </div>
            {/* Na redirect keert de klant terug op /pay/sumup/return */}
          </div>
        )}
      </div>
    </div>
  );
}
