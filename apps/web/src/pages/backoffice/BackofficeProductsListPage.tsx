import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MoreHorizontal, ShoppingCart, Globe, TabletSmartphone } from "lucide-react";

type Visibility = { pos?: boolean; webshop?: boolean; kiosk?: boolean };

type MockProduct = {
  id: string;
  name: string;
  shortName?: string;
  category: string;
  sku?: string;
  status: "ACTIEF" | "UITVERKOCHT";
  priceCents: number;
  priceFrom?: boolean;
  variantCount: number;
  stock?: number | "INF";
  visibility: Visibility;
  badges?: Array<"POPULAIR" | "NIEUW">;
  thumbUrl?: string;
};

function euro(cents: number): string {
  try { return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100); } catch { return `€ ${(cents/100).toFixed(2)}`; }
}

const MOCK: MockProduct[] = [
  { id: "p_2001", name: "Margherita Pizza", shortName: "Margherita", category: "Pizza", sku: "SKU-PI-001", status: "ACTIEF", priceCents: 950, priceFrom: false, variantCount: 3, stock: "INF", visibility: { pos: true, webshop: true }, badges: ["POPULAIR"], thumbUrl: "https://dummyimage.com/80x80/eee/aaa.png&text=P" },
  { id: "p_2002", name: "Spicy Chicken Burger", shortName: "Spicy Burger", category: "Burgers", sku: "SKU-BU-201", status: "ACTIEF", priceCents: 1250, priceFrom: true, variantCount: 2, stock: 12, visibility: { pos: true, webshop: true, kiosk: true }, badges: ["NIEUW"], thumbUrl: "https://dummyimage.com/80x80/eee/aaa.png&text=B" },
  { id: "p_2003", name: "Caesar Salad", category: "Salades", sku: "SKU-SA-501", status: "UITVERKOCHT", priceCents: 890, priceFrom: false, variantCount: 1, stock: 0, visibility: { pos: true }, badges: [], thumbUrl: "https://dummyimage.com/80x80/eee/aaa.png&text=S" },
  { id: "p_2004", name: "Tiramisu", category: "Dessert", sku: "SKU-DE-101", status: "ACTIEF", priceCents: 650, priceFrom: false, variantCount: 0, stock: 3, visibility: { pos: true, webshop: false }, badges: [], thumbUrl: "https://dummyimage.com/80x80/eee/aaa.png&text=D" },
];

