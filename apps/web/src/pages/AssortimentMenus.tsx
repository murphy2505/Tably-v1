import { useEffect, useState } from "react";
import { listMenus, type MenuCard, createMenuCard } from "../api/admin/menuCards";
import { useNavigate } from "react-router-dom";

export default function AssortimentMenus() {
  const [menus, setMenus] = useState<(MenuCard & { itemsCount: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("Nieuwe menukaart");
  const [newChannel, setNewChannel] = useState<"POS" | "WEB" | "BOTH">("BOTH");
  const navigate = useNavigate();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setError(null);
        const data = await listMenus();
        if (!alive) return;
        setMenus(Array.isArray(data) ? data : []);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "Kon menukaarten niet laden");
        setMenus([]);
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  return (
    <div className="page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Assortiment • Menukaarten</h1>
        <button className="btn" onClick={() => { setNewName("Nieuwe menukaart"); setNewChannel("BOTH"); setCreateOpen(true); }}>Nieuwe menukaart</button>
      </div>
      

      {createOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onMouseDown={(e) => { if (e.target === e.currentTarget) setCreateOpen(false); }}>
          <div style={{ background: "#fff", borderRadius: 10, padding: 16, width: 420 }} onMouseDown={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontWeight: 800 }}>Nieuwe menukaart</div>
              <button className="btn" onClick={() => setCreateOpen(false)}>Annuleren</button>
            </div>
            <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
              <label style={{ display: "grid", gridTemplateColumns: "140px 1fr", alignItems: "center", gap: 8 }}>
                <span>Naam</span>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Bijv. Afhalen"
                       autoFocus />
              </label>
              <label style={{ display: "grid", gridTemplateColumns: "140px 1fr", alignItems: "center", gap: 8 }}>
                <span>Kanaal</span>
                <select value={newChannel} onChange={(e) => setNewChannel(e.target.value as any)}>
                  <option value="BOTH">Beide (POS + Web)</option>
                  <option value="POS">Alleen POS</option>
                  <option value="WEB">Alleen Web</option>
                </select>
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <button className="btn" onClick={() => setCreateOpen(false)}>Annuleren</button>
              <button className="btn primary" onClick={async () => {
                try {
                  const created = await createMenuCard({ name: newName.trim() || "Menukaart", channel: newChannel, isActive: true, sortOrder: (menus.length || 0) });
                  setCreateOpen(false);
                  navigate(`/assortiment/menus/${created.id}`);
                } catch (e) {
                  alert((e as any)?.message || "Aanmaken mislukt");
                }
              }}>Opslaan</button>
            </div>
          </div>
        </div>
      )}

      {!loading && !error && menus.length === 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          <p>Nog geen menukaarten aangemaakt.</p>
          <div>
            <button className="btn primary" onClick={() => { setNewName("Menukaart"); setNewChannel("BOTH"); setCreateOpen(true); }}>Maak je eerste menukaart</button>
          </div>
        </div>
      )}

      {!loading && !error && menus.length > 0 && (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th align="left">Naam</th>
              <th align="left">Kanaal</th>
              <th align="center">Actief</th>
              <th align="right">Items</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {menus.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>{m.channel}</td>
                <td align="center">{m.isActive ? "✓" : "—"}</td>
                <td align="right">{m.itemsCount}</td>
                <td align="right">
                  <button onClick={() => navigate(`/assortiment/menus/${m.id}`)}>Open</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
