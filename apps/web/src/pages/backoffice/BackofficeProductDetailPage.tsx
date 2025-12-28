import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { ShoppingCart, Globe, TabletSmartphone, Image as ImageIcon } from "lucide-react";

type Visibility = { pos?: boolean; webshop?: boolean; kiosk?: boolean };

type Variant = { id: string; name: string; priceCents: number; tileColor?: string | null; isActive: boolean };

type MockProduct = {
  id: string;
  name: string;
  shortName?: string;
  category?: string;
  vatRate?: string;
  kdsStation?: string;
  tags?: string[];
  variants?: Variant[];
  singlePriceCents?: number;
  useVariants?: boolean;
  stockMode?: "NONE" | "SIMPLE" | "BOM";
  lowStockThreshold?: number;
  posQuick: { stockAdjust?: boolean; markSoldOut?: boolean; showAllergens?: boolean; quickPriceEditManager?: boolean };
  lpContent: { description?: string; allergens?: string[]; ingredients?: string; staffNote?: string };
  identifiers: { sku?: string; barcodeEan?: string; externalId?: string };
  visibility: Visibility;
  flags: { active?: boolean; hidden?: boolean; soldOut?: boolean; popular?: boolean; isNew?: boolean };
  imageUrl?: string | null;
};

const MOCK: Record<string, MockProduct> = {
  p_2001: {
    id: "p_2001",
    name: "Margherita Pizza",
    shortName: "Margherita",
    category: "Pizza",
    vatRate: "Hoog (21%)",
    tags: ["vegetarisch"],
    useVariants: true,
    variants: [
      { id: "v1", name: "Normaal", priceCents: 950, tileColor: "#fef3c7", isActive: true },
      { id: "v2", name: "XL", priceCents: 1190, tileColor: "#fde68a", isActive: true },
    ],
    stockMode: "SIMPLE",
    lowStockThreshold: 5,
    posQuick: { stockAdjust: true, markSoldOut: true, showAllergens: true, quickPriceEditManager: true },
    lpContent: { description: "Klassieke pizza met tomaat en mozzarella.", allergens: ["gluten", "lactose"], ingredients: "Deeg, tomaat, mozzarella, basilicum", staffNote: "Let op: oven kalibratie nodig." },
    identifiers: { sku: "SKU-PI-001", barcodeEan: "8712345678901" },
    visibility: { pos: true, webshop: true },
    flags: { active: true, hidden: false, soldOut: false, popular: true, isNew: false },
    imageUrl: "https://dummyimage.com/200x160/eee/aaa.png&text=Pizza",
  },
};

function euro(cents: number): string {
  try { return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100); } catch { return `€ ${(cents/100).toFixed(2)}`; }
}

function parseEuroToCents(input: string): number {
  const norm = (input || "").replace(/[^0-9.,]/g, "").replace(/,/g, ".").trim();
  const v = Number(norm || "0");
  return Number.isFinite(v) ? Math.round(v * 100) : 0;
}

