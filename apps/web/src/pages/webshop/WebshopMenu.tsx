import { useEffect, useState } from "react";
import { apiListProducts, type ProductDTO } from "../../api/catalog";
import { apiCreateOrder, apiAddOrderLine, apiLinkCustomerToOrder, type OrderDTO } from "../../api/pos/orders";

export default function WebshopMenu() {
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderDTO | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await apiListProducts();
        const list = (res.products || []).filter(p => p.visibility?.webshop !== false);
        setProducts(list);
      } catch (e) {
        setError("Kon menukaart niet laden");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function ensureOrder(): Promise<OrderDTO> {
    if (order) return order;
    const created = await apiCreateOrder({ type: "AFHAAL", source: "WEB" });
    try {
      const saved = window.localStorage.getItem("webshopCustomer");
      if (saved) {
        const c = JSON.parse(saved); if (c?.id) {
          const linked = await apiLinkCustomerToOrder(created.id, c.id);
          setOrder(linked);
          try { window.sessionStorage.setItem("webshopOrderId", linked.id); } catch {}
          return linked;
        }
      }
    } catch {}
    setOrder(created);
    try { window.sessionStorage.setItem("webshopOrderId", created.id); } catch {}
    return created;
  }

  async function addToCart(productId: string) {
    try {
      const o = await ensureOrder();
      const updated = await apiAddOrderLine(o.id, productId, 1);
      setOrder(updated);
      try { window.sessionStorage.setItem("webshopOrderId", updated.id); } catch {}
    } catch (e) {
      setError("Toevoegen mislukt");
    }
  }

  return (
    <div className="page" style={{ padding: 16 }}>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 22, fontWeight: 900 }}>Menukaart</div>
        <div>
          <a className="btn" href="/webshop/cart">Winkelwagen</a>
        </div>
      </div>
      <div className="page-scroll" style={{ display: "grid", gap: 12 }}>
        {loading ? <div>Bezig met laden…</div> : error ? <div style={{ color: "#991b1b" }}>{error}</div> : (
          <div style={{ display: "grid", gap: 12 }}>
            {products.map(p => (
              <div key={p.id} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontWeight: 800 }}>{p.name}</div>
                  {p.priceCents != null && <div style={{ color: "#6b7280" }}>{new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format((p.priceCents || 0) / 100)}</div>}
                </div>
                <button className="btn primary" onClick={() => addToCart(p.id)}>Toevoegen</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
