import { useEffect, useMemo, useState } from "react";
import { apiUpdateOrder, type OrderDTO } from "../../api/pos/orders";
import { apiCreateCustomer, apiSearchCustomers } from "../../api/loyalty/customers";
import { normalizeOrder } from "../../lib/orders/bonheader";
import { useUi } from "../../stores/uiStore";
import { apiGetAvailability } from "../../api/planning";

type Props = {
  open: boolean;
  onClose: () => void;
  order: OrderDTO | null;
  onOrderUpdated?: (o: OrderDTO) => void;
};

export default function AfhaalSheet({ open, onClose, order, onOrderUpdated }: Props) {
  const orderId = order?.id || null;
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState(order?.note || "");
  const [custName, setCustName] = useState<string>(order?.customer?.name || "");
  const [custCompany, setCustCompany] = useState<string>("");
  const [custEmail, setCustEmail] = useState<string>("");
  const [custPhone, setCustPhone] = useState<string>(order?.customer?.phoneE164 || "+31");
  const { openCustomerPanel } = useUi();
  const [autoOpened, setAutoOpened] = useState(false);

  const [dateSel, setDateSel] = useState<string>("VANDAAG");
  const [timeSel, setTimeSel] = useState<string>("");
  const [availability, setAvailability] = useState<Array<{ time: string; disabled: boolean; reasons: string[]; count: number }>>([]);

  useEffect(() => { setNote(order?.note || ""); }, [order?.id]);
  useEffect(() => { setCustName(order?.customer?.name || ""); setCustPhone(order?.customer?.phoneE164 || "+31"); }, [order?.id]);

  useEffect(() => {
    if (!open) return;
    // Ensure order is AFHAAL when opening sheet
    if (orderId) {
      apiUpdateOrder(orderId, { type: "AFHAAL", source: "POS" } as any).then((u) => {
        const normalized = normalizeOrder(u);
        onOrderUpdated && onOrderUpdated(normalized);
      }).catch(() => {});
    }
  }, [open, orderId]);

  function updateOrderPatch(patch: any) {
    if (!orderId) return;
    return apiUpdateOrder(orderId, patch).then((u) => {
      const normalized = normalizeOrder(u);
      onOrderUpdated && onOrderUpdated(normalized);
      return normalized;
    });
  }

  async function attachCustomer(customerId: string) {
    if (!orderId) return;
    try {
      await updateOrderPatch({ customerId } as any);
    } catch {}
  }

  async function detachCustomer() {
    if (!orderId) return;
    try {
      await updateOrderPatch({ customerId: null } as any);
    } catch {}
  }


  async function setPickupAtMinutes(mins: number) {
    if (!orderId) return;
    const iso = mins > 0 ? new Date(Date.now() + mins * 60000).toISOString() : null;
    try {
      await updateOrderPatch({ pickupAt: iso } as any);
    } catch {}
  }

  async function saveNote() {
    if (!orderId) return;
    try {
      await updateOrderPatch({ note } as any);
    } catch {}
  }

  // Auto-open customer panel when typing name/phone with >=4 chars
  useEffect(() => {
    if (!open) return;
    const v = custName.trim();
    if (!autoOpened && v.length >= 4 && !order?.customer) {
      openCustomerPanel("SELECT", null, v);
      setAutoOpened(true);
    }
  }, [custName, open]);

  useEffect(() => {
    if (!open) return;
    const v = custPhone.trim();
    if (!autoOpened && v.length >= 4 && !order?.customer) {
      // Normalize 06… to E164 for initial query
      const stripped = v.replace(/[\s-]/g, "");
      const initial = /^06\d{7}$/.test(stripped) ? "+31" + stripped.slice(1) : v;
      openCustomerPanel("SELECT", null, initial);
      setAutoOpened(true);
    }
  }, [custPhone, open]);

  async function attachCallerId() {
    if (!orderId) return;
    const last = (window as any).__lastIncomingCall as { phone?: string } | undefined;
    const phone = last?.phone || "";
    if (!phone) return;
    try {
      const res = await apiSearchCustomers(phone, 1);
      let cid = res.customers[0]?.id;
      if (!cid) {
        const created = await apiCreateCustomer({ phoneE164: phone });
        cid = created.id;
      }
      await updateOrderPatch({ customerId: cid, source: "PHONE" } as any);
    } catch {}
  }

  const t = ((order?.type || (order as any)?.orderType || "") as string).toUpperCase();
  const showPickup = t === "AFHAAL" || t === "DELIVERY";

  // Build date options: Vandaag, Morgen, Overmorgen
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
    for (let h = 8; h <= 22; h++) { // opening window, adjust as needed
      for (let m = 0; m < 60; m += 5) {
        const hh = String(h).padStart(2, "0");
        const mm = String(m).padStart(2, "0");
        arr.push(`${hh}:${mm}`);
      }
    }
    return arr;
  }, []);

  // Load planning availability for the selected date
  useEffect(() => {
    if (!open) return;
    const opt = dateOptions.find(d => d.key === dateSel);
    if (!opt) return;
    const d = opt.date;
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let alive = true;
    (async () => {
      try {
        const res = await apiGetAvailability(dateStr, "AFHAAL");
        if (!alive) return;
        setAvailability(res?.slots || []);
      } catch (_e) {
        setAvailability([]);
      }
    })();
    return () => { alive = false; };
  }, [open, dateSel, dateOptions]);

  const disabledTimes = useMemo(() => {
    const set = new Set<string>();
    for (const s of availability) {
      if (s.disabled) set.add(s.time);
    }
    return set;
  }, [availability]);

  if (!open) return null;

  function applyDateTimeSelection() {
    if (!orderId) return;
    const dateObj = dateOptions.find((d) => d.key === dateSel)?.date;
    if (!dateObj || !timeSel) return;
    if (disabledTimes.has(timeSel)) return; // prevent saving blocked times
    const [hh, mm] = timeSel.split(":");
    const scheduled = new Date(dateObj);
    scheduled.setHours(Number(hh), Number(mm), 0, 0);
    updateOrderPatch({ pickupAt: scheduled.toISOString() } as any);
  }

  return (
    <div className="checkout-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="checkout-modal" onMouseDown={(e) => e.stopPropagation()} style={{ width: 720 }}>
        <div className="modal-header">
          <div className="modal-title">Afhaal instellingen</div>
          <button className="modal-close" onClick={onClose}>Sluiten</button>
        </div>
        <div className="modal-body" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {/* Left column: Gegevens klant */}
          <div className="settings-card">
            <div className="settings-card-header">
              <div className="settings-card-title">Gegevens klant</div>
            </div>
            <div className="settings-card-body" style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gap: 6 }}>
                <label>Naam</label>
                <input className="orders-search" value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Naam" />
              </div>
              <div style={{ display: "grid", gap: 6 }}>
                <label>Bedrijfsnaam</label>
                <input className="orders-search" value={custCompany} onChange={(e) => setCustCompany(e.target.value)} placeholder="Bedrijfsnaam" />
              </div>
              <div style={{ display: "grid", gap: 6 }}>
                <label>E-mail</label>
                <input className="orders-search" value={custEmail} onChange={(e) => setCustEmail(e.target.value)} placeholder="E-mail" />
              </div>
              <div style={{ display: "grid", gap: 6 }}>
                <label>Telefoon</label>
                <input className="orders-search" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="+31…" />
              </div>

              {/* Current customer or search */}
              {order?.customer ? (
                <div className="customer-row">
                  <div>{order.customer?.name || order.customer?.phoneE164 || order.customer?.id}</div>
                  <div style={{ display: "inline-flex", gap: 8 }}>
                    <button className="btn" onClick={detachCustomer}>Ontkoppelen</button>
                  </div>
                </div>
              ) : null}

              {/* Quick create from entered fields */}
              {!order?.customer && (
                <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                  <div style={{ fontSize: 12, color: "#6b7280" }}>Niet gevonden? Maak snel aan en koppel.</div>
                  <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                    <button
                      className="btn"
                      disabled={!custName.trim() && !custPhone.trim()}
                      onClick={async () => {
                        try {
                          const payload: any = {};
                          if (custName.trim()) payload.name = custName.trim();
                          const ph = custPhone.trim();
                          if (ph) {
                            const s = ph.replace(/[\s-]/g, "");
                            if (/^06\d{7}$/.test(s)) payload.phoneE164 = "+31" + s.slice(1);
                            else if (/^\+\d{6,}$/.test(s)) payload.phoneE164 = s;
                          }
                          if (custEmail.trim()) payload.email = custEmail.trim();
                          const created = await apiCreateCustomer(payload);
                          if (created?.id) {
                            await attachCustomer(created.id);
                          } else if (custName.trim()) {
                            await updateOrderPatch({ label: custName.trim() } as any);
                          }
                        } catch {}
                      }}
                    >Aanmaken en koppelen</button>
                  </div>
                </div>
              )}

              {typeof (window as any).__lastIncomingCall !== "undefined" && (window as any).__lastIncomingCall?.phone && (
                <div className="customer-row">
                  <div>Laatste beller: {(window as any).__lastIncomingCall.phone}</div>
                  <button className="btn" onClick={attachCallerId}>Koppel aan bon</button>
                </div>
              )}
            </div>
          </div>

          {/* Right column: Levering */}
          <div className="settings-card">
            <div className="settings-card-header">
              <div className="settings-card-title">Levering</div>
            </div>
            <div className="settings-card-body" style={{ display: "grid", gap: 10 }}>
              {showPickup && (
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
              )}
              {timeSel && disabledTimes.has(timeSel) && (
                <div className="note" style={{ color: "#b00" }}>
                  Gekozen tijd is geblokkeerd door planning. Kies een andere tijd.
                </div>
              )}
              <div style={{ display: "grid", gap: 6 }}>
                <label>Opmerkingen</label>
                <textarea className="orders-search" value={note} onChange={(e) => setNote(e.target.value)} onBlur={saveNote} placeholder="Opmerkingen voor bon" />
              </div>

              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button className="btn" onClick={async () => {
                  applyDateTimeSelection();
                  // If no linked customer, persist entered name as label for visibility in Bonnen
                  if (!order?.customer && custName.trim()) {
                    try { await updateOrderPatch({ label: custName.trim() } as any); } catch {}
                  }
                  onClose();
                }}>Opslaan en invoeren</button>
                <button className="btn" onClick={() => onClose()}>Annuleren</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
