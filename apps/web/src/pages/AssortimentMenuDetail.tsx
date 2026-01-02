import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useParams } from "react-router-dom";
import { getMenu, addMenuItem, reorderMenuItems, type MenuCard, type MenuCardItem } from "../api/admin/menuCards";
import { apiListProducts, type Product } from "../api/pos/products";
import { apiListCategories, type CategoryDTO } from "../api/pos/categories";
import { apiListModifierGroups, apiGetProductModifierGroups, apiSetProductModifierGroups, type ModifierGroupDTO } from "../api/pos/modifiers";

function euro(cents: number) {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format((cents ?? 0) / 100);
}

export default function AssortimentMenuDetail() {
  const navigate = useNavigate();
  const { menuId } = useParams();
  const [menu, setMenu] = useState<MenuCard | null>(null);
  const [items, setItems] = useState<MenuCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [modifierGroups, setModifierGroups] = useState<ModifierGroupDTO[]>([]);
  const [adding, setAdding] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<number>(0);

  // Category add state
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [categoryStartSort, setCategoryStartSort] = useState<number>(0);
  const [applyCategoryModifiers, setApplyCategoryModifiers] = useState<boolean>(false);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setError(null);
        if (!menuId) throw new Error("menuId ontbreekt in route");
        const [m, p, c, mg] = await Promise.all([getMenu(menuId), apiListProducts(), apiListCategories(), apiListModifierGroups()]);
        if (!alive) return;
        setMenu(m);
        setItems((m.items || []).slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
        setProducts(Array.isArray(p) ? p : []);
        setCategories(Array.isArray(c) ? c : []);
        setModifierGroups(mg.groups || []);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "Kon menu niet laden");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [menuId]);

  async function handleAddItem() {
    if (!menuId || !selectedProductId) return;
    try {
      setAdding(true);
      const created = await addMenuItem(menuId, selectedProductId, sortOrder || 0);
      try {
        const refreshed = await getMenu(menuId);
        setMenu(refreshed);
        setItems((refreshed.items || []).slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
      } catch {}
      setSelectedProductId("");
      setSortOrder(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kon item niet toevoegen");
    } finally {
      setAdding(false);
    }
  }

  async function handleAddCategory() {
    if (!menuId || !selectedCategoryId) return;
    const catProducts = products.filter((p) => (p.category?.id || null) === selectedCategoryId);
    if (catProducts.length === 0) return;
    try {
      setAdding(true);
      let sort = categoryStartSort || 0;
      for (const p of catProducts) {
        const exists = items.some((it) => it.product?.id === p.id);
        if (exists) continue;
        const created = await addMenuItem(menuId, p.id, sort);
        sort += 1;
        if (applyCategoryModifiers && selectedGroupIds.length > 0) {
          try { await apiSetProductModifierGroups(p.id, selectedGroupIds); } catch {}
        }
      }
      try {
        const refreshed = await getMenu(menuId);
        setMenu(refreshed);
        setItems((refreshed.items || []).slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
      } catch {}
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kon categorie niet toevoegen");
    } finally {
      setAdding(false);
    }
  }

  // Drag & drop state
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  function onDragStart(idx: number) {
    setDragIndex(idx);
  }
  function onDragOver(idx: number, e: any) {
    e.preventDefault();
    if (dragIndex == null || dragIndex === idx) return;
    setItems((prev) => {
      const next = prev.slice();
      const [moved] = next.splice(dragIndex, 1);
      next.splice(idx, 0, moved);
      setDragIndex(idx);
      return next;
    });
  }
  async function onSaveOrder() {
    if (!menuId) return;
    const payload = items.map((it, i) => ({ id: it.id, sortOrder: i }));
    try {
      const refreshed = await reorderMenuItems(menuId, payload);
      setMenu(refreshed);
      setItems((refreshed.items || []).slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kon sortering niet opslaan");
    }
  }

  return (
    <div className="page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Menukaart • {menu?.name ?? "laden…"}</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => navigate("/assortiment/menus")}>Terug naar overzicht</button>
        </div>
      </div>

      {loading && <p>Menu laden…</p>}
      {!loading && error && (
        <div style={{ padding: 12, border: "1px solid #e5e7eb", borderRadius: 10 }}>
          <strong>Fout</strong>
          <div style={{ marginTop: 6, opacity: 0.8 }}>{error}</div>
        </div>
      )}

      {!loading && !error && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          {/* Left: items list with drag & drop */}
          <div style={{ padding: 12, border: "1px solid #e5e7eb", borderRadius: 10, maxHeight: "calc(100vh - 180px)", overflow: "auto" }}>
            <strong>Items (drag & drop)</strong>
            {items.length === 0 && <p style={{ marginTop: 8 }}>Nog geen items.</p>}
            {items.length > 0 && (
              <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 8 }}>
                <thead>
                  <tr>
                    <th align="left">#</th>
                    <th align="left">Product</th>
                    <th align="left">Categorie</th>
                    <th align="right">Prijs</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, idx) => (
                    <tr key={it.id}
                        draggable
                        onDragStart={() => onDragStart(idx)}
                        onDragOver={(e) => onDragOver(idx, e)}
                        style={{ cursor: "grab" }}>
                      <td>{idx}</td>
                      <td>{it.product?.name ?? "—"}</td>
                      <td>{it.product?.category?.name ?? "—"}</td>
                      <td align="right">{euro(it.product?.basePriceCents ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button className="btn" onClick={onSaveOrder}>Sortering opslaan</button>
            </div>
          </div>

          {/* Right: creation and modifiers */}
          <div style={{ padding: 12, border: "1px solid #e5e7eb", borderRadius: 10, maxHeight: "calc(100vh - 180px)", overflow: "auto" }}>
            <strong>Item toevoegen</strong>
            <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 10 }}>
              <label>
                Product:
                <select value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} style={{ marginLeft: 8 }}>
                  <option value="">— selecteer —</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Sort:
                <input type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value) || 0)} style={{ marginLeft: 8, width: 80 }} />
              </label>
              <button disabled={adding || !selectedProductId} onClick={handleAddItem}>Toevoegen</button>
            </div>
            <div style={{ marginTop: 6, opacity: 0.7, fontSize: 12 }}>MVP: alleen product + sortorder. Geen modifiers of BTW override.</div>

            <div style={{ height: 12 }} />
            <strong>Categorie toevoegen</strong>
            <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
              <label>
                Categorie:
                <select value={selectedCategoryId} onChange={(e) => setSelectedCategoryId(e.target.value)} style={{ marginLeft: 8 }}>
                  <option value="">— selecteer —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Start sort:
                <input type="number" value={categoryStartSort} onChange={(e) => setCategoryStartSort(Number(e.target.value) || 0)} style={{ marginLeft: 8, width: 100 }} />
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={applyCategoryModifiers} onChange={(e) => setApplyCategoryModifiers(e.target.checked)} /> Modifiers toepassen
              </label>
              {applyCategoryModifiers && (
                <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <span className="order-row-meta">Modifier groepen:</span>
                  <select multiple value={selectedGroupIds} onChange={(e) => {
                    const opts = Array.from(e.target.selectedOptions).map((o) => o.value);
                    setSelectedGroupIds(opts);
                  }} style={{ minWidth: 240, height: 100 }}>
                    {modifierGroups.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <button className="btn" disabled={adding || !selectedCategoryId} onClick={handleAddCategory}>Categorie toevoegen</button>
            </div>
            <div style={{ marginTop: 6, opacity: 0.7, fontSize: 12 }}>Voegt alle producten uit de categorie toe, overslaat bestaande items. Optioneel wordt een set modifier groepen op elk product toegepast.</div>

            <div style={{ height: 12 }} />
            <strong>Modifiers per product</strong>
            <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
              {items.map((it) => (
                <div key={it.id} className="order-row" style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" }}>
                  <div>
                    <div style={{ fontWeight: 800 }}>{it.product?.name ?? "—"}</div>
                    <div className="order-row-meta">{it.product?.category?.name ?? "—"}</div>
                  </div>
                  <div>
                    <select multiple value={selectedGroupIds} onChange={(e) => {
                      const opts = Array.from(e.target.selectedOptions).map((o) => o.value);
                      setSelectedGroupIds(opts);
                    }} style={{ minWidth: 240, height: 100 }}>
                      {modifierGroups.map((g) => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                    </select>
                    <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                      <button className="chip" onClick={async () => {
                        if (!it.product?.id) return;
                        try { await apiSetProductModifierGroups(it.product.id, selectedGroupIds); } catch {}
                      }}>Opslaan op product</button>
                      <button className="chip" onClick={async () => {
                        const catId = it.product?.category?.id;
                        if (!catId) return;
                        const catProducts = products.filter((p) => (p.category?.id || null) === catId);
                        for (const p of catProducts) {
                          try { await apiSetProductModifierGroups(p.id, selectedGroupIds); } catch {}
                        }
                      }}>Opslaan op categorie</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 6, opacity: 0.7, fontSize: 12 }}>Tip: gebruik "Opslaan op categorie" om dezelfde modifiers op alle producten uit die categorie toe te passen.</div>
          </div>
        </div>
      )}
    </div>
  );
}
