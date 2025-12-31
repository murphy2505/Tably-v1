import { useMemo, useState, useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ShoppingCart, Globe, TabletSmartphone, Image as ImageIcon } from "lucide-react";
import { apiGetProduct, apiCreateProduct, apiUpdateProduct, type Product } from "../../api/pos/products";
import { apiListCategories, type CategoryDTO } from "../../api/pos/categories";
import { apiListProductGroups, type ProductGroupDTO } from "../../api/pos/product-groups";
import { apiListVatRates, type VatRateDTO } from "../../api/pos/vatRates";

type Visibility = { pos?: boolean; webshop?: boolean; kiosk?: boolean };
type Variant = { id: string; name: string; priceCents: number; tileColor?: string | null; isActive: boolean; isSoldOut?: boolean };
type ProductState = {
  id: string;
  name: string;
  shortName?: string;
  category?: string;
  productGroupId?: string;
  vatRate?: string;
  tileColor?: string | null;
  kdsStation?: string;
  tags?: string[];
  useVariants?: boolean;
  singlePriceCents?: number;
  variants?: Variant[];
  stockMode?: "NONE" | "SIMPLE" | "BOM";
  stockQty?: number;
  lowStockThreshold?: number;
  posQuick: { stockAdjust?: boolean; markSoldOut?: boolean; showAllergens?: boolean; quickPriceEditManager?: boolean };
  lpContent: { description?: string; allergens?: string[]; ingredients?: string; staffNote?: string };
  identifiers: { sku?: string; barcodeEan?: string; externalId?: string };
  visibility: Visibility;
  flags: { active?: boolean; hidden?: boolean; soldOut?: boolean; popular?: boolean; isNew?: boolean };
  imageUrl?: string | null;
};

function euro(cents: number): string {
  try { return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format((cents || 0) / 100); } catch { return `€ ${(((cents || 0)/100).toFixed(2))}`; }
}

function parseEuroToCents(input: string): number {
  const norm = (input || "").replace(/[^0-9.,]/g, "").replace(/,/g, ".").trim();
  const v = Number(norm || "0");
  return Number.isFinite(v) ? Math.round(v * 100) : 0;
}

