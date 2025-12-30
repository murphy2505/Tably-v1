import { useMemo, useState } from "react";

type ProductSold = { id: string; name: string; qty: number; revenueCents: number };
type StaffPos = { staff: string; pos: string; orders: number; revenueCents: number };

function euro(cents: number): string {
  try { return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format((cents || 0) / 100); } catch { return `€ ${(((cents || 0)/100).toFixed(2))}`; }
}

export default function DayJournalPage() {
  const [activeTab, setActiveTab] = useState<"x"|"products"|"staff">("x");
  const [dateISO, setDateISO] = useState<string>(() => new Date().toISOString().slice(0,10));

  const isToday = useMemo(() => dateISO === new Date().toISOString().slice(0,10), [dateISO]);

  // Mocked aggregates for demo
  const totals = useMemo(() => ({
    transactions: 128,
    revenueCents: 238750,
    vatHighCents: 31250,
    vatLowCents: 14680,
    cashCents: 78500,
    pinCents: 120000,
    onlineCents: 40250,
    refundsCents: 1250,
    tipsCents: 3650,
  }), [dateISO]);

  const productsSold: ProductSold[] = useMemo(() => ([
    { id: "p1", name: "Cappuccino", qty: 64, revenueCents: 19200 },
    { id: "p2", name: "Croissant", qty: 41, revenueCents: 2870 },
    { id: "p3", name: "Lunchmenu", qty: 23, revenueCents: 115000 },
    { id: "p4", name: "Appeltaart", qty: 18, revenueCents: 7200 },
  ]), [dateISO]);

  const staffPos: StaffPos[] = useMemo(() => ([
    { staff: "Anna", pos: "Balie #1", orders: 56, revenueCents: 96500 },
    { staff: "Bram", pos: "Terras #2", orders: 38, revenueCents: 68500 },
    { staff: "Caro", pos: "Kassa #3", orders: 34, revenueCents: 43650 },
  ]), [dateISO]);

  return (
    <div className="page" style={{ padding: 16, background: "#f9fafb" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <h1 style={{ margin: 0 }}>Dagjournaal</h1>
          <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, border: "1px solid #e5e7eb", background: isToday ? "#ecfdf5" : "#f3f4f6", color: isToday ? "#065f46" : "#374151" }}>
            {isToday ? "Openstaand" : "Afgesloten dag"}
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button className="chip" onClick={() => setDateISO(new Date().toISOString().slice(0,10))}>Vandaag</button>
          <button className="chip" onClick={() => setDateISO(new Date(Date.now() - 86400000).toISOString().slice(0,10))}>Gisteren</button>
          <input type="date" value={dateISO} onChange={(e) => setDateISO(e.target.value)} />
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button className={activeTab === "x" ? "btn primary" : "btn"} onClick={() => setActiveTab("x")}>X-journaal</button>
        <button className={activeTab === "products" ? "btn primary" : "btn"} onClick={() => setActiveTab("products")}>Producten verkocht</button>
        <button className={activeTab === "staff" ? "btn primary" : "btn"} onClick={() => setActiveTab("staff")}>Medewerkers & POS</button>
      </div>

      {/* Content */}
      {activeTab === "x" && (
        <div className="settings-card">
          <div className="settings-card-header"><div className="settings-card-title">X-journaal voor {dateISO}</div></div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(180px, 1fr))", gap: 12 }}>
            <div className="settings-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Transacties</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{totals.transactions}</div>
            </div>
            <div className="settings-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Omzet</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{euro(totals.revenueCents)}</div>
            </div>
            <div className="settings-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Fooi</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{euro(totals.tipsCents)}</div>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(180px, 1fr))", gap: 12, marginTop: 12 }}>
            <div className="settings-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>BTW Hoog</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{euro(totals.vatHighCents)}</div>
            </div>
            <div className="settings-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>BTW Laag</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{euro(totals.vatLowCents)}</div>
            </div>
            <div className="settings-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Retouren</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{euro(totals.refundsCents)}</div>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(180px, 1fr))", gap: 12, marginTop: 12 }}>
            <div className="settings-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Contant</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{euro(totals.cashCents)}</div>
            </div>
            <div className="settings-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>PIN</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{euro(totals.pinCents)}</div>
            </div>
            <div className="settings-card" style={{ padding: 12 }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>Online</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{euro(totals.onlineCents)}</div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "products" && (
        <div className="settings-card">
          <div className="settings-card-header"><div className="settings-card-title">Producten verkocht ({dateISO})</div></div>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 8 }}>
            <div style={{ fontWeight: 700, color: "#6b7280" }}>Product</div>
            <div style={{ fontWeight: 700, color: "#6b7280" }}>Aantal</div>
            <div style={{ fontWeight: 700, color: "#6b7280" }}>Omzet</div>
            {productsSold.map((p) => (
              <>
                <div style={{ padding: "6px 0" }}>{p.name}</div>
                <div style={{ padding: "6px 0" }}>{p.qty}</div>
                <div style={{ padding: "6px 0" }}>{euro(p.revenueCents)}</div>
              </>
            ))}
          </div>
        </div>
      )}

      {activeTab === "staff" && (
        <div className="settings-card">
          <div className="settings-card-header"><div className="settings-card-title">Medewerkers & POS ({dateISO})</div></div>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 2fr 1fr 1fr", gap: 8 }}>
            <div style={{ fontWeight: 700, color: "#6b7280" }}>Medewerker</div>
            <div style={{ fontWeight: 700, color: "#6b7280" }}>POS</div>
            <div style={{ fontWeight: 700, color: "#6b7280" }}>Bestellingen</div>
            <div style={{ fontWeight: 700, color: "#6b7280" }}>Omzet</div>
            {staffPos.map((s) => (
              <>
                <div style={{ padding: "6px 0" }}>{s.staff}</div>
                <div style={{ padding: "6px 0" }}>{s.pos}</div>
                <div style={{ padding: "6px 0" }}>{s.orders}</div>
                <div style={{ padding: "6px 0" }}>{euro(s.revenueCents)}</div>
              </>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
