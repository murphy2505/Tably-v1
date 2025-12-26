import { useState } from "react";
import type { CustomerDTO } from "../../api/loyalty";

type Props = {
  customer: CustomerDTO | null;
  open: boolean;
  onClose: () => void;
};

export default function CustomerCardOverlay({ customer, open, onClose }: Props) {
  const [tab, setTab] = useState<"overzicht" | "spaarkaart" | "wallets" | "kadokaarten" | "historie">("overzicht");
  if (!open) return null;

  return (
    <div className="checkout-modal-overlay" onClick={() => onClose()}>
      <div className="checkout-modal" onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 12, padding: 0, width: 920, maxWidth: "90vw" }}>
        {/* Sticky header */}
        <div style={{ position: "sticky", top: 0, zIndex: 2, background: "#f9fafb", borderBottom: "1px solid #e5e7eb", padding: 12, display: "flex", justifyContent: "space-between", alignItems: "center", borderTopLeftRadius: 12, borderTopRightRadius: 12 }}>
          <div style={{ fontWeight: 900 }}>{customer?.name || customer?.phoneE164 || customer?.email || (customer ? `Klant #${customer.id.slice(-6)}` : "Klant")}</div>
          <button className="btn" onClick={onClose}>Terug</button>
        </div>

        {/* Tabs */}
        <div style={{ padding: 12, display: "flex", gap: 8 }}>
          <button className={`btn ${tab === "overzicht" ? "primary" : ""}`} onClick={() => setTab("overzicht")}>Overzicht</button>
          <button className={`btn ${tab === "spaarkaart" ? "primary" : ""}`} onClick={() => setTab("spaarkaart")}>Spaarkaart</button>
          <button className={`btn ${tab === "wallets" ? "primary" : ""}`} onClick={() => setTab("wallets")}>Wallets</button>
          <button className={`btn ${tab === "kadokaarten" ? "primary" : ""}`} onClick={() => setTab("kadokaarten")}>Kadokaarten</button>
          <button className={`btn ${tab === "historie" ? "primary" : ""}`} onClick={() => setTab("historie")}>Historie</button>
        </div>

        {/* Content */}
        <div style={{ padding: 12 }}>
          {tab === "overzicht" && (
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
                  <div style={{ color: "#6b7280", fontSize: 12 }}>Punten</div>
                  <div style={{ fontWeight: 900, fontSize: 18 }}>{customer?.loyalty?.points ?? 0}</div>
                </div>
                <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
                  <div style={{ color: "#6b7280", fontSize: 12 }}>Saldo (wallet)</div>
                  <div style={{ fontWeight: 900, fontSize: 18 }}>€ 0,00</div>
                </div>
                <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
                  <div style={{ color: "#6b7280", fontSize: 12 }}>Laatste bezoek</div>
                  <div style={{ fontWeight: 900, fontSize: 18 }}>—</div>
                </div>
              </div>
            </div>
          )}

          {tab === "spaarkaart" && (
            <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
              <div style={{ color: "#6b7280", marginBottom: 8 }}>Punten timeline (mock)</div>
              <div style={{ fontSize: 12, color: "#374151" }}>Nog geen data</div>
            </div>
          )}

          {tab === "wallets" && (
            <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
              <div style={{ color: "#6b7280", marginBottom: 8 }}>Wallets (mock)</div>
              <div style={{ fontSize: 12, color: "#374151" }}>Saldo totaal: € 0,00</div>
            </div>
          )}

          {tab === "kadokaarten" && (
            <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
              <div style={{ color: "#6b7280", marginBottom: 8 }}>Kadokaarten (mock)</div>
              <div style={{ fontSize: 12, color: "#374151" }}>Openstaand: 0 • € 0,00</div>
            </div>
          )}

          {tab === "historie" && (
            <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
              <div style={{ color: "#6b7280", marginBottom: 8 }}>Historie (mock)</div>
              <div style={{ fontSize: 12, color: "#374151" }}>Nog geen bezoeken/orders</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