export default function AssortimentProductDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const formRef = useRef<HTMLDivElement | null>(null);

  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [state, setState] = useState<ProductState>(() => ({
    id: isNew ? "new" : (id || "new"),
    name: isNew ? "" : "Product",
    shortName: "",
    category: "",
    productGroupId: "",
    vatRate: "",
    tileColor: null,
    kdsStation: "",
    tags: [],
    useVariants: false,
    singlePriceCents: 0,
    variants: [],
    stockMode: "NONE",
    stockQty: 0,
    lowStockThreshold: 0,
    posQuick: { stockAdjust: true, markSoldOut: true, showAllergens: true, quickPriceEditManager: true },
    lpContent: { description: "", allergens: [], ingredients: "", staffNote: "" },
    identifiers: { sku: "", barcodeEan: "", externalId: "" },
    visibility: { pos: true, webshop: false, kiosk: false },
    flags: { active: true, hidden: false, soldOut: false, popular: false, isNew: false },
    imageUrl: null,
  }));

  useEffect(() => { setImgPreview(state.imageUrl || null); }, [state.imageUrl]);

  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [groups, setGroups] = useState<ProductGroupDTO[]>([]);
  const [vatRates, setVatRates] = useState<VatRateDTO[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [c, g, v] = await Promise.all([
          apiListCategories(),
          apiListProductGroups().catch(() => [] as ProductGroupDTO[]),
          apiListVatRates().catch(() => [] as VatRateDTO[]),
        ]);
        if (!alive) return;
        setCategories(c || []);
        setGroups(g || []);
        setVatRates(v || []);
        if (!isNew && id) {
          try {
            const p = await apiGetProduct(id);
            if (!alive || !p) return;
            setState((s) => ({
              ...s,
              name: p.name,
              category: p.category?.id || "",
              productGroupId: p.productGroup?.id || "",
              vatRate: p.vatRate?.id || "",
              tileColor: p.tileColor || null,
              singlePriceCents: p.basePriceCents || 0,
              flags: { ...s.flags, active: p.isActive },
            }));
          } catch {}
        }
      } catch (err) {
        console.warn("AssortimentProductDetailPage init failed", err);
      }
    })();
    return () => { alive = false; };
  }, [id, isNew]);

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImgPreview(String(reader.result || ""));
    reader.readAsDataURL(file);
  }

  const statusChip = state.flags.soldOut ? { label: "Uitverkocht", bg: "#fee2e2", border: "#fecaca", color: "#991b1b" } : { label: "Actief", bg: "#ecfdf5", border: "#a7f3d0", color: "#065f46" };

  async function onSave() {
    try {
      const creating = isNew;
      const name = (state.name || "").trim();
      const basePriceCents = Number(state.singlePriceCents || 0);
      const categoryId = (state.category || "");
      const productGroupId = state.productGroupId || "";
      const vatRateId = (state.vatRate || "") || null;

      // Ensure required fields on create
      if (creating) {
        if (!categoryId || !productGroupId) {
          alert("Kies een categorie en een productgroep");
          return;
        }
      }
      if (!name) {
        alert("Naam is verplicht");
        return;
      }

      const payload: any = {
        name,
        basePriceCents,
        isActive: !!state.flags.active,
        categoryId: creating ? categoryId : (categoryId || null),
        productGroupId: creating ? productGroupId : (productGroupId || null),
        vatRateId,
        tileColor: state.tileColor || null,
      };
      if (creating) {
        await apiCreateProduct(payload);
      } else if (id) {
        await apiUpdateProduct(id, payload);
      }
      navigate("/assortiment/products");
    } catch (e: any) {
      const serverMsg = e?.response?.data?.error?.message || e?.message;
      const details = e?.response?.data?.error?.details;
      if (serverMsg === "VALIDATION_ERROR" && Array.isArray(details)) {
        const fields = details.map((d: any) => String(d?.path?.[0] || "")).filter(Boolean);
        alert(`Validatie mislukt: ${fields.join(", ")}`);
      } else {
        alert(serverMsg || "Opslaan mislukt");
      }
    }
  }

  function removeVariant(idx: number) {
    setState(s => ({ ...s, variants: (s.variants || []).filter((_, i) => i !== idx) }));
  }
  function goToForm() { formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }

  return (
    <div className="page" style={{ display: "grid", gridTemplateRows: "auto 1fr", height: "100%", background: "#f9fafb" }}>
      {/* Sticky top bar */}
      <div style={{ position: "sticky", top: 0, zIndex: 10, background: "#ffffff", borderBottom: "1px solid #e5e7eb", padding: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="btn" onClick={() => navigate("/assortiment/products")}>Terug</button>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 800 }}>
            <span>{isNew ? "Nieuw product" : state.name || "Product bewerken"}</span>
            <span style={{ fontSize: 12, padding: "2px 6px", borderRadius: 999, border: `1px solid ${statusChip.border}`, background: statusChip.bg, color: statusChip.color }}>{statusChip.label}</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => navigate("/assortiment/products")}>Annuleren</button>
          <button className="btn primary" onClick={onSave}>Opslaan</button>
        </div>
      </div>

      {/* Main content: responsive two-column, scrollable */}
      <div style={{ minHeight: 0, overflowY: "auto" }}>
        {/* New product onboarding: dashboard style quick-start */}
        {isNew && (
          <div style={{ padding: 16, paddingTop: 12, display: "grid", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#111827" }}>Snel starten</div>
                <div style={{ fontSize: 13, color: "#6b7280" }}>Kies een startpunt of ga direct naar het formulier.</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" onClick={goToForm}>Naar formulier</button>
              </div>
            </div>

            <div className="settings-card" style={{ padding: 12 }}>
              <div className="settings-card-header"><div className="settings-card-title">Templates</div></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
                <button className="btn" style={{ justifyContent: "flex-start" }}
                  onClick={() => { setState(s => ({ ...s, useVariants: false, name: s.name || "Nieuw product", flags: { ...s.flags, hidden: false } })); goToForm(); }}>
                  Standaard product
                </button>
                <button className="btn" style={{ justifyContent: "flex-start" }}
                  onClick={() => { setState(s => ({ ...s, useVariants: true, variants: (s.variants && s.variants.length ? s.variants : [{ id: "v1", name: "Variant", priceCents: 0, tileColor: null, isActive: true }]) })); goToForm(); }}>
                  Product met varianten
                </button>
                <button className="btn" style={{ justifyContent: "flex-start" }}
                  onClick={() => { setState(s => ({ ...s, flags: { ...s.flags, popular: true } })); goToForm(); }}>
                  Markeer als populair
                </button>
                <button className="btn" style={{ justifyContent: "flex-start" }}
                  onClick={() => { setState(s => ({ ...s, flags: { ...s.flags, hidden: true, active: false } })); goToForm(); }}>
                  Concept (verborgen)
                </button>
              </div>
            </div>

            <div className="settings-card" style={{ padding: 12 }}>
              <div className="settings-card-header"><div className="settings-card-title">Snelle categorieën</div></div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {(categories || []).slice(0, 12).map((c) => (
                  <button key={c.id} className="chip" onClick={() => setState(s => ({ ...s, category: c.id }))}>{c.name}</button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={formRef} />
        <div className="assortiment-detail-grid">
        {/* Left column */}
        <div className="settings-card" style={{ alignSelf: "start" }}>
          <div className="settings-card-header"><div className="settings-card-title">Afbeelding</div></div>
          <div style={{ display: "grid", gap: 8 }}>
            <div style={{ width: "100%", aspectRatio: "4/3", background: "#f3f4f6", border: "1px solid #e5e7eb", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {imgPreview ? <img src={imgPreview} alt="preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <ImageIcon size={32} color="#9ca3af" />}
            </div>
            <input type="file" accept="image/*" onChange={onFileChange} />
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn" onClick={() => setImgPreview(null)}>Verwijder</button>
              <button className="btn" onClick={() => document.querySelector<HTMLInputElement>('input[type="file"]')?.click()}>Vervang</button>
            </div>
          </div>

          <div className="settings-card-header" style={{ marginTop: 12 }}><div className="settings-card-title">Snelle toggles</div></div>
          <div style={{ display: "grid", gap: 8 }}>
            <label className="toggle-row"><input type="checkbox" checked={!!state.flags.active} onChange={(e) => setState(s => ({ ...s, flags: { ...s.flags, active: e.target.checked } }))} /> <span>Actief</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.flags.hidden} onChange={(e) => setState(s => ({ ...s, flags: { ...s.flags, hidden: e.target.checked } }))} /> <span>Verborgen</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.flags.soldOut} onChange={(e) => setState(s => ({ ...s, flags: { ...s.flags, soldOut: e.target.checked } }))} /> <span>Uitverkocht</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.visibility.pos} onChange={(e) => setState(s => ({ ...s, visibility: { ...s.visibility, pos: e.target.checked } }))} /> <span><ShoppingCart size={14} /> POS</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.visibility.webshop} onChange={(e) => setState(s => ({ ...s, visibility: { ...s.visibility, webshop: e.target.checked } }))} /> <span><Globe size={14} /> Webshop</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.visibility.kiosk} onChange={(e) => setState(s => ({ ...s, visibility: { ...s.visibility, kiosk: e.target.checked } }))} /> <span><TabletSmartphone size={14} /> Kiosk</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.flags.popular} onChange={(e) => setState(s => ({ ...s, flags: { ...s.flags, popular: e.target.checked } }))} /> <span>Populair</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.flags.isNew} onChange={(e) => setState(s => ({ ...s, flags: { ...s.flags, isNew: e.target.checked } }))} /> <span>Nieuw</span></label>
          </div>
        </div>

        {/* Right column sections */}
        <div style={{ display: "grid", gap: 16 }}>
          {/* Basis */}
          <div className="settings-card">
            <div className="settings-card-header"><div className="settings-card-title">Basis</div></div>
            <div className="settings-form" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label className="settings-input"><span>Productnaam</span><input value={state.name} onChange={e => setState(s => ({ ...s, name: e.target.value }))} /></label>
              <label className="settings-input"><span>Korte naam (tile)</span><input value={state.shortName || ""} onChange={e => setState(s => ({ ...s, shortName: e.target.value }))} /></label>
              <label className="settings-input"><span>Categorie</span>
                <select value={state.category || ""} onChange={e => setState(s => ({ ...s, category: e.target.value }))}>
                  <option value="">— kies —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="settings-input"><span>Productgroep</span>
                <select value={state.productGroupId || ""} onChange={e => setState(s => ({ ...s, productGroupId: e.target.value }))}>
                  <option value="">— kies —</option>
                  {groups.filter((g) => g.isActive !== false).map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </label>
              <div className="settings-input" style={{ gridColumn: "1 / -1" }}>
                <span>POS tegelkleur (product)</span>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 28px)", gap: 8 }}>
                  {[
                    "#FDE68A",
                    "#A7F3D0",
                    "#BFDBFE",
                    "#FBCFE8",
                    "#FCD5CE",
                    "#E9D5FF",
                    "#FFE4E6",
                    "#D1FAE5",
                  ].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setState(s => ({ ...s, tileColor: (s.tileColor === hex) ? null : hex }))}
                      aria-label={`Kies kleur ${hex}`}
                      style={{
                        height: 28,
                        borderRadius: 6,
                        border: state.tileColor === hex ? "2px solid #111827" : "1px solid #e5e7eb",
                        background: hex,
                      }}
                    />
                  ))}
                  <button type="button" className="btn" onClick={() => setState(s => ({ ...s, tileColor: null }))} style={{ marginLeft: 8 }}>Geen kleur</button>
                </div>
              </div>
              <label className="settings-input"><span>BTW-tarief</span>
                <select value={state.vatRate || ""} onChange={e => setState(s => ({ ...s, vatRate: e.target.value }))}>
                  <option value="">— standaard —</option>
                  {vatRates.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </label>
              <label className="settings-input"><span>KDS / Bereidingsplaats</span><input value={state.kdsStation || ""} onChange={e => setState(s => ({ ...s, kdsStation: e.target.value }))} /></label>
              <label className="settings-input"><span>Tags</span><input value={(state.tags || []).join(", ")} onChange={e => setState(s => ({ ...s, tags: e.target.value.split(",").map(t => t.trim()).filter(Boolean) }))} /></label>
              <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#6b7280" }}>Vul de basisgegevens van het product in.</div>
            </div>
          </div>

          {/* Prijs & Varianten */}
          <div className="settings-card" style={{ background: "#ffffff" }}>
            <div className="settings-card-header"><div className="settings-card-title">Prijs & Varianten</div></div>
            <div className="settings-form" style={{ gridTemplateColumns: "1fr", gap: 12 }}>
              <label className="toggle-row"><input type="checkbox" checked={!!state.useVariants} onChange={e => setState(s => ({ ...s, useVariants: e.target.checked }))} /> <span>Gebruik varianten</span></label>
              {!state.useVariants ? (
                <label className="settings-input"><span>Prijs (incl. btw)</span><input value={euro(state.singlePriceCents || 0)} onChange={e => setState(s => ({ ...s, singlePriceCents: parseEuroToCents((e.target as HTMLInputElement).value) }))} /></label>
              ) : (
                <div style={{ display: "grid", gap: 12 }}>
                  {(state.variants || []).map((v, idx) => (
                    <div key={v.id} className="settings-card" style={{ padding: 12, background: "#fafafa" }}>
                      <div className="settings-form" style={{ gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
                        <label className="settings-input"><span>Variant naam</span><input value={v.name} onChange={e => setState(s => ({ ...s, variants: (s.variants || []).map((x, i) => i === idx ? { ...x, name: e.target.value } : x) }))} /></label>
                        <label className="settings-input"><span>Prijs</span><input value={euro(v.priceCents)} onChange={e => setState(s => ({ ...s, variants: (s.variants || []).map((x, i) => i === idx ? { ...x, priceCents: parseEuroToCents((e.target as HTMLInputElement).value) } : x) }))} /></label>
                        <label className="settings-input"><span>Tile kleur</span><input value={v.tileColor || ""} onChange={e => setState(s => ({ ...s, variants: (s.variants || []).map((x, i) => i === idx ? { ...x, tileColor: e.target.value } : x) }))} /></label>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <label className="toggle-row"><input type="checkbox" checked={v.isActive} onChange={e => setState(s => ({ ...s, variants: (s.variants || []).map((x, i) => i === idx ? { ...x, isActive: e.target.checked } : x) }))} /> <span>Actief</span></label>
                          <label className="toggle-row"><input type="checkbox" checked={!!v.isSoldOut} onChange={e => setState(s => ({ ...s, variants: (s.variants || []).map((x, i) => i === idx ? { ...x, isSoldOut: e.target.checked } : x) }))} /> <span>Uitverkocht</span></label>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <button className="btn danger" onClick={() => removeVariant(idx)}>Verwijder variant</button>
                      </div>
                    </div>
                  ))}
                  <button className="btn" onClick={() => setState(s => ({ ...s, variants: [...(s.variants || []), { id: `v${(s.variants||[]).length+1}`, name: "Nieuwe variant", priceCents: 0, tileColor: null, isActive: true }] }))}>+ Variant</button>
                </div>
              )}
            </div>
          </div>

          {/* Voorraad & POS Quick Actions */}
          <div className="settings-card">
            <div className="settings-card-header"><div className="settings-card-title">Voorraad & POS acties</div></div>
            <div className="settings-form" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label className="settings-input"><span>Voorraadmodus</span>
                <select value={state.stockMode || "NONE"} onChange={e => setState(s => ({ ...s, stockMode: e.target.value as any }))}>
                  <option value="NONE">Geen (oneindig)</option>
                  <option value="SIMPLE">Eenvoudig (aantal)</option>
                  <option value="BOM">Component/BOM (placeholder)</option>
                </select>
              </label>
              {state.stockMode === "SIMPLE" && (
                <label className="settings-input"><span>Voorraad (aantal)</span><input type="number" value={state.stockQty || 0} onChange={e => setState(s => ({ ...s, stockQty: Number(e.target.value || 0) }))} /></label>
              )}
              <label className="settings-input"><span>Low-stock melding</span><input type="number" value={state.lowStockThreshold || 0} onChange={e => setState(s => ({ ...s, lowStockThreshold: Number(e.target.value || 0) }))} /></label>
              <label className="toggle-row"><input type="checkbox" checked={!!state.posQuick.stockAdjust} onChange={e => setState(s => ({ ...s, posQuick: { ...s.posQuick, stockAdjust: e.target.checked } }))} /> <span>POS: voorraad +/-</span></label>
              <label className="toggle-row"><input type="checkbox" checked={!!state.posQuick.markSoldOut} onChange={e => setState(s => ({ ...s, posQuick: { ...s.posQuick, markSoldOut: e.target.checked } }))} /> <span>POS: markeer uitverkocht</span></label>
              <label className="toggle-row"><input type="checkbox" checked={!!state.posQuick.showAllergens} onChange={e => setState(s => ({ ...s, posQuick: { ...s.posQuick, showAllergens: e.target.checked } }))} /> <span>POS: toon allergenen</span></label>
              <label className="toggle-row"><input type="checkbox" checked={!!state.posQuick.quickPriceEditManager} onChange={e => setState(s => ({ ...s, posQuick: { ...s.posQuick, quickPriceEditManager: e.target.checked } }))} /> <span>POS: snelle prijsedit (alleen manager)</span></label>
            </div>
          </div>

          {/* POS Long-Press Content */}
          <div className="settings-card">
            <div className="settings-card-header"><div className="settings-card-title">POS Long-press content</div></div>
            <div className="settings-form" style={{ gridTemplateColumns: "1fr", gap: 12 }}>
              <label className="settings-input"><span>Korte omschrijving</span><textarea rows={3} value={state.lpContent.description || ""} onChange={e => setState(s => ({ ...s, lpContent: { ...s.lpContent, description: e.target.value } }))} /></label>
              <label className="settings-input"><span>Allergenen (chips, komma-gescheiden)</span><input value={(state.lpContent.allergens || []).join(", ")} onChange={e => setState(s => ({ ...s, lpContent: { ...s.lpContent, allergens: e.target.value.split(",").map(t => t.trim()).filter(Boolean) } }))} /></label>
              <label className="settings-input"><span>Ingrediënten</span><textarea rows={3} value={state.lpContent.ingredients || ""} onChange={e => setState(s => ({ ...s, lpContent: { ...s.lpContent, ingredients: e.target.value } }))} /></label>
              <label className="settings-input"><span>Interne notitie (alleen personeel)</span><textarea rows={2} value={state.lpContent.staffNote || ""} onChange={e => setState(s => ({ ...s, lpContent: { ...s.lpContent, staffNote: e.target.value } }))} /></label>
            </div>
          </div>

          {/* Identifiers & Integration */}
          <div className="settings-card">
            <div className="settings-card-header"><div className="settings-card-title">Identificatie & Integratie</div></div>
            <div className="settings-form" style={{ gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
              <label className="settings-input"><span>SKU</span><input value={state.identifiers.sku || ""} onChange={e => setState(s => ({ ...s, identifiers: { ...s.identifiers, sku: e.target.value } }))} /></label>
              <label className="settings-input"><span>Barcode / EAN</span><input value={state.identifiers.barcodeEan || ""} onChange={e => setState(s => ({ ...s, identifiers: { ...s.identifiers, barcodeEan: e.target.value } }))} /></label>
              <label className="settings-input"><span>External product ID</span><input value={state.identifiers.externalId || ""} onChange={e => setState(s => ({ ...s, identifiers: { ...s.identifiers, externalId: e.target.value } }))} /></label>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" onClick={() => navigate("/assortiment/products")}>Annuleren</button>
            <button className="btn primary" onClick={onSave}>Opslaan</button>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
