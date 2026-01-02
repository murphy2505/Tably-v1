import { useEffect, useMemo, useState } from "react";
import { ohGet, ohPut, ohGetRules, ohPutRules, ohListExceptions, ohCreateException, ohDeleteException, type OpeningWindow, type OpeningHoursRule } from "../../api/openingHours";

const DAYS = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];

export default function OpeningHoursPage() {
  const [hours, setHours] = useState<{ slotMinutes: number; prepMinutes: number }>({ slotMinutes: 10, prepMinutes: 10 });
  const [rules, setRules] = useState<OpeningHoursRule[]>([]);
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { hours: h, rules: r } = await ohGet();
      setHours({ slotMinutes: h?.slotMinutes ?? 10, prepMinutes: h?.prepMinutes ?? 10 });
      setRules(r);
      setExceptions(await ohListExceptions());
    })();
  }, []);

  function dayRule(dow: number): OpeningHoursRule {
    return rules.find(r => r.dayOfWeek === dow) || { id: "", tenantId: "", dayOfWeek: dow, isClosed: false, windows: [] };
  }

  function updateDayRule(dow: number, patch: Partial<{ isClosed: boolean; windows: OpeningWindow[] }>) {
    setRules(prev => prev.map(r => r.dayOfWeek === dow ? { ...r, ...patch } as any : r));
  }

  async function saveAll() {
    try {
      await ohPut({ slotMinutes: hours.slotMinutes, prepMinutes: hours.prepMinutes });
      const payload = rules.map(r => ({ dayOfWeek: r.dayOfWeek, isClosed: r.isClosed, windows: r.windows || [] }));
      const saved = await ohPutRules(payload);
      setRules(saved);
      setToast("Openingstijden opgeslagen");
      setTimeout(() => setToast(null), 2000);
    } catch (e) {
      setToast("Opslaan mislukt");
      setTimeout(() => setToast(null), 2000);
    }
  }

  function copyToAll(fromDow: number) {
    const src = dayRule(fromDow);
    setRules(prev => prev.map(r => ({ ...r, isClosed: src.isClosed, windows: JSON.parse(JSON.stringify(src.windows || [])) })));
  }

  function copyToWeekdays(fromDow: number) {
    const src = dayRule(fromDow);
    setRules(prev => prev.map(r => (r.dayOfWeek <= 4 ? { ...r, isClosed: src.isClosed, windows: JSON.parse(JSON.stringify(src.windows || [])) } : r)));
  }

  function copyToWeekend(fromDow: number) {
    const src = dayRule(fromDow);
    setRules(prev => prev.map(r => (r.dayOfWeek >= 5 ? { ...r, isClosed: src.isClosed, windows: JSON.parse(JSON.stringify(src.windows || [])) } : r)));
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1>Openingstijden</h1>
        <div className="page-actions" style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <label style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            <span>Slot-size</span>
            <input type="number" min={5} max={60} value={hours.slotMinutes} onChange={(e) => setHours(h => ({ ...h, slotMinutes: Number(e.target.value) }))} />
          </label>
          <label style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            <span>Bereiding (min)</span>
            <input type="number" min={0} max={120} value={hours.prepMinutes} onChange={(e) => setHours(h => ({ ...h, prepMinutes: Number(e.target.value) }))} />
          </label>
          <button className="btn" onClick={saveAll}>Opslaan</button>
          {toast && <span className="note">{toast}</span>}
        </div>
      </div>
      <div className="page-scroll">
      <div className="settings-card">
        <div className="settings-card-header"><div className="settings-card-title">Weekrooster</div></div>
        <div className="settings-card-body" style={{ display: "grid", gap: 10 }}>
          {Array.from({ length: 7 }).map((_, idx) => {
            const dow = idx; // 0=Mon..6=Sun
            const dr = dayRule(dow);
            return (
              <div key={dow} style={{ display: "grid", gridTemplateColumns: "80px 1fr 260px", gap: 8, alignItems: "center" }}>
                <div style={{ fontWeight: 600 }}>{DAYS[dow]}</div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <label><input type="checkbox" checked={!dr.isClosed} onChange={(e) => updateDayRule(dow, { isClosed: !e.target.checked })} /> Open</label>
                  <button className="btn" onClick={() => updateDayRule(dow, { windows: [...(dr.windows || []), { start: "11:30", end: "21:00" }] })}>Tijdvak toevoegen</button>
                </div>
                <div>
                  {(dr.windows || []).length === 0 && <div style={{ opacity: 0.6 }}>Geen tijdvakken</div>}
                  {(dr.windows || []).map((w, i) => (
                    <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 80px", gap: 6, alignItems: "center", marginBottom: 6 }}>
                      <label>
                        <div>Start</div>
                        <input type="time" value={w.start} onChange={(e) => {
                          const next = (dr.windows || []).slice();
                          next[i] = { ...next[i], start: e.target.value };
                          updateDayRule(dow, { windows: next });
                        }} />
                      </label>
                      <label>
                        <div>Einde</div>
                        <input type="time" value={w.end} onChange={(e) => {
                          const next = (dr.windows || []).slice();
                          next[i] = { ...next[i], end: e.target.value };
                          updateDayRule(dow, { windows: next });
                        }} />
                      </label>
                      <div>
                        <button className="btn" onClick={() => {
                          const next = (dr.windows || []).slice();
                          const br = { start: "15:00", end: "15:30" };
                          next[i] = { ...next[i], breaks: [...(next[i].breaks || []), br] } as any;
                          updateDayRule(dow, { windows: next });
                        }}>Break toevoegen</button>
                      </div>
                      <div>
                        <button className="btn btn-danger" onClick={() => {
                          const next = (dr.windows || []).slice();
                          next.splice(i, 1);
                          updateDayRule(dow, { windows: next });
                        }}>Verwijder</button>
                      </div>
                      {(w.breaks || []).map((b, bi) => (
                        <div key={bi} style={{ gridColumn: "1/-1", display: "grid", gridTemplateColumns: "1fr 1fr 80px", gap: 6, alignItems: "center" }}>
                          <label>
                            <div>Break start</div>
                            <input type="time" value={b.start} onChange={(e) => {
                              const next = (dr.windows || []).slice();
                              const wb = next[i].breaks || [];
                              wb[bi] = { ...wb[bi], start: e.target.value } as any;
                              next[i] = { ...next[i], breaks: wb } as any;
                              updateDayRule(dow, { windows: next });
                            }} />
                          </label>
                          <label>
                            <div>Break einde</div>
                            <input type="time" value={b.end} onChange={(e) => {
                              const next = (dr.windows || []).slice();
                              const wb = next[i].breaks || [];
                              wb[bi] = { ...wb[bi], end: e.target.value } as any;
                              next[i] = { ...next[i], breaks: wb } as any;
                              updateDayRule(dow, { windows: next });
                            }} />
                          </label>
                          <div>
                            <button className="btn btn-danger" onClick={() => {
                              const next = (dr.windows || []).slice();
                              const wb = next[i].breaks || [];
                              wb.splice(bi, 1);
                              next[i] = { ...next[i], breaks: wb } as any;
                              updateDayRule(dow, { windows: next });
                            }}>Verwijder</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" onClick={() => copyToAll(0)}>Copy naar alle</button>
            <button className="btn" onClick={() => copyToWeekdays(0)}>Copy naar week</button>
            <button className="btn" onClick={() => copyToWeekend(5)}>Copy naar weekend</button>
          </div>
        </div>
      </div>

      <div className="settings-card">
        <div className="settings-card-header"><div className="settings-card-title">Uitzonderingen</div></div>
        <div className="settings-card-body" style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "160px 160px 120px 1fr 120px", gap: 8, alignItems: "center" }}>
            <label>
              <div>Start datum</div>
              <input type="date" id="exc-start" />
            </label>
            <label>
              <div>Eind datum</div>
              <input type="date" id="exc-end" />
            </label>
            <label>
              <div>Gesloten</div>
              <input type="checkbox" id="exc-closed" defaultChecked />
            </label>
            <label>
              <div>Notitie</div>
              <input type="text" id="exc-note" placeholder="bv. Kerst" />
            </label>
            <button className="btn" onClick={async () => {
              const s = (document.getElementById("exc-start") as HTMLInputElement)?.value;
              const e = (document.getElementById("exc-end") as HTMLInputElement)?.value;
              const c = (document.getElementById("exc-closed") as HTMLInputElement)?.checked;
              const n = (document.getElementById("exc-note") as HTMLInputElement)?.value || undefined;
              if (!s || !e) return;
              await ohCreateException({ startDate: s, endDate: e, isClosed: !!c, note: n });
              setExceptions(await ohListExceptions());
            }}>Toevoegen</button>
          </div>
          <div className="table" role="table">
            <div className="table-row table-head" role="row" style={{ display: "grid", gridTemplateColumns: "160px 160px 120px 1fr 120px" }}>
              <div>Start</div><div>Eind</div><div>Status</div><div>Notitie</div><div>Acties</div>
            </div>
            {exceptions.map((x: any) => (
              <div key={x.id} className="table-row" role="row" style={{ display: "grid", gridTemplateColumns: "160px 160px 120px 1fr 120px", alignItems: "center" }}>
                <div>{new Date(x.startDate).toLocaleDateString()}</div>
                <div>{new Date(x.endDate).toLocaleDateString()}</div>
                <div>{x.isClosed ? "Gesloten" : "Open"}</div>
                <div>{x.note || ""}</div>
                <div>
                  <button className="btn btn-danger" onClick={async () => { await ohDeleteException(x.id); setExceptions(await ohListExceptions()); }}>Verwijder</button>
                </div>
              </div>
            ))}
            {exceptions.length === 0 && (<div className="table-row" role="row"><div>Geen uitzonderingen</div></div>)}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
