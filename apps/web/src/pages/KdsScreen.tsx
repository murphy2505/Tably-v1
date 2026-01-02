import { apiKdsList, apiKdsSetStatus } from "../api/kds";
import { apiTransitionOrder, type OrderDTO } from "../api/pos/orders";
import { useEffect, useMemo, useRef, useState } from "react";
import KdsOrderDetailSheet from "../components/kds/KdsOrderDetailSheet";
import { getTenantId } from "../services/http";

function isoDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatEuro(cents: number): string {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);
}

export default function KdsScreen() {
  const [date, setDate] = useState<string>(() => isoDate(new Date()));
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [prepMinutes, setPrepMinutes] = useState<number>(10);
  const [connected, setConnected] = useState<boolean>(false);
  const [acting, setActing] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [checkedLines, setCheckedLines] = useState<Map<string, Set<string>>>(new Map());
  const [tick, setTick] = useState<number>(Date.now());
  const [filterSource, setFilterSource] = useState<"ALL" | "AFHAAL" | "WEB" | "POS">("ALL");
  const [onlyPlanned, setOnlyPlanned] = useState<boolean>(false);
  const [detailOrder, setDetailOrder] = useState<OrderDTO | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const iv = setInterval(() => setTick(Date.now()), 30_000);
    return () => clearInterval(iv);
  }, []);

  const backoffRef = useRef(1000);
  const lastEventRef = useRef<number>(Date.now());

  async function loadAll() {
    const snap = await apiKdsList(date);
    setOrders(snap.orders || []);
    setPrepMinutes(snap.settings?.prepMinutes ?? 10);
    setCheckedLines((prev) => {
      const keepIds = new Set((snap.orders || []).map((o) => o.id));
      const next = new Map(prev);
      for (const id of next.keys()) { if (!keepIds.has(id)) next.delete(id); }
      return next;
    });
  }

  useEffect(() => {
    let cancelled = false;
    let es: EventSource | null = null;
    loadAll().catch(() => {});

    function connect() {
      if (cancelled) return;
      const tenantId = getTenantId() || "";
      es = new EventSource(`/api/core/kds/stream?date=${encodeURIComponent(date)}&tenantId=${encodeURIComponent(tenantId)}`);
      es.addEventListener("open", () => { setConnected(true); lastEventRef.current = Date.now(); });
      es.addEventListener("snapshot", (ev: MessageEvent) => {
        try {
          const data = JSON.parse(ev.data || "{}");
          setOrders(data.orders || []);
          setPrepMinutes(data.settings?.prepMinutes ?? 10);
          lastEventRef.current = Date.now();
          setConnected(true);
        } catch {}
      });
      es.addEventListener("order", () => {
        loadAll().catch(() => {});
        lastEventRef.current = Date.now();
        setConnected(true);
      });
      es.onerror = () => {
        try { es && es.close(); } catch {}
        const wait = backoffRef.current;
        backoffRef.current = Math.min(wait * 2, 5000);
        setTimeout(() => { if (!cancelled) connect(); }, wait);
      };
    }

    connect();
    return () => { cancelled = true; try { es && es.close(); } catch {} };
  }, [date]);

  useEffect(() => {
    const iv = setInterval(() => {
      const age = Date.now() - lastEventRef.current;
      // If no events for > 60s, show disconnected; otherwise connected
      setConnected(age < 60000);
    }, 5000);
    return () => clearInterval(iv);
  }, []);

  async function act(id: string, to: "IN_PREP" | "READY" | "COMPLETED") {
    try {
      setActing(id + ":" + to);
      if (to === "IN_PREP") await apiKdsSetStatus(id, "IN_PROGRESS");
      else if (to === "READY") await apiKdsSetStatus(id, "READY");
      else await apiTransitionOrder(id, to as any);
      await loadAll();
    } catch (e) {
      console.warn("kds transition failed", e);
      setToast("Actie mislukt");
    } finally {
      setActing(null);
    }
  }

  function handleRefresh() {
    lastEventRef.current = Date.now();
    loadAll().catch(() => {});
  }

  function toggleLine(orderId: string, lineId: string) {
    setCheckedLines((prev) => {
      const next = new Map(prev);
      const set = new Set(next.get(orderId) ?? []);
      if (set.has(lineId)) set.delete(lineId); else set.add(lineId);
      next.set(orderId, set);
      return next;
    });
  }

  function checkAll(orderId: string, lines: { id: string }[]) {
    setCheckedLines((prev) => {
      const next = new Map(prev);
      next.set(orderId, new Set(lines.map((l) => l.id)));
      return next;
    });
  }

  function resetAll(orderId: string) {
    setCheckedLines((prev) => {
      const next = new Map(prev);
      next.set(orderId, new Set());
      return next;
    });
  }

  const filtered = useMemo(() => {
    const list = orders.filter((o) => {
      if (onlyPlanned && !o.pickupAt) return false;
      const src = (o.source || "").toString().toUpperCase();
      if (filterSource === "WEB" && src !== "WEB" && src !== "WEBSHOP") return false;
      if (filterSource === "AFHAAL" && src !== "AFHAAL") return false;
      if (filterSource === "POS" && src !== "POS") return false;
      return true;
    });
    function dueAt(o: OrderDTO): number {
      const pick = o.pickupAt ? new Date(o.pickupAt).getTime() - prepMinutes * 60000 : null;
      return pick ?? new Date(o.createdAt).getTime();
    }
    list.sort((a,b) => dueAt(a) - dueAt(b) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const sent = list.filter(o => o.status === ("SENT" as any));
    const inPrep = list.filter(o => o.status === ("IN_PREP" as any));
    const ready = list.filter(o => o.status === ("READY" as any));
    return { sent, inPrep, ready };
  }, [orders, filterSource, onlyPlanned, prepMinutes]);

  return (
    <div className="kds-screen" style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {toast && (
        <div style={{ position: "fixed", right: 16, bottom: 16, background: "#111827", color: "white", padding: "10px 14px", borderRadius: 8, boxShadow: "0 6px 16px rgba(0,0,0,0.25)", zIndex: 1001 }}>{toast}</div>
      )}
      <div className="kds-top" style={{ padding: 12, borderBottom: "1px solid #e5e7eb", display: "flex", gap: 12, alignItems: "center" }}>
        <div style={{ fontWeight: 900, fontSize: 18 }}>KDS</div>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <div style={{ display: "flex", gap: 6 }}>
          <button className={`chip ${filterSource === "ALL" ? "active" : ""}`} onClick={() => setFilterSource("ALL")}>Alle</button>
          <button className={`chip ${filterSource === "AFHAAL" ? "active" : ""}`} onClick={() => setFilterSource("AFHAAL")}>Afhaal</button>
          <button className={`chip ${filterSource === "WEB" ? "active" : ""}`} onClick={() => setFilterSource("WEB")}>Webshop</button>
          <button className={`chip ${filterSource === "POS" ? "active" : ""}`} onClick={() => setFilterSource("POS")}>Balie</button>
        </div>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <input type="checkbox" checked={onlyPlanned} onChange={(e) => setOnlyPlanned(e.target.checked)} /> Alleen gepland
        </label>
        <button className="btn" onClick={handleRefresh}>Herladen</button>
        <span className={`status-pill ${connected ? "ready" : "error"}`}>{connected ? "Verbonden" : "Verbroken"}</span>
      </div>
      <div className="kds-columns" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, padding: 12, minHeight: 0, flex: 1 }}>
        <div style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div style={{ fontWeight: 900, marginBottom: 8, position: "sticky", top: 0, background: "#fff", zIndex: 1 }}>Nieuw</div>
          <div style={{ overflowY: "auto", minHeight: 0 }}>
            <Column title="" orders={filtered.sent} actionLabel="Start" onAction={(id) => act(id, "IN_PREP")} acting={acting} checkedLines={checkedLines} onToggle={toggleLine} onCheckAllOrder={(orderId, lines) => checkAll(orderId, lines)} onResetAllOrder={(orderId) => resetAll(orderId)} tick={tick} onDetails={(o) => setDetailOrder(o)} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div style={{ fontWeight: 900, marginBottom: 8, position: "sticky", top: 0, background: "#fff", zIndex: 1 }}>In bereiding</div>
          <div style={{ overflowY: "auto", minHeight: 0 }}>
            <Column title="" orders={filtered.inPrep} actionLabel="Klaar" onAction={(id) => act(id, "READY")} acting={acting} checkedLines={checkedLines} onToggle={toggleLine} onCheckAllOrder={(orderId, lines) => checkAll(orderId, lines)} onResetAllOrder={(orderId) => resetAll(orderId)} tick={tick} onDetails={(o) => setDetailOrder(o)} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div style={{ fontWeight: 900, marginBottom: 8, position: "sticky", top: 0, background: "#fff", zIndex: 1 }}>Gereed</div>
          <div style={{ overflowY: "auto", minHeight: 0 }}>
            <Column title="" orders={filtered.ready} actionLabel="Afgehaald" onAction={(id) => act(id, "COMPLETED")} acting={acting} checkedLines={checkedLines} onToggle={toggleLine} onCheckAllOrder={(orderId, lines) => checkAll(orderId, lines)} onResetAllOrder={(orderId) => resetAll(orderId)} tick={tick} onDetails={(o) => setDetailOrder(o)} />
          </div>
        </div>
      </div>
      <KdsOrderDetailSheet open={!!detailOrder} order={detailOrder} onClose={() => setDetailOrder(null)} onRefresh={() => loadAll()} />
    </div>
  );
}

