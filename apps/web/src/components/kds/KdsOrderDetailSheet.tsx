import { useNavigate } from "react-router-dom";
import { type OrderDTO, apiAcceptWebOrder } from "../../api/pos/orders";
import { apiKdsSetStatus } from "../../api/kds";

type Props = {
  open: boolean;
  order: OrderDTO | null;
  onClose: () => void;
  onRefresh: () => void;
};

function formatEuro(cents: number): string {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);
}

export default function KdsOrderDetailSheet({ open, order, onClose, onRefresh }: Props) {
  const navigate = useNavigate();
  if (!open || !order) return null;
  const total = order.lines.reduce((s, l) => s + l.qty * l.priceCents, 0);
  const src = (order.source || "").toString().toUpperCase();
  const isWebshop = src === "WEB" || src === "WEBSHOP";
  const cust = (order as any).customer || {};

  async function acceptWeb() {
    if (!order) return;
    const updated = await apiAcceptWebOrder(order.id);
    onRefresh();
  }

  async function startPrep() {
    if (!order) return;
    await apiKdsSetStatus(order.id, "IN_PROGRESS");
    onRefresh();
  }

  async function markReady() {
    if (!order) return;
    await apiKdsSetStatus(order.id, "READY");
    onRefresh();
  }

  return (
    <div className="checkout-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="checkout-modal" onMouseDown={(e) => e.stopPropagation()} style={{ width: 560 }}>
        <div className="modal-header">
          <div className="modal-title">Bon #{order.id.slice(-6)}</div>
          <button className="modal-close" onClick={onClose}>Sluiten</button>
        </div>
        <div className="modal-body" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <div style={{ display: "grid" }}>
              <div style={{ opacity: 0.7 }}>{new Date(order.createdAt).toLocaleString("nl-NL", { hour: "2-digit", minute: "2-digit" })}</div>
              <div style={{ opacity: 0.7 }}>Bron: {src}</div>
            </div>
            <div style={{ fontWeight: 800 }}>{formatEuro(total)}</div>
          </div>
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ fontWeight: 800 }}>Klant</div>
            <div>{cust?.name || "—"}</div>
            <div style={{ opacity: 0.7 }}>{cust?.phone || cust?.email || ""}</div>
          </div>
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ fontWeight: 800 }}>Items</div>
            <div style={{ display: "grid", gap: 4 }}>
              {order.lines.map((l) => (
                <div key={l.id} style={{ display: "flex", justifyContent: "space-between" }}>
                  <div><strong>{l.qty}×</strong> {l.title}</div>
                  <div>{formatEuro(l.qty * l.priceCents)}</div>
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn" onClick={() => navigate(`/orders/${order.id}`)}>Open in POS</button>
            {isWebshop && (
              <button className="btn" onClick={acceptWeb}>Accepteer (webshop)</button>
            )}
            <button className="btn" onClick={startPrep}>Start</button>
            <button className="btn" onClick={markReady}>Klaar</button>
          </div>
        </div>
      </div>
    </div>
  );
}
