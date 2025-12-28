import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

function parseEuroToCents(input: string): number {
  const cleaned = input.replace(/[^0-9,\.]/g, "").replace(/\./g, ",");
  const [euros, centsRaw] = cleaned.split(",");
  const cents = (euros ? parseInt(euros, 10) : 0) * 100 + (centsRaw ? parseInt((centsRaw + "00").slice(0, 2), 10) : 0);
  return isNaN(cents) ? 0 : cents;
}

function euro(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export default function AssortimentProductDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isNew = !id;

  const initial = useMemo(() => {
    if (isNew) {
      return { name: "", category: "", status: "ACTIEF" as const, priceCents: 0, visibility: { pos: true, webshop: false, kiosk: false } };
    }
    // Simple mock for existing item (in real app, fetch by id)
    return { name: "Product", category: "Algemeen", status: "ACTIEF" as const, priceCents: 1299, visibility: { pos: true, webshop: true, kiosk: false } };
  }, [isNew]);

  const [name, setName] = useState(initial.name);
  const [category, setCategory] = useState(initial.category);
  const [status, setStatus] = useState<"ACTIEF" | "UITVERKOCHT">(initial.status);
  const [priceCents, setPriceCents] = useState<number>(initial.priceCents);
  const [visibility, setVisibility] = useState<{ pos: boolean; webshop: boolean; kiosk: boolean }>(initial.visibility);

  function onSave() {
    // Mock save
    alert("Product opgeslagen (mock)");
    navigate("/assortiment/products");
  }

  return (
    <div className="page" style={{ display: "grid", gridTemplateRows: "auto 1fr", height: "100%" }}>
      <div className="page-header">
        <div className="page-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span>{isNew ? "Nieuw product" : "Product bewerken"}</span>
          {!isNew && id ? <span className="chip">#{id}</span> : null}
        </div>
        <div className="page-actions" style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => navigate(-1)}>Terug</button>
          <button className="btn primary" onClick={onSave}>Opslaan</button>
        </div>
      </div>

      <div className="page-content" style={{ padding: 12 }}>
        <div className="settings-grid">
          <div className="settings-card">
            <div className="settings-card-header"><div className="settings-card-title">Basis</div></div>
            <div className="settings-form" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <label className="settings-input"><span>Naam</span><input value={name} onChange={e => setName(e.target.value)} placeholder="Bijv. Koffie" /></label>
              <label className="settings-input"><span>Categorie</span><input value={category} onChange={e => setCategory(e.target.value)} placeholder="Bijv. Dranken" /></label>
              <label className="settings-input"><span>Status</span>
                <select value={status} onChange={e => setStatus(e.target.value as any)}>
                  <option value="ACTIEF">ACTIEF</option>
                  <option value="UITVERKOCHT">UITVERKOCHT</option>
                </select>
              </label>
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-card-header"><div className="settings-card-title">Prijs</div></div>
            <div className="settings-form" style={{ gridTemplateColumns: "1fr" }}>
              <label className="settings-input"><span>Prijs (incl. btw)</span>
                <input value={euro(priceCents)} onChange={e => setPriceCents(parseEuroToCents(e.target.value))} />
              </label>
              <div className="settings-note">Variant- en staffelprijzen komen later.</div>
            </div>
          </div>

          <div className="settings-card">
            <div className="settings-card-header"><div className="settings-card-title">Zichtbaarheid</div></div>
            <div style={{ display: "grid", gap: 8 }}>
              <label className="toggle-row"><input type="checkbox" checked={visibility.pos} onChange={e => setVisibility({ ...visibility, pos: e.target.checked })} /> <span>POS</span></label>
              <label className="toggle-row"><input type="checkbox" checked={visibility.webshop} onChange={e => setVisibility({ ...visibility, webshop: e.target.checked })} /> <span>Webshop</span></label>
              <label className="toggle-row"><input type="checkbox" checked={visibility.kiosk} onChange={e => setVisibility({ ...visibility, kiosk: e.target.checked })} /> <span>Kiosk</span></label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
