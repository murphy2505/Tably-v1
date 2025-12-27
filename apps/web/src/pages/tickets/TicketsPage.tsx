import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiListTickets, apiDevResetOrders, type OrderDTO } from "../../api/pos/orders";
import { usePosSession } from "../../stores/posSessionStore";

function euro(cents: number | undefined | null): string {
  const v = typeof cents === "number" ? cents : 0;
  try { return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(v / 100); } catch { return `${(v/100).toFixed(2)} EUR`; }
}

function toTotal(order: OrderDTO): number {
  if (typeof order.totalInclVatCents === "number") return order.totalInclVatCents;
  const lines = order.lines || [];
  return lines.reduce((sum, l) => sum + (l.priceCents || 0) * (l.qty || 0), 0);
}

export default function TicketsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setActiveOrderId } = usePosSession();
  const [tickets, setTickets] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [devResetting, setDevResetting] = useState(false);
  const [devMessage, setDevMessage] = useState<string | null>(null);

  const filter = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return (params.get("filter") || "all").toLowerCase();
  }, [location.search]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        const res = await apiListTickets();
        if (!cancelled) setTickets(res.orders || []);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Kon bonnen niet laden");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [location.key]);

  const filtered = useMemo(() => {
    let arr = tickets || [];
    // Filter by tab
    if (filter === "tables") arr = arr.filter((o: any) => !!(o.table || o.tableId));
    if (filter === "name") arr = arr.filter((o: any) => !!(o.customer || (o.note && o.note.length > 0)));
    if (filter === "takeaway") arr = arr.filter((o: any) => (o as any).orderType === "TAKEAWAY");
    // Search filter
    const q = search.trim().toLowerCase();
    if (q) {
      arr = arr.filter((o: any) => {
        const label = (o.draftLabel || o.receiptLabel || "").toLowerCase();
        const tableName = (o.table?.name || "").toLowerCase();
        const customerName = (o.customer?.name || "").toLowerCase();
        const note = (o.note || "").toLowerCase();
        return (
          label.includes(q) ||
          tableName.includes(q) ||
          customerName.includes(q) ||
          note.includes(q)
        );
      });
    }
    // Sort newest first
    arr = arr.slice().sort((a: any, b: any) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
    return arr;
  }, [tickets, filter, search]);

  return (
    <div className="page" style={{ padding: 0, height: "100%", display: "flex", flexDirection: "column" }}>
      {/* Sticky overlay header */}
      <div style={{ position: "sticky", top: 0, zIndex: 2, background: "#fff", borderBottom: "1px solid #e5e7eb", padding: 12, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="btn" onClick={() => navigate("/pos")}>← Terug</button>
          <h1 style={{ margin: 0 }}>Bonnen</h1>
          <div style={{ display: "flex", gap: 8, marginLeft: 8 }}>
            <button className={`chip ${filter === "all" ? "active" : ""}`} onClick={() => navigate("/tickets?filter=all")}>Alle</button>
            <button className={`chip ${filter === "tables" ? "active" : ""}`} onClick={() => navigate("/tickets?filter=tables")}>Tafels</button>
            <button className={`chip ${filter === "name" ? "active" : ""}`} onClick={() => navigate("/tickets?filter=name")}>Op naam</button>
            <button className={`chip ${filter === "takeaway" ? "active" : ""}`} onClick={() => navigate("/tickets?filter=takeaway")}>Afhaal</button>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input className="orders-search" placeholder="Zoek bon, tafel, naam…" value={search} onChange={(e) => setSearch(e.target.value)} />
          {(((import.meta as any)?.env?.PROD) !== true) && (
            <button className="btn danger" disabled={devResetting} onClick={async () => {
              if (!confirm("Weet je zeker?")) return;
              setDevResetting(true);
              try {
                const res = await apiDevResetOrders();
                // clear active POS order locally
                setActiveOrderId(null);
                try { window.localStorage.setItem("tables:refresh-once", String(Date.now())); } catch {}
                // refresh tickets list
                const next = await apiListTickets();
                setTickets(next.orders || []);
                setDevMessage(`Reset: ${res.cancelledCount} bonnen gesloten`);
                setTimeout(() => setDevMessage(null), 2500);
              } catch (e: any) {
                setDevMessage(e?.message || "Reset mislukt");
                setTimeout(() => setDevMessage(null), 2500);
              } finally {
                setDevResetting(false);
              }
            }}>Reset bonnen (DEV)</button>
          )}
        </div>
      </div>

      {/* Scroll container */}
      <div style={{ flex: "1 1 0", minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: 12 }}>
        {devMessage && (
          <div style={{ marginBottom: 8, background: "#111827", color: "#fff", padding: "8px 12px", borderRadius: 8 }}>
            {devMessage}
          </div>
        )}
        {loading && <div style={{ padding: 16 }}>Laden…</div>}
        {error && <div style={{ padding: 16, color: "#b91c1c" }}>{error}</div>}
        {!loading && !error && filtered.length === 0 && (
          <div style={{ padding: 16, color: "#6b7280" }}>Geen bonnen gevonden</div>
        )}
        <div style={{ display: "grid" }}>
          {filtered.map((o) => {
            const created = o.createdAt ? new Date(o.createdAt) : null;
            const createdLabel = created ? created.toLocaleString("nl-NL", { dateStyle: "short", timeStyle: "short" }) : "";
            const statusLabel = (o.status || "OPEN").toUpperCase() === "PARKED" ? "Concept" : "Open";
            const total = euro(toTotal(o));
            const tableBadge = o.table ? `Tafel: ${o.table.name}` : null;
            const nameBadge = o.customer?.name || null;
            const noteBadge = o.note ? (o.note.length > 40 ? `${o.note.slice(0, 40)}…` : o.note) : null;
            const takeaway = (o as any).orderType === "TAKEAWAY";
            return (
              <button key={o.id}
                className="ticket-row"
                onClick={() => { setActiveOrderId(o.id); navigate("/pos"); }}
                style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", padding: 12, borderBottom: "1px solid #eee", background: "#fff" }}
              >
                <div style={{ display: "grid", gap: 4 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontWeight: 800 }}>{o.draftLabel || o.receiptLabel || o.id.slice(0, 8)}</span>
                    <span style={{ fontSize: 12, color: "#6b7280" }}>{statusLabel}</span>
                    {tableBadge && <span style={{ fontSize: 12, background: "#eef2ff", color: "#1d4ed8", padding: "2px 6px", borderRadius: 999 }}>{tableBadge}</span>}
                    {nameBadge && <span style={{ fontSize: 12, background: "#ecfeff", color: "#0e7490", padding: "2px 6px", borderRadius: 999 }}>{nameBadge}</span>}
                    {noteBadge && <span style={{ fontSize: 12, background: "#fef3c7", color: "#92400e", padding: "2px 6px", borderRadius: 999 }}>{noteBadge}</span>}
                    {takeaway && <span style={{ fontSize: 12, background: "#f0fdf4", color: "#166534", padding: "2px 6px", borderRadius: 999 }}>Afhaal</span>}
                  </div>
                  <div style={{ fontSize: 12, color: "#6b7280" }}>{createdLabel}</div>
                </div>
                <div style={{ fontWeight: 800 }}>{total}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
