import { useMemo, useState } from "react";

export default function WebshopSettingsPage() {
  const [tenantSlug] = useState("mijnzaak");
  const [customDomain, setCustomDomain] = useState("");
  const [enableWebshop, setEnableWebshop] = useState(true);
  const [allowPickup, setAllowPickup] = useState(true);
  const [allowDelivery, setAllowDelivery] = useState(false);
  const [minOrderCents, setMinOrderCents] = useState(0);
  const [defaultPrepMinutes, setDefaultPrepMinutes] = useState(15);
  const [pickupChips, setPickupChips] = useState<number[]>([0,10,20,30]);
  const [openHours, setOpenHours] = useState(Array.from({ length: 7 }, (_, i) => ({ day: i, closed: i===1?true:false, open: "11:00", close: "21:30" })));
  const [requirePhone, setRequirePhone] = useState(true);
  const [requireName, setRequireName] = useState(true);
  const [allowNote, setAllowNote] = useState(true);
  const [showRedirectInfo, setShowRedirectInfo] = useState(false);

  const internalUrl = useMemo(() => `https://${tenantSlug}.tably.shop`, [tenantSlug]);

  const config = {
    tenantSlug,
    customDomain,
    enableWebshop,
    allowPickup,
    allowDelivery,
    minOrderCents,
    defaultPrepMinutes,
    pickupChips,
    openHours,
    checkoutFields: { requirePhone, requireName, allowNote },
  };

  return (
    <div className="container" style={{ display: "grid", gap: 12 }}>
      <h1>Webshop • Instellingen</h1>

      {/* Webshop URL */}
      <div className="settings-card">
        <div className="settings-card-header"><div className="settings-card-title">Webshop URL</div></div>
        <div className="settings-card-body" style={{ display: "grid", gap: 8 }}>
          <div>
            <div style={{ fontWeight: 800 }}>{internalUrl}</div>
            <div className="order-row-meta">Je kunt je eigen domein (bijv. bestellen.jouwdomein.nl) met een 301 redirect hierheen doorsturen.</div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" onClick={() => navigator.clipboard.writeText(internalUrl)}>Kopieer URL</button>
            <button className="btn" onClick={() => setShowRedirectInfo(true)}>Redirect instructies</button>
          </div>
          <div style={{ display: "grid", gap: 6 }}>
            <label>
              <div className="order-row-meta">Eigen domein (optioneel)</div>
              <input type="text" value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder="bijv. bestellen.cafetariatcentrum.nl" />
            </label>
          </div>
        </div>
      </div>

      {/* Bestel-instellingen */}
      <div className="settings-card">
        <div className="settings-card-header"><div className="settings-card-title">Bestel-instellingen</div></div>
        <div className="settings-card-body" style={{ display: "grid", gap: 8 }}>
          <div className="toggle-row">
            <label><input type="checkbox" checked={enableWebshop} onChange={(e) => setEnableWebshop(e.target.checked)} /> Webshop inschakelen</label>
          </div>
          <div className="toggle-row">
            <label><input type="checkbox" checked={allowPickup} onChange={(e) => setAllowPickup(e.target.checked)} /> Afhalen toestaan</label>
          </div>
          <div className="toggle-row">
            <label><input type="checkbox" checked={allowDelivery} onChange={(e) => setAllowDelivery(e.target.checked)} /> Bezorgen toestaan (placeholder)</label>
          </div>
          <label>
            Minimumbedrag (EUR)
            <input type="number" value={minOrderCents/100} onChange={(e) => setMinOrderCents(Math.round(Number(e.target.value || 0) * 100))} />
          </label>
          <label>
            Standaard bereidingstijd (minuten)
            <input type="number" value={defaultPrepMinutes} onChange={(e) => setDefaultPrepMinutes(Number(e.target.value || 0))} />
          </label>
          <div>
            <div className="order-row-meta">Afhaaltijd chips</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {pickupChips.map((m, idx) => (
                <button key={idx} className="chip" onClick={() => {
                  const next = pickupChips.slice();
                  next[idx] = Math.max(0, (next[idx] + 10) % 50);
                  setPickupChips(next);
                }}>{m === 0 ? "Nu" : `+${m}`}</button>
              ))}
            </div>
          </div>
          <div>
            <div className="order-row-meta">Openingstijden</div>
            <div style={{ display: "grid", gap: 8 }}>
              {openHours.map((d, idx) => (
                <div key={idx} style={{ display: "grid", gridTemplateColumns: "120px 120px 120px 1fr", gap: 8, alignItems: "center" }}>
                  <div style={{ fontWeight: 800 }}>{["Ma","Di","Wo","Do","Vr","Za","Zo"][d.day]}</div>
                  <label>Open<input type="time" value={d.open} onChange={(e) => {
                    const next = openHours.slice(); next[idx] = { ...next[idx], open: e.target.value }; setOpenHours(next);
                  }} /></label>
                  <label>Sluit<input type="time" value={d.close} onChange={(e) => {
                    const next = openHours.slice(); next[idx] = { ...next[idx], close: e.target.value }; setOpenHours(next);
                  }} /></label>
                  <label style={{ justifySelf: "end" }}><input type="checkbox" checked={d.closed} onChange={(e) => {
                    const next = openHours.slice(); next[idx] = { ...next[idx], closed: e.target.checked }; setOpenHours(next);
                  }} /> Gesloten</label>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Checkout velden */}
      <div className="settings-card">
        <div className="settings-card-header"><div className="settings-card-title">Checkout velden</div></div>
        <div className="settings-card-body" style={{ display: "grid", gap: 8 }}>
          <div className="toggle-row"><label><input type="checkbox" checked={requirePhone} onChange={(e) => setRequirePhone(e.target.checked)} /> Telefoon verplicht</label></div>
          <div className="toggle-row"><label><input type="checkbox" checked={requireName} onChange={(e) => setRequireName(e.target.checked)} /> Naam verplicht</label></div>
          <div className="toggle-row"><label><input type="checkbox" checked={allowNote} onChange={(e) => setAllowNote(e.target.checked)} /> Opmerking toestaan</label></div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button className="btn" onClick={() => console.log("webshop config", config)}>Opslaan</button>
      </div>

      {showRedirectInfo && (
        <div className="checkout-modal-overlay" onClick={() => setShowRedirectInfo(false)}>
          <div className="checkout-modal" onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 12, padding: 16, maxWidth: 640 }}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>301 redirect naar je webshop</div>
            <div className="order-row-meta" style={{ marginBottom: 12 }}>
              Stel op je eigen domein een 301 redirect in naar {internalUrl}. Voorbeeld: in Nginx/Apache of via je DNS provider.
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              <div className="settings-card" style={{ padding: 12 }}>
                <div className="settings-card-title">Nginx</div>
                <pre>location / {"{"}\n  return 301 {internalUrl};\n{"}"}</pre>
              </div>
              <div className="settings-card" style={{ padding: 12 }}>
                <div className="settings-card-title">Apache</div>
                <pre>Redirect 301 / {internalUrl}</pre>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
              <button className="btn" onClick={() => setShowRedirectInfo(false)}>Sluiten</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
