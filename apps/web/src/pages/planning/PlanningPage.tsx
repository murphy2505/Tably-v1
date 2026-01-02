import { useEffect, useMemo, useState } from "react";
import { apiGetPlanningDay, apiGetAvailability, apiCreateBlock, apiDeleteBlock, apiUpdateBlock, type PlanningBlockKind, type PlanningBlock } from "../../api/planning";

function isoDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function combineDateTime(dateStr: string, timeStr: string) {
  // Interpret as local time and convert to ISO
  const [hh, mm] = timeStr.split(":");
  const parts = dateStr.split("-");
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), Number(hh), Number(mm), 0, 0);
  return d.toISOString();
}

const KIND_OPTIONS: PlanningBlockKind[] = ["CLOSED", "NO_PICKUP", "NO_WEBSHOP", "CAPACITY_LIMIT"];

export default function PlanningPage() {
  const [date, setDate] = useState<string>(() => isoDate(new Date()));
  const [loading, setLoading] = useState(false);
  const [blocks, setBlocks] = useState<PlanningBlock[]>([]);
  const [ordersCount, setOrdersCount] = useState(0);
  const [availability, setAvailability] = useState<Array<{ time: string; disabled: boolean; reasons: string[]; count: number }>>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [editing, setEditing] = useState<PlanningBlock | null>(null);
  const [editForm, setEditForm] = useState<{ startTime: string; endTime: string; kind: PlanningBlockKind; capacityLimit?: number; note?: string }>({ startTime: "", endTime: "", kind: "CLOSED" });

  const [form, setForm] = useState<{ startTime: string; endTime: string; kind: PlanningBlockKind; capacityLimit?: number; note?: string }>({
    startTime: "17:00",
    endTime: "19:00",
    kind: "CAPACITY_LIMIT",
    capacityLimit: 10,
    note: "",
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [day, avail] = await Promise.all([
          apiGetPlanningDay(date),
          apiGetAvailability(date),
        ]);
        if (!cancelled) {
          setBlocks(day.blocks || []);
          setOrdersCount((day.orders || []).length);
          setOrders(day.orders || []);
          setAvailability(avail?.slots || []);
        }
      } catch (err) {
        console.error("planning load error", err);
        if (!cancelled) setToast("Kon planning niet laden");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [date]);

  const onCreateBlock = async () => {
    try {
      const payload = {
        startAt: combineDateTime(date, form.startTime),
        endAt: combineDateTime(date, form.endTime),
        kind: form.kind,
        capacityLimit: form.kind === "CAPACITY_LIMIT" ? form.capacityLimit : undefined,
        note: form.note?.trim() ? form.note : undefined,
      };
      await apiCreateBlock(payload);
      setToast("Blokkade toegevoegd");
      // Reload
      const day = await apiGetPlanningDay(date);
      setBlocks(day.blocks || []);
    } catch (err) {
      console.error("create block error", err);
      setToast("Kon blokkade niet toevoegen");
    }
  };

  const onDeleteBlock = async (id: string) => {
    try {
      await apiDeleteBlock(id);
      setBlocks(prev => prev.filter(b => b.id !== id));
      setToast("Blokkade verwijderd");
    } catch (err) {
      console.error("delete block error", err);
      setToast("Kon blokkade niet verwijderen");
    }
  };

  const onEditBlockOpen = (b: PlanningBlock) => {
    setEditing(b);
    const start = new Date(b.startAt);
    const end = new Date(b.endAt);
    setEditForm({
      startTime: `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`,
      endTime: `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`,
      kind: b.kind,
      capacityLimit: b.capacityLimit ?? undefined,
      note: b.note ?? "",
    });
  };

  const onEditBlockSave = async () => {
    if (!editing) return;
    try {
      const payload: any = {
        startAt: combineDateTime(date, editForm.startTime),
        endAt: combineDateTime(date, editForm.endTime),
        kind: editForm.kind,
        capacityLimit: editForm.kind === "CAPACITY_LIMIT" ? editForm.capacityLimit : null,
        note: editForm.note?.trim() || null,
      };
      await apiUpdateBlock(editing.id, payload);
      const day = await apiGetPlanningDay(date);
      setBlocks(day.blocks || []);
      setToast("Blokkade bijgewerkt");
      setEditing(null);
    } catch (e) {
      console.error("update block error", e);
      setToast("Bijwerken mislukt");
    }
  };

  const kindLabel = (k: PlanningBlockKind) => {
    switch (k) {
      case "CLOSED": return "Gesloten";
      case "NO_PICKUP": return "Geen Afhaal";
      case "NO_WEBSHOP": return "Webshop dicht";
      case "CAPACITY_LIMIT": return "Capaciteit limiet";
      default: return k;
    }
  };

  const slotsSummary = useMemo(() => {
    const disabled = availability.filter(s => s.disabled).length;
    const total = availability.length;
    return { disabled, total };
  }, [availability]);

  return (
    <div className="page planning-page">
      <div className="page-header">
        <h1>Planning</h1>
        <div className="page-actions" style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <span>Datum</span>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} />
          </label>
          {loading && <span className="note">Laden…</span>}
          {toast && <span className="note">{toast}</span>}
        </div>
      </div>
      <div className="page-scroll">
      <div className="grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <section className="card">
          <div className="card-title">Capaciteit & beschikbaarheid</div>
          <div className="card-body">
            <div className="stats" style={{ display: "flex", gap: 24 }}>
              <div>Orders vandaag: <strong>{ordersCount}</strong></div>
              <div>Blokkades: <strong>{blocks.length}</strong></div>
              <div>Blok-slots: <strong>{slotsSummary.disabled}/{slotsSummary.total}</strong></div>
            </div>
            <div style={{ marginTop: 12 }}>
              <div className="table" role="table">
                <div className="table-row table-head" role="row" style={{ display: "grid", gridTemplateColumns: "100px 1fr 80px" }}>
                  <div role="cell">Tijd</div>
                  <div role="cell">Redenen</div>
                  <div role="cell">Orders</div>
                </div>
                {availability.map((s, i) => (
                  <div key={i} className="table-row" role="row" style={{ display: "grid", gridTemplateColumns: "100px 1fr 80px" }}>
                    <div role="cell">{s.time}</div>
                    <div role="cell" style={{ color: s.disabled ? "#b00" : undefined }}>
                      {s.disabled ? (s.reasons?.length ? s.reasons.join(", ") : "Geblokkeerd") : "Beschikbaar"}
                    </div>
                    <div role="cell">{s.count}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-title">Geplande orders per slot</div>
          <div className="card-body">
            <div className="table" role="table">
              <div className="table-row table-head" role="row" style={{ display: "grid", gridTemplateColumns: "100px 1fr" }}>
                <div>Tijd</div>
                <div>Orders</div>
              </div>
              {availability.map((s, i) => {
                const inSlot = orders.filter(o => {
                  const t = o.pickupAt ? new Date(o.pickupAt) : null;
                  if (!t) return false;
                  const hh = String(t.getHours()).padStart(2, "0");
                  const mm = String(t.getMinutes()).padStart(2, "0");
                  return `${hh}:${mm}` === s.time;
                });
                return (
                  <div key={i} className="table-row" role="row" style={{ display: "grid", gridTemplateColumns: "100px 1fr" }}>
                    <div>{s.time}</div>
                    <div>
                      {inSlot.length === 0 ? <span style={{ opacity: 0.6 }}>—</span> : (
                        <div style={{ display: "grid", gap: 6 }}>
                          {inSlot.map((o: any) => (
                            <div key={o.id} className="order-card" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                              <span className="chip">{(o.type || o.orderType || "").toUpperCase()}</span>
                              <span className="chip">{(o.source || "").toUpperCase()}</span>
                              <span>{o.label || o.id}</span>
                              <span style={{ opacity: 0.7 }}>{o.customerId ? `• klant ${o.customerId}` : ""}</span>
                              {o.note && <span style={{ opacity: 0.7 }}>• {o.note}</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-title">Blokkades</div>
          <div className="card-body" style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "120px 120px 1fr 120px", gap: 8, alignItems: "end" }}>
              <label>
                <div>Start</div>
                <input type="time" value={form.startTime} onChange={e => setForm(v => ({ ...v, startTime: e.target.value }))} />
              </label>
              <label>
                <div>Einde</div>
                <input type="time" value={form.endTime} onChange={e => setForm(v => ({ ...v, endTime: e.target.value }))} />
              </label>
              <label>
                <div>Type</div>
                <select value={form.kind} onChange={e => setForm(v => ({ ...v, kind: e.target.value as PlanningBlockKind }))}>
                  {KIND_OPTIONS.map(k => (
                    <option key={k} value={k}>{kindLabel(k)}</option>
                  ))}
                </select>
              </label>
              <label>
                <div>Capaciteit (optioneel)</div>
                <input type="number" min={0} placeholder="bv. 10" value={form.capacityLimit ?? ""} onChange={e => setForm(v => ({ ...v, capacityLimit: e.target.value ? Number(e.target.value) : undefined }))} />
              </label>
              <label style={{ gridColumn: "1/-1" }}>
                <div>Notitie</div>
                <input type="text" placeholder="bv. Calibratie oven" value={form.note ?? ""} onChange={e => setForm(v => ({ ...v, note: e.target.value }))} />
              </label>
              <div style={{ gridColumn: "1/-1", display: "flex", justifyContent: "flex-end" }}>
                <button className="btn" onClick={onCreateBlock}>Toevoegen</button>
              </div>
            </div>

            <div className="table" role="table" style={{ marginTop: 12 }}>
              <div className="table-row table-head" role="row" style={{ display: "grid", gridTemplateColumns: "150px 150px 1fr 150px 80px" }}>
                <div role="cell">Start</div>
                <div role="cell">Einde</div>
                <div role="cell">Type</div>
                <div role="cell">Capaciteit</div>
                <div role="cell">Acties</div>
              </div>
              {blocks.map(b => (
                <div key={b.id} className="table-row" role="row" style={{ display: "grid", gridTemplateColumns: "150px 150px 1fr 150px 80px", alignItems: "center" }}>
                  <div role="cell">{new Date(b.startAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                  <div role="cell">{new Date(b.endAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                  <div role="cell">{kindLabel(b.kind)}</div>
                  <div role="cell">{b.capacityLimit ?? "—"}</div>
                  <div role="cell">
                      <div style={{ display: "inline-flex", gap: 8 }}>
                        <button className="btn" onClick={() => onEditBlockOpen(b)}>Bewerken</button>
                        <button className="btn btn-danger" onClick={() => onDeleteBlock(b.id)}>Verwijder</button>
                      </div>
                  </div>
                </div>
              ))}
              {blocks.length === 0 && (
                <div className="table-row" role="row"><div>Geen blokkades</div></div>
              )}
            </div>
          </div>
        </section>
        </div>
        </div>

        {/* Edit modal */}
        {editing && (
          <div className="checkout-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setEditing(null)}>
            <div className="checkout-modal" onMouseDown={(e) => e.stopPropagation()} style={{ width: 640 }}>
              <div className="modal-header">
                <div className="modal-title">Blokkade bewerken</div>
                <button className="modal-close" onClick={() => setEditing(null)}>Sluiten</button>
              </div>
              <div className="modal-body" style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <label>
                    <div>Start</div>
                    <input type="time" value={editForm.startTime} onChange={e => setEditForm(v => ({ ...v, startTime: e.target.value }))} />
                  </label>
                  <label>
                    <div>Einde</div>
                    <input type="time" value={editForm.endTime} onChange={e => setEditForm(v => ({ ...v, endTime: e.target.value }))} />
                  </label>
                </div>
                <label>
                  <div>Type</div>
                  <select value={editForm.kind} onChange={e => setEditForm(v => ({ ...v, kind: e.target.value as PlanningBlockKind }))}>
                    {KIND_OPTIONS.map(k => (<option key={k} value={k}>{kindLabel(k)}</option>))}
                  </select>
                </label>
                <label>
                  <div>Capaciteit (optioneel)</div>
                  <input type="number" min={0} value={editForm.capacityLimit ?? ""} onChange={e => setEditForm(v => ({ ...v, capacityLimit: e.target.value ? Number(e.target.value) : undefined }))} />
                </label>
                <label>
                  <div>Notitie</div>
                  <input type="text" value={editForm.note ?? ""} onChange={e => setEditForm(v => ({ ...v, note: e.target.value }))} />
                </label>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <button className="btn" onClick={onEditBlockSave}>Opslaan</button>
                  <button className="btn" onClick={() => setEditing(null)}>Annuleren</button>
                </div>
              </div>
            </div>
          </div>
        )}
    </div>
  );
}