function Column({ title, orders, actionLabel, onAction, acting, checkedLines, onToggle, onCheckAllOrder, onResetAllOrder, tick, onDetails }: { title: string; orders: OrderDTO[]; actionLabel: string | null; onAction: (id: string) => void; acting: string | null; checkedLines: Map<string, Set<string>>; onToggle: (orderId: string, lineId: string) => void; onCheckAllOrder: (orderId: string, lines: { id: string }[]) => void; onResetAllOrder: (orderId: string) => void; tick: number; onDetails: (order: OrderDTO) => void; }) {
  return (
    <div className="kds-col">
      {title && <div style={{ fontWeight: 900, marginBottom: 8 }}>{title}</div>}
      <div style={{ display: "grid", gap: 8 }}>
        {orders.map((o) => {
          const total = o.lines.reduce((s, l) => s + l.qty * l.priceCents, 0);
          const checked = checkedLines.get(o.id) ?? new Set<string>();
          const baseTimeStr = (o as any).sentAt ?? o.createdAt;
          const elapsedMin = Math.max(0, Math.floor((Date.now() - new Date(baseTimeStr).getTime()) / 60000));
          const allChecked = o.lines.length > 0 && o.lines.every((l) => checked.has(l.id));
          return (
            <div key={o.id} className="order-card">
              <div className="order-card-main">
                <div className="order-card-row" style={{ justifyContent: "space-between" }}>
                  <div className="order-card-left">
                    <div className="order-card-id">Bon #{o.id.slice(-6)}</div>
                    <div className="order-card-meta">
                      <span>{new Date(o.createdAt).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}</span>
                      <span>•</span>
                      <span>{o.lines.reduce((s, l) => s + l.qty, 0)} items</span>
                    </div>
                  </div>
                  <div className="order-card-right" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className="order-card-total">{formatEuro(total)}</div>
                    <span style={{ padding: "2px 8px", borderRadius: 999, background: "#e5e7eb", color: "#111827", fontSize: 12 }}>{elapsedMin}m</span>
                    <button className="btn" style={{ padding: "4px 8px", fontSize: 12 }} onClick={() => (allChecked ? onResetAllOrder(o.id) : onCheckAllOrder(o.id, o.lines))}>
                      {allChecked ? "Reset" : "Alles"}
                    </button>
                  </div>
                </div>
                <div className="order-card-lines">
                  {o.lines.map((l) => {
                    const isChecked = checked.has(l.id);
                    return (
                      <button
                        type="button"
                        key={l.id}
                        className="order-card-line"
                        onClick={() => onToggle(o.id, l.id)}
                        style={{ display: "flex", alignItems: "center", gap: 8, opacity: isChecked ? 0.5 : 1 }}
                      >
                        <span style={{ width: 16, height: 16, border: "2px solid #9ca3af", borderRadius: 3, background: isChecked ? "#10b981" : "transparent" }} />
                        <span className="line-qty">{l.qty}×</span>
                        <span className="line-title">{l.title}</span>
                        {(() => {
                          const groups = (l as any)?.modifiers?.groups ?? [];
                          const names: string[] = [];
                          for (const g of groups) {
                            const sel = (g?.selected ?? []) as any[];
                            for (const s of sel) if (s?.name) names.push(String(s.name));
                          }
                          return names.length > 0 ? (
                            <span className="order-row-meta" style={{ marginLeft: 6 }}>{names.join(", ")}</span>
                          ) : null;
                        })()}
                      </button>
                    );
                  })}
                </div>
                {actionLabel && (
                  <div className="order-actions" style={{ marginTop: 8, display: "flex", gap: 8 }}>
                    <button className="btn primary" onClick={() => onAction(o.id)} disabled={acting === o.id + ":IN_PREP" || acting === o.id + ":READY" || acting === o.id + ":COMPLETED"}>
                      {actionLabel}
                    </button>
                    <button className="btn" onClick={() => onDetails(o)}>Details</button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {orders.length === 0 && <div style={{ color: "#6b7280" }}>—</div>}
      </div>
    </div>
  );
}
