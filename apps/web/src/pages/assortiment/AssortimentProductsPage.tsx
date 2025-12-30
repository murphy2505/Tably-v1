import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShoppingCart, Globe, TabletSmartphone, Pencil } from "lucide-react";
import { apiListProducts, type Product as ApiProduct } from "../../api/pos/products";

/* ======================
   Types
====================== */

type Visibility = {
  pos?: boolean;
  webshop?: boolean;
  kiosk?: boolean;
};

type Product = {
  id: string;
  name: string;
  category: string; // label
  status: "ACTIEF" | "UITVERKOCHT";
  priceCents: number;
  variantCount: number;
  visibility: Visibility;
  imageUrl?: string | null;
};

/* ======================
   Helpers
====================== */

function euro(cents: number) {
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map(p => p[0])
    .join("")
    .toUpperCase();
}

/* ======================
   Component
====================== */

export default function AssortimentProductsPage() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [status, setStatus] = useState<"" | "ACTIEF" | "UITVERKOCHT">("");
  const [visibility, setVisibility] = useState<Visibility>({});

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setError(null);
        setLoading(true);
        const list = await apiListProducts();
        if (!alive) return;
        const mapped: Product[] = (list || []).map((p: ApiProduct) => ({
          id: p.id,
          name: p.name,
          category: p.category?.name || "—",
          status: p.isActive ? "ACTIEF" : "UITVERKOCHT",
          priceCents: p.basePriceCents || 0,
          variantCount: Array.isArray((p as any).variants) ? (p as any).variants.length : 0,
          visibility: { pos: true },
          imageUrl: (p as any).imageUrl || null,
        }));
        setProducts(mapped);
      } catch (e: any) {
        if (!alive) return;
        setError(e?.message || "Kon producten niet laden");
        setProducts([]);
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(products.map(p => p.category))).filter((c) => c && c !== "—"),
    [products]
  );

  const filtered = useMemo(() => {
    return products.filter(p => {
      if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (category && p.category !== category) return false;
      if (status && p.status !== status) return false;
      if (visibility.pos && !p.visibility.pos) return false;
      if (visibility.webshop && !p.visibility.webshop) return false;
      if (visibility.kiosk && !p.visibility.kiosk) return false;
      return true;
    });
  }, [products, search, category, status, visibility]);

  function toggleVisibility(key: keyof Visibility) {
    setVisibility(v => ({ ...v, [key]: !v[key] }));
  }

  const COLS = "32px 44px 1fr 120px 100px 110px 140px";

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "#f9fafb" }}>
      {/* ================= Header ================= */}
      <div style={{ position: "sticky", top: 0, zIndex: 10, background: "#fff", borderBottom: "1px solid #e5e7eb" }}>
        <div style={{ display: "flex", justifyContent: "space-between", padding: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22 }}>Producten</h1>
            <div style={{ fontSize: 13, color: "#6b7280" }}>
              Beheer assortiment, prijzen en zichtbaarheid
            </div>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <input
              placeholder="Zoek product…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ width: 240 }}
            />
            <button onClick={() => navigate("/assortiment/products/new")}>
              Nieuw product
            </button>
          </div>
        </div>

        {/* Filters */}
        <div style={{ display: "flex", gap: 12, padding: "0 12px 12px", flexWrap: "wrap" }}>
          <div>
            <strong>Categorie:</strong>{" "}
            <button onClick={() => setCategory(null)}>Alle</button>
            {categories.map(c => (
              <button key={c} onClick={() => setCategory(c)}>{c}</button>
            ))}
          </div>

          <div>
            <strong>Status:</strong>{" "}
            <button onClick={() => setStatus("")}>Alle</button>
            <button onClick={() => setStatus("ACTIEF")}>Actief</button>
            <button onClick={() => setStatus("UITVERKOCHT")}>Uitverkocht</button>
          </div>

          <div>
            <strong>Zichtbaar:</strong>{" "}
            <button onClick={() => toggleVisibility("pos")}><ShoppingCart size={14} /></button>
            <button onClick={() => toggleVisibility("webshop")}><Globe size={14} /></button>
            <button onClick={() => toggleVisibility("kiosk")}><TabletSmartphone size={14} /></button>
          </div>
        </div>
      </div>

      {/* ================= List ================= */}
      <div style={{ flex: 1, overflow: "auto", padding: 12 }}>
        {loading && <div>Producten laden…</div>}
        {!loading && error && (
          <div style={{ background: "#fee2e2", color: "#991b1b", padding: 12, borderRadius: 8, marginBottom: 12 }}>
            {error}
          </div>
        )}
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 8 }}>
          {/* Header row */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: COLS,
              padding: 12,
              fontWeight: 700,
              fontSize: 13,
              borderBottom: "1px solid #e5e7eb",
              background: "#fafafa",
            }}
          >
            <div />
            <div>Foto</div>
            <div>Product</div>
            <div>Status</div>
            <div>Prijs</div>
            <div>Varianten</div>
            <div>Zichtbaarheid</div>
          </div>

          {filtered.map(p => (
            <div
              key={p.id}
              onClick={() => navigate(`/assortiment/products/${p.id}`)}
              style={{
                display: "grid",
                gridTemplateColumns: COLS,
                padding: 12,
                borderBottom: "1px solid #f3f4f6",
                cursor: "pointer",
                alignItems: "center",
              }}
            >
              {/* Edit */}
              <button
                onClick={e => {
                  e.stopPropagation();
                  navigate(`/assortiment/products/${p.id}`);
                }}
              >
                <Pencil size={14} />
              </button>

              {/* Image */}
              <div style={{
                width: 40,
                height: 40,
                borderRadius: 8,
                background: "#e5e7eb",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
              }}>
                {p.imageUrl ? <img src={p.imageUrl} /> : initials(p.name)}
              </div>

              {/* Name */}
              <div>
                <div style={{ fontWeight: 700 }}>{p.name}</div>
                <div style={{ fontSize: 12, color: "#6b7280" }}>{p.category}</div>
              </div>

              {/* Status */}
              <div>{p.status}</div>

              {/* Price */}
              <div>{euro(p.priceCents)}</div>

              {/* Variants */}
              <div>{p.variantCount > 0 ? `${p.variantCount} varianten` : "—"}</div>

              {/* Visibility */}
              <div style={{ display: "flex", gap: 8 }}>
                {p.visibility.pos && <ShoppingCart size={16} />}
                {p.visibility.webshop && <Globe size={16} />}
                {p.visibility.kiosk && <TabletSmartphone size={16} />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
