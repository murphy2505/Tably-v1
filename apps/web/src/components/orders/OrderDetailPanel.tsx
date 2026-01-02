import { useEffect, useMemo, useState } from "react";
import { apiGetOrder, apiTransitionOrder, apiUpdateOrder, apiAcceptWebOrder, type OrderDTO, type OrderStatus } from "../../api/pos/orders";
import { apiGetAvailability } from "../../api/planning";
import { usePosSession } from "../../stores/posSessionStore";

type Props = {
  orderId: string | null;
  onClose?: () => void;
  onChanged?: () => void;
};

const transitions: Record<OrderStatus, OrderStatus[]> = {
  OPEN: ["SENT", "CANCELLED"],
  SENT: ["IN_PREP", "CANCELLED"],
  IN_PREP: ["READY", "CANCELLED"],
  READY: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
  PARKED: [],
  PAID: [],
  VOIDED: [],
};

export default function OrderDetailPanel({ orderId, onClose, onChanged }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [acting, setActing] = useState<OrderStatus | null>(null);
  const { activeOrderId, clearActiveOrder } = usePosSession();
  const [editPickupOpen, setEditPickupOpen] = useState(false);
  const [dateSel, setDateSel] = useState<string>("VANDAAG");
  const [timeSel, setTimeSel] = useState<string>("");
  const [availability, setAvailability] = useState<Array<{ time: string; disabled: boolean; reasons: string[]; count: number }>>([]);

  useEffect(() => {
    let active = true;
    if (!orderId) {
      setOrder(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    apiGetOrder(orderId)
      .then((o) => {
        if (!active) return;
        setOrder(o);
      })
      .catch((e) => {
        if (!active) return;
        setError(typeof e?.message === "string" ? e.message : "Kon bon niet laden");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [orderId]);

  const totalCents = useMemo(() => (order ? order.lines.reduce((s, l) => s + l.qty * l.priceCents, 0) : 0), [order]);

  async function doTransition(next: OrderStatus) {
    if (!order) return;
    try {
      setActing(next);
      await apiTransitionOrder(order.id, next);
      const fresh = await apiGetOrder(order.id);
      setOrder(fresh);
      onChanged?.();
      if (next === "SENT" && activeOrderId === order.id) {
        clearActiveOrder();
      }
    } catch (e: any) {
      const msg = e?.response?.data?.error?.message === "INVALID_TRANSITION" ? "Ongeldige overgang" : "Actie mislukt";
      setError(msg);
    } finally {
      setActing(null);
    }
  }

  const dateOptions = useMemo(() => {
    const base = new Date();
    const today = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const dayAfter = new Date(today.getTime() + 2 * 24 * 60 * 60 * 1000);
    return [
      { key: "VANDAAG", label: "Vandaag", date: today },
      { key: "MORGEN", label: "Morgen", date: tomorrow },
      { key: "OVERMORGEN", label: "Overmorgen", date: dayAfter },
    ];
  }, []);

  const timeOptions = useMemo(() => {
    const arr: string[] = [];
    for (let h = 8; h <= 22; h++) {
      for (let m = 0; m < 60; m += 5) {
        const hh = String(h).padStart(2, "0");
        const mm = String(m).padStart(2, "0");
        arr.push(`${hh}:${mm}`);
      }
    }
    return arr;
  }, []);

  useEffect(() => {
    if (!editPickupOpen || !order) return;
    const opt = dateOptions.find(d => d.key === dateSel);
    if (!opt) return;
    const d = opt.date;
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const src = (order?.source || "").toString().toUpperCase();
    const kind = src === "WEB" || src === "WEBSHOP" ? "WEBSHOP" : "AFHAAL";
    let alive = true;
    (async () => {
      try {
        const res = await apiGetAvailability(dateStr, kind as any);
        if (!alive) return;
        setAvailability(res?.slots || []);
      } catch {
        setAvailability([]);
      }
    })();
    return () => { alive = false; };
  }, [editPickupOpen, dateSel, order?.id]);

  const disabledTimes = useMemo(() => {
    const set = new Set<string>();
    for (const s of availability) {
      if (s.disabled) set.add(s.time);
    }
    return set;
  }, [availability]);

  function formatPickup(iso?: string | null) {
    if (!iso) return "—";
    try { const d = new Date(iso); return d.toLocaleString("nl-NL", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch { return iso || "—"; }
  }

  async function savePickupSelection(acceptAfterSave?: boolean) {
    if (!order) return;
    const dateObj = dateOptions.find((d) => d.key === dateSel)?.date;
    if (!dateObj || !timeSel) return;
    if (disabledTimes.has(timeSel)) return;
    const [hh, mm] = timeSel.split(":");
    const scheduled = new Date(dateObj);
    scheduled.setHours(Number(hh), Number(mm), 0, 0);
    const iso = scheduled.toISOString();
    try {
      const updated = await apiUpdateOrder(order.id, { pickupAt: iso } as any);
      setOrder(updated);
      setEditPickupOpen(false);
      onChanged?.();
      if (acceptAfterSave) {
        const accepted = await apiAcceptWebOrder(order.id, { pickupAt: iso });
        setOrder(accepted);
        onChanged?.();
      }
    } catch {}
  }

  if (!orderId) {
    return (
      <div style={{ borderLeft: "1px solid #e5e7eb", padding: 12 }}>
        <div style={{ color: "#6b7280" }}>Selecteer een bon.</div>
      </div>
    );
  }

  return (
    <div style={{ borderLeft: "1px solid #e5e7eb", padding: 12, display: "grid", gap: 10, minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <div>
          {order?.receiptLabel ? (
            <div className="bon-receipt-label">Bon {order.receiptLabel}</div>
          ) : null}
          <div style={{ fontWeight: 900 }}>Bon #{orderId.slice(-6)}</div>
        </div>
        {onClose && (
          <button className="btn" onClick={onClose} style={{ height: 32 }}>Sluiten</button>
        )}
      </div>

      {loading && <div>Bezig met laden…</div>}
      {error && <div style={{ color: "#991b1b" }}>{error}</div>}

      {order && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className={`order-pill ${order.status.toLowerCase()}`}>{statusLabel(order.status)}</span>
            {order.status === "SENT" && <span className="order-pill">Naar keuken verzonden</span>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ color: "#6b7280" }}>Afhaaltijd:</span>
            <span style={{ fontWeight: 600 }}>{formatPickup(order.pickupAt)}</span>
            <button className="btn" onClick={() => setEditPickupOpen(true)}>Wijzig tijd</button>
          </div>
          <div style={{ color: "#6b7280", fontSize: 12, display: "flex", gap: 10, flexWrap: "wrap" }}>
            {order.createdAt && <span>Aangemaakt: {ts(order.createdAt)}</span>}
            {order.sentAt && <span>Verzonden: {ts(order.sentAt)}</span>}
            {order.inPrepAt && <span>In bereiding: {ts(order.inPrepAt)}</span>}
            {order.readyAt && <span>Klaar: {ts(order.readyAt)}</span>}
            {order.completedAt && <span>Afgerond: {ts(order.completedAt)}</span>}
            {order.cancelledAt && <span>Geannuleerd: {ts(order.cancelledAt)}</span>}
          </div>

          <div className="order-card-lines">
            {order.lines.map((l) => (
              <div key={l.id} className="order-card-line">
                <span className="line-title">{l.title}</span>
                <span className="line-qty">{l.qty}×</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatEuro(l.qty * l.priceCents)}</span>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 900 }}>
            <span>Totaal</span>
            <span className="order-card-total">{formatEuro(totalCents)}</span>
          </div>

          <div className="order-card-actions" style={{ justifyContent: "flex-start" }}>
            {transitions[order.status].map((next) => (
              <button
                key={next}
                className={
                  next === "CANCELLED" ? "btn danger" : next === "COMPLETED" ? "btn success" : "btn primary"
                }
                disabled={!!acting}
                onClick={() => doTransition(next)}
              >
                {actionLabel(next)}
              </button>
            ))}
            {/* Webshop acceptance shortcuts */}
            {order.status === "OPEN" && ((order.source || "").toString().toUpperCase() === "WEB" || (order.source || "").toString().toUpperCase() === "WEBSHOP") && (
              <>
                <button className="btn primary" disabled={!!acting} onClick={async () => {
                  try {
                    const accepted = await apiAcceptWebOrder(order.id);
                    setOrder(accepted);
                    onChanged?.();
                  } catch {}
                }}>Accepteer (webshop)</button>
                <button className="btn" onClick={() => { setEditPickupOpen(true); }}>Wijzig tijd + accepteer</button>
              </>
            )}
          </div>
        </>
      )}

      {editPickupOpen && (
        <div className="checkout-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setEditPickupOpen(false)}>
          <div className="checkout-modal" onMouseDown={(e) => e.stopPropagation()} style={{ width: 560 }}>
            <div className="modal-header">
              <div className="modal-title">Afhaaltijd wijzigen</div>
              <button className="modal-close" onClick={() => setEditPickupOpen(false)}>Sluiten</button>
            </div>
            <div className="modal-body" style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div style={{ display: "grid", gap: 6 }}>
                  <label>Datum</label>
                  <select className="orders-search" value={dateSel} onChange={(e) => setDateSel(e.target.value)}>
                    {dateOptions.map((d) => (<option key={d.key} value={d.key}>{d.label}</option>))}
                  </select>
                </div>
                <div style={{ display: "grid", gap: 6 }}>
                  <label>Tijd</label>
                  <select className="orders-search" value={timeSel} onChange={(e) => setTimeSel(e.target.value)}>
                    <option value="">—</option>
                    {timeOptions.map((t) => (
                      <option key={t} value={t} disabled={disabledTimes.has(t)}>
                        {t}{disabledTimes.has(t) ? " (geblokkeerd)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {timeSel && disabledTimes.has(timeSel) && (
                <div className="note" style={{ color: "#b00" }}>
                  Gekozen tijd is geblokkeerd door planning. Kies een andere tijd.
                </div>
              )}
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button className="btn primary" onClick={() => savePickupSelection(false)}>Opslaan</button>
                {order && ((order.source || "").toString().toUpperCase() === "WEB" || (order.source || "").toString().toUpperCase() === "WEBSHOP") && (
                  <button className="btn" onClick={() => savePickupSelection(true)}>Opslaan en accepteren</button>
                )}
                <button className="btn" onClick={() => setEditPickupOpen(false)}>Annuleren</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatEuro(cents: number): string {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);
}

function ts(iso: string) {
  try {
    return new Date(iso).toLocaleString("nl-NL", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

function statusLabel(s: OrderStatus) {
  if (s === "OPEN") return "Open";
  if (s === "SENT") return "Verzonden";
  if (s === "IN_PREP") return "In bereiding";
  if (s === "READY") return "Klaar";
  if (s === "COMPLETED") return "Afgerond";
  if (s === "CANCELLED") return "Geannuleerd";
  return s;
}

function actionLabel(s: OrderStatus) {
  if (s === "SENT") return "Verzend naar keuken";
  if (s === "IN_PREP") return "Start bereiding";
  if (s === "READY") return "Markeer klaar";
  if (s === "COMPLETED") return "Afronden";
  if (s === "CANCELLED") return "Annuleer";
  return s;
}
