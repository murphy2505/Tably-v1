import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Link, useNavigate, useParams } from "react-router-dom";

function useTenantId() {
  // For now read from localStorage or default; later inject via env or domain mapping
  return localStorage.getItem("tenantId") || "demo-tenant";
}

async function apiGet(path: string) {
  const tenantId = useTenantId();
  const res = await fetch(`/api${path}`, { headers: { "x-tenant-id": tenantId } });
  return res.json();
}

async function apiPost(path: string, body: any) {
  const tenantId = useTenantId();
  const res = await fetch(`/api${path}`, { method: "POST", headers: { "Content-Type": "application/json", "x-tenant-id": tenantId }, body: JSON.stringify(body) });
  return res.json();
}

function Layout({ children }: { children: any }) {
  const navigate = useNavigate();
  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: 12 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <Link to="/">Tably Webshop</Link>
        <nav style={{ display: "flex", gap: 12 }}>
          <Link to="/cart">Winkelmand</Link>
          <button onClick={() => navigate("/checkout")} className="btn">Afrekenen</button>
        </nav>
      </header>
      {children}
    </div>
  );
}

function MenusPage() {
  const [menus, setMenus] = React.useState<any[]>([]);
  React.useEffect(() => { (async () => {
    const data = await apiGet(`/core/catalog?channel=webshop`);
    setMenus(data?.menus || []);
  })(); }, []);
  return (
    <Layout>
      <h1>Menukaarten</h1>
      <div style={{ display: "grid", gap: 8 }}>
        {menus.map((m) => (
          <Link key={m.id} to={`/menu/${m.id}`} className="order-row">{m.name}</Link>
        ))}
      </div>
    </Layout>
  );
}

function MenuDetailPage() {
  const { menuId } = useParams();
  const [sections, setSections] = React.useState<any[]>([]);
  React.useEffect(() => { (async () => {
    const data = await apiGet(`/core/catalog?channel=webshop&menuId=${menuId}`);
    setSections(data?.sections || []);
  })(); }, [menuId]);
  return (
    <Layout>
      <h1>Menu</h1>
      {sections.map((s) => (
        <div key={s.id} style={{ marginBottom: 12 }}>
          <div style={{ fontWeight: 800 }}>{s.name}</div>
          <div style={{ display: "grid", gap: 6 }}>
            {s.items.map((p: any) => (
              <Link key={p.id} to={`/p/${p.id}`} className="order-row">{p.name} — €{(p.priceCents/100).toFixed(2)}</Link>
            ))}
          </div>
        </div>
      ))}
    </Layout>
  );
}

function ProductPage() {
  const { productId } = useParams();
  const [product, setProduct] = React.useState<any>(null);
  React.useEffect(() => { (async () => {
    const data = await apiGet(`/core/catalog/products/${productId}`);
    setProduct(data?.data || null);
  })(); }, [productId]);
  if (!product) return <Layout><div>Product laden…</div></Layout>;
  return (
    <Layout>
      <h1>{product.name}</h1>
      <div className="order-row-meta">€{(product.priceInclVatCents/100).toFixed(2)}</div>
      <button className="btn">In winkelmand</button>
    </Layout>
  );
}

function CartPage() {
  return <Layout><h1>Winkelmand</h1><div>Mock cart</div></Layout>;
}
function CheckoutPage() {
  const [creating, setCreating] = React.useState(false);
  const navigate = useNavigate();
  return (
    <Layout>
      <h1>Checkout</h1>
      <button className="btn success" disabled={creating} onClick={async () => {
        setCreating(true);
        const payload = { source: "WEB", type: "AFHAAL", kind: "TRACKED" };
        const res = await apiPost(`/core/orders`, payload);
        const id = res?.order?.id;
        if (id) navigate(`/order/${id}`);
        setCreating(false);
      }}>Bestel</button>
    </Layout>
  );
}

function OrderStatusPage() {
  const { id } = useParams();
  const [status, setStatus] = React.useState("PENDING_ACCEPT");
  React.useEffect(() => {
    const ev = new EventSource(`/api/core/orders/${id}/events`);
    ev.addEventListener("order", (msg: any) => {
      try { const data = JSON.parse((msg as MessageEvent).data); if (data?.orderId === id && data?.status) setStatus(data.status); } catch {}
    });
    return () => ev.close();
  }, [id]);
  return <Layout><h1>Bestelstatus</h1><div>Status: {status}</div></Layout>;
}

import * as React from "react";

const root = createRoot(document.getElementById("root")!);
root.render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MenusPage />} />
        <Route path="/menu/:menuId" element={<MenuDetailPage />} />
        <Route path="/p/:productId" element={<ProductPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/order/:id" element={<OrderStatusPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
