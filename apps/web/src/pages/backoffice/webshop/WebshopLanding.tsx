import { useNavigate } from "react-router-dom";

export default function WebshopLanding() {
  const navigate = useNavigate();
  return (
    <div className="container" style={{ display: "grid", gap: 12 }}>
      <h1>Backoffice • Webshop</h1>
      <p className="rg-subtitle">Beheer instellingen en menukaarten voor de gekoppelde webshop.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(220px, 1fr))", gap: 12 }}>
        <div className="settings-card" role="button" onClick={() => navigate("/backoffice/webshop/settings")}> 
          <div className="settings-card-header"><div className="settings-card-title">Instellingen</div></div>
          <div className="settings-card-body">URL, bestelopties, openingstijden, checkout velden</div>
        </div>
        <div className="settings-card" role="button" onClick={() => navigate("/backoffice/webshop/menus")}> 
          <div className="settings-card-header"><div className="settings-card-title">Menukaarten</div></div>
          <div className="settings-card-body">Configureer menu's, secties en items voor webshop</div>
        </div>
        <div className="settings-card" role="button" onClick={() => navigate("/backoffice/webshop/theme")}> 
          <div className="settings-card-header"><div className="settings-card-title">Thema/Branding</div></div>
          <div className="settings-card-body">Placeholder voor kleur en logo instellingen</div>
        </div>
      </div>
    </div>
  );
}
