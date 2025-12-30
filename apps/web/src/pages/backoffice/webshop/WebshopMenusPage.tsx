import { useEffect, useMemo, useState } from "react";
import { listMenus, createMenuCard, updateMenuCard, type MenuCard } from "../../../api/admin/menuCards";

export default function WebshopMenusPage() {
  const [menus, setMenus] = useState<MenuCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("Nieuwe menukaart");
  const [newChannel, setNewChannel] = useState<"POS" | "WEB" | "BOTH">("WEB");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setError(null);
        const data = await listMenus();
        if (!alive) return;
        setMenus(Array.isArray(data) ? data : []);
        setSelectedId((Array.isArray(data) && data[0]?.id) || "");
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

  const selected = useMemo(() => menus.find(m => m.id === selectedId) || null, [menus, selectedId]);

  const createMenu = async () => {
    setNewName("Nieuwe menukaart");
    setNewChannel("WEB");
    setCreateOpen(true);
  };

  const renameMenu = async (id: string, name: string) => {
    try {
      const updated = await updateMenuCard(id, { name });
      setMenus(menus.map(m => m.id === id ? { ...m, name: updated.name } : m));
    } catch (e) {
      alert((e as any)?.message || "Naam wijzigen mislukt");
    }
  };

  const duplicateMenu = async (id: string) => {
    const src = menus.find(m => m.id === id);
    if (!src) return;
    try {
      const created = await createMenuCard({ name: `${src.name} (kopie)`, channel: src.channel, isActive: src.isActive, sortOrder: menus.length });
      setMenus([...menus, created]);
    } catch (e) {
      alert((e as any)?.message || "Dupliceer mislukt");
    }
  };

  const archiveMenu = async (id: string) => {
    try {
      const target = menus.find(m => m.id === id);
      if (!target) return;
      const updated = await updateMenuCard(id, { isActive: false });
      setMenus(menus.map(m => m.id === id ? { ...m, isActive: updated.isActive } : m));
    } catch (e) {
      alert((e as any)?.message || "Archiveren mislukt");
    }
  };

  // Secties-editor volgt later met Prisma wiring

  return (
    <div className="container" style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 12 }}>
      <div>
        <h1>Webshop • Menukaarten</h1>
        <div className="settings-card" style={{ display: "grid", gap: 8, padding: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontWeight: 800 }}>Menukaarten</div>
            <button className="btn" onClick={createMenu}>Nieuwe</button>
          </div>
          <div style={{ display: "grid", gap: 6 }}>
            {loading && <div className="order-row">Laden…</div>}
            {!loading && error && (
              <div className="order-row">
                <div style={{ color: "#991b1b" }}>Kon menukaarten niet laden</div>
                <div className="order-row-meta">{error}</div>
              </div>
            )}
            {!loading && !error && menus.map(m => (
              <div key={m.id} className={`order-row ${selectedId === m.id ? "rail-active" : ""}`} role="button" onClick={() => setSelectedId(m.id)}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <input type="text" value={m.name} onChange={(e) => renameMenu(m.id, e.target.value)} />
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="chip" onClick={() => duplicateMenu(m.id)}>Dupliceer</button>
                    <button className="chip danger" onClick={() => archiveMenu(m.id)}>Archiveer</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div>
        {selected ? (
          <div className="settings-card">
            <div className="settings-card-header"><div className="settings-card-title">Editor • {selected.name}</div></div>
            <div className="settings-card-body" style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "grid", gap: 6 }}>
                <div className="order-row" style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 8 }}>
                  <div>
                    <div className="order-row-title">Kanaal</div>
                    <div className="order-row-meta">Stel in waar deze menukaart zichtbaar is</div>
                  </div>
                  <select value={selected.channel} onChange={async (e) => {
                    try {
                      const updated = await updateMenuCard(selected.id, { channel: e.target.value as any });
                      setMenus(menus.map(m => m.id === selected.id ? { ...m, channel: updated.channel } : m));
                    } catch (err) {
                      alert((err as any)?.message || "Kanaal wijzigen mislukt");
                    }
                  }}>
                    <option value="POS">Alleen POS</option>
                    <option value="WEB">Alleen Web</option>
                    <option value="BOTH">Beide (POS + Web)</option>
                  </select>
                </div>
                <div className="order-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div className="order-row-title">Status</div>
                    <div className="order-row-meta">Activeer of archiveer om zichtbaar te maken</div>
                  </div>
                  <button className={`chip ${selected.isActive ? "success" : ""}`} onClick={async () => {
                    try {
                      const updated = await updateMenuCard(selected.id, { isActive: !selected.isActive });
                      setMenus(menus.map(m => m.id === selected.id ? { ...m, isActive: updated.isActive } : m));
                    } catch (e) {
                      alert((e as any)?.message || "Status wijzigen mislukt");
                    }
                  }}>{selected.isActive ? "Actief" : "Inactief"}</button>
                </div>
                <div className="order-row-meta">Secties en inhoud volgen later.</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="order-row">Geen menukaart geselecteerd.</div>
        )}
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
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Bijv. Webshop menu"
                       autoFocus />
              </label>
              <label style={{ display: "grid", gridTemplateColumns: "140px 1fr", alignItems: "center", gap: 8 }}>
                <span>Kanaal</span>
                <select value={newChannel} onChange={(e) => setNewChannel(e.target.value as any)}>
                  <option value="WEB">Alleen Web</option>
                  <option value="POS">Alleen POS</option>
                  <option value="BOTH">Beide (POS + Web)</option>
                </select>
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <button className="btn" onClick={() => setCreateOpen(false)}>Annuleren</button>
              <button className="btn primary" onClick={async () => {
                try {
                  const created = await createMenuCard({ name: newName.trim() || "Menukaart", channel: newChannel, isActive: true, sortOrder: menus.length });
                  setCreateOpen(false);
                  setMenus([...menus, created]);
                  setSelectedId(created.id);
                } catch (e) {
                  alert((e as any)?.message || "Aanmaken mislukt");
                }
              }}>Opslaan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
