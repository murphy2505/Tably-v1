import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { apiLoginCustomerByEmail, type CustomerDTO } from "../../api/loyalty";

export default function WebshopHome() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [customer, setCustomer] = useState<CustomerDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("webshopCustomer");
      if (saved) setCustomer(JSON.parse(saved));
    } catch {}
  }, []);

  async function loginLoyalty() {
    try {
      setLoading(true);
      setError(null);
      const c = await apiLoginCustomerByEmail(email);
      setCustomer(c);
      try { window.localStorage.setItem("webshopCustomer", JSON.stringify(c)); } catch {}
    } catch (e) {
      setError("Inloggen mislukt");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page" style={{ padding: 16 }}>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 900 }}>Welkom bij Cafetaria Centrum</div>
          <div style={{ color: "#6b7280" }}>Kies wat je wilt doen</div>
        </div>
        <button className="btn" onClick={() => navigate("/webshop/cart")}>Winkelwagen</button>
      </div>
      <div className="page-scroll" style={{ display: "grid", gap: 16 }}>
        <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontWeight: 800 }}>Menukaart bekijken</div>
            <div style={{ color: "#6b7280" }}>Bekijk ons assortiment en voeg toe aan je bestelling</div>
          </div>
          <button className="btn primary" onClick={() => navigate("/webshop/menu")}>Open menukaart</button>
        </div>

        <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontWeight: 800 }}>Bestelling starten</div>
            <div style={{ color: "#6b7280" }}>Begin met bestellen en kies later afhaaltijd</div>
          </div>
          <button className="btn" onClick={() => navigate("/webshop/menu")}>Start bestelling</button>
        </div>

        <div className="card" style={{ display: "grid", gap: 8 }}>
          <div style={{ fontWeight: 800 }}>Loyalty (vaste klant)</div>
          {customer ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div>{customer.name || customer.phoneE164 || `Klant #${customer.id.slice(-6)}`}</div>
                {customer.loyalty && <div style={{ color: "#6b7280" }}>Punten: {customer.loyalty.points}</div>}
              </div>
              <button className="btn" onClick={() => navigate("/webshop/menu")}>Bestel als {customer.name || "klant"}</button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8 }}>
              <input className="orders-search" placeholder="E-mailadres" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button className="btn" onClick={loginLoyalty} disabled={loading || !email.trim()}>{loading ? "Bezig…" : "Inloggen met e-mail"}</button>
            </div>
          )}
          {error && <div style={{ color: "#991b1b" }}>{error}</div>}
        </div>
      </div>
    </div>
  );
}