export default function BackofficeProductsListPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"ACTIEF" | "UITVERKOCHT" | "">("");
  const [visibility, setVisibility] = useState<{ pos?: boolean; webshop?: boolean; kiosk?: boolean }>({});

  const categories = useMemo(() => Array.from(new Set(MOCK.map(m => m.category))), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let arr = MOCK.slice();
    if (q) arr = arr.filter(p => p.name.toLowerCase().includes(q) || (p.sku || "").toLowerCase().includes(q));
    if (category) arr = arr.filter(p => p.category === category);
    if (statusFilter) arr = arr.filter(p => p.status === statusFilter);
    const vis = visibility;
    if (vis.pos) arr = arr.filter(p => !!p.visibility.pos);
    if (vis.webshop) arr = arr.filter(p => !!p.visibility.webshop);
    if (vis.kiosk) arr = arr.filter(p => !!p.visibility.kiosk);
    return arr;
  }, [search, category, statusFilter, visibility]);

  function toggleVisibility(key: keyof Visibility) {
    setVisibility(prev => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="page" style={{ display: "flex", flexDirection: "column", height: "100%", background: "#f9fafb" }}>
      {/* Sticky header */}
      <div style={{ position: "sticky", top: 0, zIndex: 10, background: "#ffffff", borderBottom: "1px solid #e5e7eb" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 12, padding: 12 }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "#111827" }}>Producten</div>
            <div style={{ fontSize: 13, color: "#6b7280" }}>Beheer assortiment, prijzen en zichtbaarheid</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input className="orders-search" placeholder="Zoek producten…" value={search} onChange={e => setSearch(e.target.value)} style={{ width: 280 }} />
            <button className="btn" title="Filters">Filter</button>
            <button className="btn primary" title="Nieuw product" onClick={() => navigate("/backoffice/products/new")}>Nieuw product</button>
          </div>
        </div>
        {/* Filter bar */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "0 12px 12px" }}>
          {/* Category chips */}
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "#6b7280" }}>Categorieën:</span>
            <button className={`chip ${category == null ? "active" : ""}`} onClick={() => setCategory(null)}>Alle</button>
            {categories.map(c => (
              <button key={c} className={`chip ${category === c ? "active" : ""}`} onClick={() => setCategory(c)}>{c}</button>
            ))}
          </div>
          {/* Visibility */}
          <div style={{ display: "flex", gap: 6, alignItems: "center", marginLeft: 16 }}>
            <span style={{ fontSize: 12, color: "#6b7280" }}>Zichtbaarheid:</span>
            <button className={`chip ${visibility.pos ? "active" : ""}`} onClick={() => toggleVisibility("pos")}><ShoppingCart size={14} /> POS</button>
            <button className={`chip ${visibility.webshop ? "active" : ""}`} onClick={() => toggleVisibility("webshop")}><Globe size={14} /> Webshop</button>
            <button className={`chip ${visibility.kiosk ? "active" : ""}`} onClick={() => toggleVisibility("kiosk")}><TabletSmartphone size={14} /> Kiosk</button>
          </div>
          {/* Status */}
          <div style={{ display: "flex", gap: 6, alignItems: "center", marginLeft: 16 }}>
            <span style={{ fontSize: 12, color: "#6b7280" }}>Status:</span>
            <button className={`chip ${statusFilter === "" ? "active" : ""}`} onClick={() => setStatusFilter("")}>Alle</button>
            <button className={`chip ${statusFilter === "ACTIEF" ? "active" : ""}`} onClick={() => setStatusFilter("ACTIEF")}>Actief</button>
            <button className={`chip ${statusFilter === "UITVERKOCHT" ? "active" : ""}`} onClick={() => setStatusFilter("UITVERKOCHT")}>Uitverkocht</button>
          </div>
        </div>
      </div>

      {/* Rows */}
      <div style={{ flex: "1 1 0", minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: 12 }}>
        {filtered.length === 0 ? (
          <div className="settings-card" style={{ padding: 16 }}>Geen producten gevonden.</div>
        ) : (
          <div className="settings-card" style={{ padding: 0 }}>
            {filtered.map((p) => {
              const priceLabel = p.priceFrom ? `vanaf ${euro(p.priceCents)}` : euro(p.priceCents);
              const stockLabel = p.stock === "INF" ? "∞" : typeof p.stock === "number" ? String(p.stock) : "—";
              const lowStock = typeof p.stock === "number" && p.stock >= 0 && p.stock <= 5;
              const isSoldOut = p.status === "UITVERKOCHT" || (typeof p.stock === "number" && p.stock === 0);
              return (
                <button key={p.id} className="ticket-row" onClick={() => navigate(`/backoffice/products/${p.id}`)} style={{ display: "grid", gridTemplateColumns: "40px 1fr auto auto auto auto auto 28px", alignItems: "center", gap: 12, padding: 12, borderBottom: "1px solid #f3f4f6", background: "#ffffff" }}>
                  {/* Thumb */}
                  <div style={{ width: 40, height: 40, borderRadius: 6, overflow: "hidden", background: "#f3f4f6" }}>
                    {p.thumbUrl ? <img src={p.thumbUrl} alt="thumb" width={40} height={40} style={{ display: "block" }} /> : null}
                  </div>
                  {/* Name + subline */}
                  <div style={{ display: "grid" }}>
                    <div style={{ fontWeight: 800, color: "#111827" }}>{p.name}</div>
                    <div style={{ fontSize: 12, color: "#6b7280" }}>{p.category}{p.sku ? ` • ${p.sku}` : ""}</div>
                  </div>
                  {/* Variants */}
                  <div style={{ fontSize: 12, color: "#374151" }}>{p.variantCount} varianten</div>
                  {/* Price */}
                  <div style={{ fontWeight: 700 }}>{priceLabel}</div>
                  {/* Stock */}
                  <div style={{ fontSize: 12, color: isSoldOut ? "#b91c1c" : lowStock ? "#b45309" : "#374151" }}>{stockLabel}</div>
                  {/* Visibility */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {p.visibility.pos && <span title="POS" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "#374151" }}><ShoppingCart size={14} /> POS</span>}
                    {p.visibility.webshop && <span title="Webshop" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "#374151" }}><Globe size={14} /> Webshop</span>}
                    {p.visibility.kiosk && <span title="Kiosk" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "#374151" }}><TabletSmartphone size={14} /> Kiosk</span>}
                  </div>
                  {/* Badges */}
                  <div style={{ display: "flex", gap: 6 }}>
                    {p.badges?.includes("POPULAIR") && <span style={{ fontSize: 12, padding: "2px 6px", borderRadius: 999, border: "1px solid #fde68a", background: "#fef3c7", color: "#92400e" }}>Populair</span>}
                    {p.badges?.includes("NIEUW") && <span style={{ fontSize: 12, padding: "2px 6px", borderRadius: 999, border: "1px solid #bfdbfe", background: "#dbeafe", color: "#1e3a8a" }}>Nieuw</span>}
                  </div>
                  {/* Actions */}
                  <button className="btn" title="Acties" style={{ width: 28, height: 28, display: "inline-flex", alignItems: "center", justifyContent: "center" }} onClick={(e) => { e.stopPropagation(); alert("Acties (mock)"); }}>
                    <MoreHorizontal size={16} />
                  </button>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
