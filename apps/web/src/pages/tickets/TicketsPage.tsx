import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiListOrders, apiDevResetOrders, type OrderDTO } from "../../api/pos/orders";
import { Info, CreditCard } from "lucide-react";
import { deriveOrderTitle, deriveOrderChips } from "../../lib/orders/bonheader";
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

  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const filter = useMemo(() => (params.get("filter") || "all").toLowerCase(), [params]);
  const typeFilter = useMemo(() => (params.get("type") || "").toUpperCase(), [params]);
  const sourceFilter = useMemo(() => (params.get("source") || "").toUpperCase(), [params]);
  const intentFilter = useMemo(() => (params.get("intent") || "").toUpperCase(), [params]);
  const statusFilter = useMemo(() => (params.get("status") || "").toUpperCase(), [params]);
  const payFilter = useMemo(() => (params.get("pay") || params.get("paymentStatus") || "").toUpperCase(), [params]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        const res = await apiListOrders();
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

  // Lightweight reload function without toggling the loading spinner (for background refreshes)
  const refreshTickets = async () => {
    try {
      const res = await apiListOrders();
      setTickets(res.orders || []);
    } catch (e) {
      // silent
    }
  };

  // Auto-refresh when the window gains focus (user returns from checkout or another view)
  useEffect(() => {
    const onFocus = () => { refreshTickets(); };
    window.addEventListener("focus", onFocus);
    return () => { window.removeEventListener("focus", onFocus); };
  }, []);

  // Auto-refresh polling when filtering by payment status to keep Betaald/Onbetaald snappy
  useEffect(() => {
    let timer: number | undefined;
    if (payFilter) {
      // Poll every 4s to reflect recent payments
      timer = window.setInterval(() => { refreshTickets(); }, 4000);
    }
    return () => { if (typeof timer !== "undefined") window.clearInterval(timer); };
  }, [payFilter]);

  const filtered = useMemo(() => {
    let arr = tickets || [];
    // Primary legacy filters
    if (filter === "tables") arr = arr.filter((o: any) => !!(o.table || o.tableId));
    if (filter === "name") arr = arr.filter((o: any) => !!(o.customer || (o.note && o.note.length > 0)));
    if (filter === "takeaway") arr = arr.filter((o: any) => ((o as any).type || (o as any).orderType || "").toUpperCase() === "TAKEAWAY" || ((o as any).type || "").toUpperCase() === "AFHAAL");
    // New advanced filters
    if (typeFilter) {
      const tf = typeFilter;
      arr = arr.filter((o: any) => {
        const t = ((o.type || o.orderType || "").toString().toUpperCase());
        if (tf === "TER_PLAATSE") return !!(o.table || o.tableId);
        return t === tf;
      });
    }
    if (sourceFilter) {
      const sf = sourceFilter;
      arr = arr.filter((o: any) => ((o.source || "").toString().toUpperCase()) === sf || (sf === "WEB" && ((o.source || "").toString().toUpperCase() === "WEBSHOP")));
    }
    if (intentFilter) {
      const inf = intentFilter;
      arr = arr.filter((o: any) => ((o.paymentIntent || "").toString().toUpperCase()) === inf);
    }
    if (statusFilter) {
      const sf = statusFilter;
      arr = arr.filter((o: any) => {
        const s = ((o.status || "OPEN").toString().toUpperCase());
        if (sf === "OPEN") return s === "OPEN" || s === "PARKED"; // normalize PARKED
        return s === sf;
      });
    }
    if (payFilter) {
      const pf = payFilter;
      arr = arr.filter((o: any) => {
        const ps = ((o.paymentStatus || "").toString().toUpperCase());
        const st = ((o.status || "").toString().toUpperCase());
        if (pf === "PAID") return ps === "PAID" || st === "PAID" || st === "COMPLETED";
        if (pf === "UNPAID") return ps === "UNPAID" || st === "OPEN" || st === "PARKED" || st === "READY" || st === "SENT" || st === "IN_PREP";
        return true;
      });
    }
    // Search filter
    const q = search.trim().toLowerCase();
    if (q) {
      arr = arr.filter((o: any) => {
        const label = (o.label || o.draftLabel || o.receiptLabel || "").toLowerCase();
        const tableName = (o.table?.name || "").toLowerCase();
        const customerName = (o.customer?.name || "").toLowerCase();
        const customerPhone = (o.customer?.phoneE164 || "").toLowerCase();
        const note = (o.note || "").toLowerCase();
        return label.includes(q) || tableName.includes(q) || customerName.includes(q) || customerPhone.includes(q) || note.includes(q);
      });
    }
    // Sort newest first
    arr = arr.slice().sort((a: any, b: any) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
    return arr;
  }, [tickets, filter, search, typeFilter, sourceFilter, intentFilter, statusFilter, payFilter]);

  return (
    <div className="page" style={{ padding: 0, height: "100%", display: "flex", flexDirection: "column" }}>
      {/* Sticky overlay header */}
      <div style={{ position: "sticky", top: 0, zIndex: 2, background: "#fff", borderBottom: "1px solid #e5e7eb", padding: 12, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="btn" onClick={() => navigate("/pos")}>← Terug</button>
          <h1 style={{ margin: 0 }}>Bonnen</h1>
            <div style={{ display: "flex", gap: 8, marginLeft: 8 }}>
              <button className={`chip ${(filter === "all" && !typeFilter && !sourceFilter && !intentFilter && !statusFilter && !payFilter) ? "active" : ""}`} onClick={() => navigate("/tickets?filter=all")}>Alle</button>
              <button className={`chip ${typeFilter === "AFHAAL" || filter === "takeaway" ? "active" : ""}`} onClick={() => navigate("/tickets?type=AFHAAL")}>Afhaal</button>
              <button className={`chip ${typeFilter === "TER_PLAATSE" ? "active" : ""}`} onClick={() => navigate("/tickets?type=TER_PLAATSE")}>Tafels</button>
              <button className={`chip ${typeFilter === "LOS" ? "active" : ""}`} onClick={() => navigate("/tickets?type=LOS")}>Los</button>
              <button className={`chip ${typeFilter === "DELIVERY" ? "active" : ""}`} onClick={() => navigate("/tickets?type=DELIVERY")}>Bezorging</button>
              <button className={`chip ${typeFilter === "ONLINE" ? "active" : ""}`} onClick={() => navigate("/tickets?type=ONLINE")}>Webshop</button>
              <button className={`chip ${filter === "name" ? "active" : ""}`} onClick={() => navigate("/tickets?filter=name")}>Op naam</button>
              <button className={`chip ${intentFilter === "PAY_LATER" ? "active" : ""}`} onClick={() => navigate("/tickets?intent=PAY_LATER")}>Pay-later</button>
              <button className={`chip ${statusFilter === "COMPLETED" ? "active" : ""}`} onClick={() => navigate("/tickets?status=COMPLETED")}>Afgehandeld</button>
              <button className={`chip ${payFilter === "PAID" ? "active" : ""}`} onClick={() => navigate("/tickets?pay=PAID")}>Betaald</button>
              <button className={`chip ${payFilter === "UNPAID" ? "active" : ""}`} onClick={() => navigate("/tickets?pay=UNPAID")}>Onbetaald</button>
          </div>
        </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input className="orders-search" placeholder="Zoek label, tafel, naam, telefoon, notitie…" value={search} onChange={(e) => setSearch(e.target.value)} />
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
                const next = await apiListOrders();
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
            const s = (o.status || "OPEN").toUpperCase();
            const statusLabel = s === "OPEN" || s === "PARKED" ? "Open" : s;
            const total = euro(toTotal(o));
            const title = deriveOrderTitle(o);
            const chips = deriveOrderChips(o);
            const paymentStatus = (o.paymentStatus || "").toString().toUpperCase();
            const isPaid = paymentStatus === "PAID" || s === "PAID" || s === "COMPLETED";
            return (
              <button key={o.id}
                className="ticket-row"
                onClick={() => { setActiveOrderId(o.id); navigate("/pos"); }}
                style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", alignItems: "center", padding: 12, borderBottom: "1px solid #eee", background: "#fff", gap: 8 }}
              >
                {/* Row action buttons at start */}
                <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <button
                    className="btn"
                    title="Details"
                    onClick={(e) => { e.stopPropagation(); navigate(`/orders/${o.id}`); }}
                    style={{ width: 28, height: 28, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                  >
                    <Info size={16} strokeWidth={1.75} />
                  </button>
                  <button
                    className="btn"
                    title={isPaid ? "Reeds betaald" : "Betaal"}
                    disabled={isPaid}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveOrderId(o.id);
                      navigate("/checkout", { state: { orderId: o.id } });
                    }}
                    style={{ width: 28, height: 28, display: "inline-flex", alignItems: "center", justifyContent: "center", opacity: isPaid ? 0.5 : 1 }}
                  >
                    <CreditCard size={16} strokeWidth={1.75} />
                  </button>
                </div>
                <div style={{ display: "grid", gap: 4 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontWeight: 800 }}>{title}</span>
                    <span style={{ fontSize: 12, color: "#6b7280" }}>{statusLabel}</span>
                    {chips.map((c) => (
                      <span key={c.key} style={{ fontSize: 12, background: "#fff", color: "#1f2937", padding: "2px 6px", borderRadius: 999, border: "1px solid #e5e7eb" }}>{c.label}</span>
                    ))}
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