export default function BackofficeProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = id === "new";

  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [state, setState] = useState<MockProduct>(() => ({
    id: isNew ? "new" : (id || "new"),
    name: isNew ? "" : (MOCK[id || ""]?.name || ""),
    shortName: isNew ? "" : (MOCK[id || ""]?.shortName || ""),
    category: isNew ? "" : (MOCK[id || ""]?.category || ""),
    vatRate: isNew ? "" : (MOCK[id || ""]?.vatRate || ""),
    kdsStation: "",
    tags: isNew ? [] : (MOCK[id || ""]?.tags || []),
    useVariants: isNew ? false : Boolean(MOCK[id || ""]?.useVariants),
    singlePriceCents: isNew ? 0 : (MOCK[id || ""]?.singlePriceCents || 0),
    variants: isNew ? [] : (MOCK[id || ""]?.variants || []),
    stockMode: isNew ? "NONE" : (MOCK[id || ""]?.stockMode || "NONE"),
    lowStockThreshold: isNew ? 0 : (MOCK[id || ""]?.lowStockThreshold || 0),
    posQuick: isNew ? { stockAdjust: true, markSoldOut: true, showAllergens: true, quickPriceEditManager: true } : (MOCK[id || ""]?.posQuick || { stockAdjust: true, markSoldOut: true, showAllergens: true, quickPriceEditManager: true }),
    lpContent: isNew ? { description: "", allergens: [], ingredients: "", staffNote: "" } : (MOCK[id || ""]?.lpContent || { description: "", allergens: [], ingredients: "", staffNote: "" }),
    identifiers: isNew ? { sku: "", barcodeEan: "", externalId: "" } : (MOCK[id || ""]?.identifiers || { sku: "", barcodeEan: "", externalId: "" }),
    visibility: isNew ? { pos: true } : (MOCK[id || ""]?.visibility || { pos: true }),
    flags: isNew ? { active: true, hidden: false, soldOut: false, popular: false, isNew: false } : (MOCK[id || ""]?.flags || { active: true, hidden: false, soldOut: false, popular: false, isNew: false }),
    imageUrl: isNew ? null : (MOCK[id || ""]?.imageUrl || null),
  }));

  useEffect(() => { setImgPreview(state.imageUrl || null); }, [state.imageUrl]);

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImgPreview(String(reader.result || ""));
    reader.readAsDataURL(file);
  }

  function badge(color: string, text: string) {
    return <span style={{ fontSize: 12, padding: "2px 6px", borderRadius: 999, border: `1px solid ${color}`, background: "#fff" }}>{text}</span>;
  }

  function saveMock() { alert("Opgeslagen (mock)"); }

  return (
    <div className="page" style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: 12, padding: 12, background: "#f9fafb" }}>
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

        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button className="btn" onClick={() => navigate(-1)}>Terug</button>
          <button className="btn primary" onClick={saveMock}>Opslaan</button>
        </div>
      </div>

      {/* Right column */}
      <div style={{ display: "grid", gap: 12 }}>
        {/* Basis */}
        <div className="settings-card">
          <div className="settings-card-header"><div className="settings-card-title">Basis</div></div>
          <div className="settings-form" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label className="settings-input"><span>Naam</span><input value={state.name} onChange={e => setState(s => ({ ...s, name: e.target.value }))} /></label>
            <label className="settings-input"><span>Korte naam (tile)</span><input value={state.shortName || ""} onChange={e => setState(s => ({ ...s, shortName: e.target.value }))} /></label>
            <label className="settings-input"><span>Categorie</span><input value={state.category || ""} onChange={e => setState(s => ({ ...s, category: e.target.value }))} /></label>
            <label className="settings-input"><span>BTW-tarief</span><input value={state.vatRate || ""} onChange={e => setState(s => ({ ...s, vatRate: e.target.value }))} /></label>
            <label className="settings-input"><span>KDS station</span><input value={state.kdsStation || ""} onChange={e => setState(s => ({ ...s, kdsStation: e.target.value }))} /></label>
            <label className="settings-input"><span>Tags</span><input value={(state.tags || []).join(", ")} onChange={e => setState(s => ({ ...s, tags: e.target.value.split(",").map(t => t.trim()).filter(Boolean) }))} /></label>
          </div>
        </div>

        {/* Price & Variants */}
        <div className="settings-card">
          <div className="settings-card-header"><div className="settings-card-title">Prijs & Varianten</div></div>
          <div className="settings-form" style={{ gridTemplateColumns: "1fr" }}>
            <label className="toggle-row"><input type="checkbox" checked={!!state.useVariants} onChange={e => setState(s => ({ ...s, useVariants: e.target.checked }))} /> <span>Gebruik varianten</span></label>
            {!state.useVariants ? (
              <label className="settings-input"><span>Prijs (incl. btw)</span><input value={euro(state.singlePriceCents || 0)} onChange={e => setState(s => ({ ...s, singlePriceCents: parseEuroToCents((e.target as HTMLInputElement).value) }))} /></label>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {(state.variants || []).map((v, idx) => (
                  <div key={v.id} className="settings-card" style={{ padding: 8 }}>
                    <div className="settings-form" style={{ gridTemplateColumns: "1fr 1fr 1fr 1fr" }}>
                      <label className="settings-input"><span>Naam</span><input value={v.name} onChange={e => setState(s => ({ ...s, variants: (s.variants || []).map((x, i) => i === idx ? { ...x, name: e.target.value } : x) }))} /></label>
                      <label className="settings-input"><span>Prijs</span><input value={euro(v.priceCents)} onChange={e => setState(s => ({ ...s, variants: (s.variants || []).map((x, i) => i === idx ? { ...x, priceCents: parseEuroToCents((e.target as HTMLInputElement).value) } : x) }))} /></label>
                      <label className="settings-input"><span>Tile kleur</span><input value={v.tileColor || ""} onChange={e => setState(s => ({ ...s, variants: (s.variants || []).map((x, i) => i === idx ? { ...x, tileColor: e.target.value } : x) }))} /></label>
                      <label className="toggle-row"><input type="checkbox" checked={v.isActive} onChange={e => setState(s => ({ ...s, variants: (s.variants || []).map((x, i) => i === idx ? { ...x, isActive: e.target.checked } : x) }))} /> <span>Actief</span></label>
                    </div>
                  </div>
                ))}
                <button className="btn" onClick={() => setState(s => ({ ...s, variants: [...(s.variants || []), { id: `v${(s.variants||[]).length+1}`, name: "Nieuwe variant", priceCents: 0, tileColor: null, isActive: true }] }))}>+ Variant</button>
              </div>
            )}
          </div>
        </div>

        {/* Stock & POS quick actions */}
        <div className="settings-card">
          <div className="settings-card-header"><div className="settings-card-title">Voorraad & POS acties</div></div>
          <div className="settings-form" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <label className="settings-input"><span>Voorraadmodus</span><select value={state.stockMode || "NONE"} onChange={e => setState(s => ({ ...s, stockMode: e.target.value as any }))}><option value="NONE">Geen</option><option value="SIMPLE">Eenvoudig</option><option value="BOM">BOM (placeholder)</option></select></label>
            <label className="settings-input"><span>Low-stock melding</span><input type="number" value={state.lowStockThreshold || 0} onChange={e => setState(s => ({ ...s, lowStockThreshold: Number(e.target.value || 0) }))} /></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.posQuick.stockAdjust} onChange={e => setState(s => ({ ...s, posQuick: { ...s.posQuick, stockAdjust: e.target.checked } }))} /> <span>POS: voorraad +/-</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.posQuick.markSoldOut} onChange={e => setState(s => ({ ...s, posQuick: { ...s.posQuick, markSoldOut: e.target.checked } }))} /> <span>POS: markeer uitverkocht</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.posQuick.showAllergens} onChange={e => setState(s => ({ ...s, posQuick: { ...s.posQuick, showAllergens: e.target.checked } }))} /> <span>POS: toon allergenen</span></label>
            <label className="toggle-row"><input type="checkbox" checked={!!state.posQuick.quickPriceEditManager} onChange={e => setState(s => ({ ...s, posQuick: { ...s.posQuick, quickPriceEditManager: e.target.checked } }))} /> <span>POS: snelle prijsedit (alleen manager)</span></label>
          </div>
        </div>

        {/* Long-press content */}
        <div className="settings-card">
          <div className="settings-card-header"><div className="settings-card-title">Long-press content</div></div>
          <div className="settings-form" style={{ gridTemplateColumns: "1fr" }}>
            <label className="settings-input"><span>Omschrijving</span><textarea rows={3} value={state.lpContent.description || ""} onChange={e => setState(s => ({ ...s, lpContent: { ...s.lpContent, description: e.target.value } }))} /></label>
            <label className="settings-input"><span>Allergenen (chips, komma-gescheiden)</span><input value={(state.lpContent.allergens || []).join(", ")} onChange={e => setState(s => ({ ...s, lpContent: { ...s.lpContent, allergens: e.target.value.split(",").map(t => t.trim()).filter(Boolean) } }))} /></label>
            <label className="settings-input"><span>Ingrediënten</span><textarea rows={3} value={state.lpContent.ingredients || ""} onChange={e => setState(s => ({ ...s, lpContent: { ...s.lpContent, ingredients: e.target.value } }))} /></label>
            <label className="settings-input"><span>Notitie (alleen personeel)</span><textarea rows={2} value={state.lpContent.staffNote || ""} onChange={e => setState(s => ({ ...s, lpContent: { ...s.lpContent, staffNote: e.target.value } }))} /></label>
          </div>
        </div>

        {/* Identifiers */}
        <div className="settings-card">
          <div className="settings-card-header"><div className="settings-card-title">Identificatie</div></div>
          <div className="settings-form" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
            <label className="settings-input"><span>SKU</span><input value={state.identifiers.sku || ""} onChange={e => setState(s => ({ ...s, identifiers: { ...s.identifiers, sku: e.target.value } }))} /></label>
            <label className="settings-input"><span>Barcode (EAN)</span><input value={state.identifiers.barcodeEan || ""} onChange={e => setState(s => ({ ...s, identifiers: { ...s.identifiers, barcodeEan: e.target.value } }))} /></label>
            <label className="settings-input"><span>External ID</span><input value={state.identifiers.externalId || ""} onChange={e => setState(s => ({ ...s, identifiers: { ...s.identifiers, externalId: e.target.value } }))} /></label>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => navigate(-1)}>Terug</button>
          <button className="btn primary" onClick={saveMock}>Opslaan</button>
        </div>
      </div>
    </div>
  );
}
