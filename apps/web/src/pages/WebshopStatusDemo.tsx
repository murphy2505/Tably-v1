import { useEffect, useMemo, useState } from "react";
import { apiGetWebshopStatus, type WebshopStatus } from "../api/webshop/status";
import { apiGetAvailability } from "../api/planning";

export default function WebshopStatusDemo() {
  const [status, setStatus] = useState<WebshopStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [slots, setSlots] = useState<Array<{ time: string; disabled: boolean; reasons: string[]; count: number }>>([]);
  const [selected, setSelected] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiGetWebshopStatus()
      .then((s) => { setStatus(s); setError(null); })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await apiGetAvailability(date, "WEBSHOP");
        if (!alive) return;
        setSlots(res?.slots || []);
      } catch (_e) {
        setSlots([]);
      }
    })();
    return () => { alive = false; };
  }, [date]);

  return (
    <div style={{ padding: 16 }}>
      <h2>Webshop Status</h2>
      {loading && <div>Loading…</div>}
      {error && <div style={{ color: "red" }}>Error: {error}</div>}
      {status && (
        <div>
          <div>Open: {status.isOpen ? "JA" : "NEE"}</div>
          {!status.isOpen && (
            <div style={{ color: "#6b7280" }}>
              {status.reason || "GESLOTEN"}
              {status.nextOpenAt && <div>Opent: {new Date(status.nextOpenAt).toLocaleString()}</div>}
              {status.note && <div>Opmerking: {status.note}</div>}
            </div>
          )}
          <div style={{ marginTop: 16 }}>
            <div style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
              <label>Afhaaldatum</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 }}>
              {slots.map((s) => {
                const blockedForWeb = s.disabled || (s.reasons || []).includes("NO_WEBSHOP");
                const active = selected === s.time;
                return (
                  <button
                    key={s.time}
                    className={`chip ${active ? "active" : ""}`}
                    disabled={!status.isOpen || blockedForWeb}
                    onClick={() => setSelected(s.time)}
                    title={blockedForWeb ? (s.reasons?.join(", ") || "Geblokkeerd") : `Orders in slot: ${s.count}`}
                  >{s.time}</button>
                );
              })}
              {slots.length === 0 && <div style={{ opacity: 0.7 }}>Geen slots</div>}
            </div>
            <div style={{ marginTop: 12 }}>
              <button
                className="btn"
                disabled={!status.isOpen || !selected}
                onClick={() => {
                  setToast(selected ? `Afhaaltijd gekozen: ${selected}` : "Kies tijd");
                  setTimeout(() => setToast(null), 2500);
                }}
              >Bestel</button>
              {toast && <span style={{ marginLeft: 12, color: "#374151" }}>{toast}</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
