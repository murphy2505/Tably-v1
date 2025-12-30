import { useEffect, useMemo, useState } from "react";
import { listGroups, createGroup, updateGroup, createOption, updateOption, deleteOption, type ModifierGroup, type ModifierOption } from "../api/admin/modifiers";

export default function AssortimentModifiers() {
  const [groups, setGroups] = useState<ModifierGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editGroupId, setEditGroupId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formMin, setFormMin] = useState(0);
  const [formMax, setFormMax] = useState(1);
  const [formSort, setFormSort] = useState(0);
  const [optionEditTarget, setOptionEditTarget] = useState<{ groupId: string; option: ModifierOption | null } | null>(null);
  const [optName, setOptName] = useState("");
  const [optPrice, setOptPrice] = useState("0,00");
  const [optSort, setOptSort] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setError(null);
        const data = await listGroups();
        if (!alive) return;
        setGroups(Array.isArray(data) ? data : []);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "Kon modifiers niet laden");
        setGroups([]);
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const nextSort = useMemo(() => groups.reduce((m, g) => Math.max(m, g.sortOrder ?? 0), 0) + 1, [groups]);

  function openCreate() {
    setEditGroupId(null);
    setFormName("");
    setFormMin(0);
    setFormMax(1);
    setFormSort(nextSort);
    setCreateOpen(true);
  }

  function openEdit(g: ModifierGroup) {
    setEditGroupId(g.id);
    setFormName(g.name);
    setFormMin(g.minSelect ?? 0);
    setFormMax(g.maxSelect ?? 1);
    setFormSort(g.sortOrder ?? 0);
    setCreateOpen(true);
  }

  async function saveGroup() {
    try {
      if (!formName.trim()) {
        alert("Naam is verplicht");
        return;
      }
      if (editGroupId) {
        const updated = await updateGroup(editGroupId, { name: formName.trim(), minSelect: formMin, maxSelect: formMax, sortOrder: formSort });
        setGroups(groups.map(g => g.id === updated.id ? { ...g, ...updated } : g));
      } else {
        const created = await createGroup({ name: formName.trim(), minSelect: formMin, maxSelect: formMax, sortOrder: formSort, isActive: true });
        setGroups([...groups, created]);
      }
      setCreateOpen(false);
    } catch (e) {
      alert((e as any)?.message || "Opslaan mislukt");
    }
  }

  async function archiveGroup(id: string) {
    try {
      const updated = await updateGroup(id, { isActive: false });
      setGroups(groups.filter(g => g.id !== id));
    } catch (e) {
      alert((e as any)?.message || "Archiveren mislukt");
    }
  }

  function openAddOption(groupId: string) {
    setOptionEditTarget({ groupId, option: null });
    setOptName("");
    setOptPrice("0,00");
    setOptSort(0);
  }

  function openEditOption(groupId: string, opt: ModifierOption) {
    setOptionEditTarget({ groupId, option: opt });
    setOptName(opt.name);
    setOptPrice((opt.priceDeltaCents / 100).toFixed(2).replace(".", ","));
    setOptSort(opt.sortOrder ?? 0);
  }

  async function saveOption() {
    try {
      if (!optionEditTarget) return;
      const cents = parseEuroToCents(optPrice);
      if (optionEditTarget.option) {
        const updated = await updateOption(optionEditTarget.option.id, { name: optName.trim(), priceDeltaCents: cents, sortOrder: optSort });
        setGroups(groups.map(g => g.id === optionEditTarget.groupId ? { ...g, options: g.options.map(o => o.id === updated.id ? { ...o, ...updated } : o) } : g));
      } else {
        const created = await createOption(optionEditTarget.groupId, { name: optName.trim(), priceDeltaCents: cents, sortOrder: optSort, isActive: true });
        setGroups(groups.map(g => g.id === optionEditTarget.groupId ? { ...g, options: [...g.options, created] } : g));
      }
      setOptionEditTarget(null);
    } catch (e) {
      alert((e as any)?.message || "Opslaan mislukt");
    }
  }

  async function removeOption(groupId: string, opt: ModifierOption) {
    if (!confirm(`Verwijder optie: ${opt.name}?`)) return;
    try {
      await deleteOption(opt.id);
      setGroups(groups.map(g => g.id === groupId ? { ...g, options: g.options.filter(o => o.id !== opt.id) } : g));
    } catch (e) {
      alert((e as any)?.message || "Verwijderen mislukt");
    }
  }

  return (
    <div className="page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Assortiment • Modifiers</h1>
        <button className="btn" onClick={openCreate}>Nieuwe groep</button>
      </div>

      {loading && <div>Modifiers laden…</div>}
      {!loading && error && (
        <div style={{ padding: 12, border: "1px solid #e5e7eb", borderRadius: 10 }}>
          <strong>Kon modifiers niet laden</strong>
          <div style={{ marginTop: 6, opacity: 0.8 }}>{error}</div>
        </div>
      )}

      {!loading && !error && groups.length === 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          <p>Nog geen modifier groepen.</p>
          <div><button className="btn primary" onClick={openCreate}>Maak je eerste groep</button></div>
        </div>
      )}

      {!loading && !error && groups.length > 0 && (
        <div style={{ display: "grid", gap: 10 }}>
          {groups.sort((a,b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name, "nl")).map(g => (
            <div key={g.id} style={{ border: "1px solid #e5e7eb", borderRadius: 10, padding: 12, background: "#fff" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontWeight: 800 }}>{g.name}</div>
                  <div className="order-row-meta">min {g.minSelect ?? 0} • max {g.maxSelect ?? 1} • sort {g.sortOrder ?? 0}</div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className="chip" onClick={() => openEdit(g)}>Bewerk</button>
                  <button className="chip danger" onClick={() => archiveGroup(g.id)}>Archiveer</button>
                </div>
              </div>
              <div style={{ marginTop: 8 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Opties</div>
                <div style={{ display: "grid", gap: 6 }}>
                  {g.options.length === 0 && <div className="order-row-meta">Nog geen opties.</div>}
                  {g.options.slice().sort((a,b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name, "nl")).map(o => (
                    <div key={o.id} style={{ display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{o.name}</div>
                        <div className="order-row-meta">Prijs {formatEuro(o.priceDeltaCents)} • sort {o.sortOrder ?? 0}</div>
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className="chip" onClick={() => openEditOption(g.id, o)}>Bewerk</button>
                        <button className="chip danger" onClick={() => removeOption(g.id, o)}>Verwijder</button>
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 8 }}>
                  <button className="btn" onClick={() => openAddOption(g.id)}>+ Optie toevoegen</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {createOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onMouseDown={(e) => { if (e.target === e.currentTarget) setCreateOpen(false); }}>
          <div style={{ background: "#fff", borderRadius: 10, padding: 16, width: 440 }} onMouseDown={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontWeight: 800 }}>{editGroupId ? "Groep bewerken" : "Nieuwe groep"}</div>
              <button className="btn" onClick={() => setCreateOpen(false)}>Sluiten</button>
            </div>
            <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
              <label style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "center", gap: 8 }}>
                <span>Naam</span>
                <input value={formName} onChange={(e) => setFormName(e.target.value)} autoFocus />
              </label>
              <label style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "center", gap: 8 }}>
                <span>Min selecties</span>
                <input type="number" value={formMin} onChange={(e) => setFormMin(Math.max(0, Number(e.target.value) || 0))} />
              </label>
              <label style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "center", gap: 8 }}>
                <span>Max selecties</span>
                <input type="number" value={formMax} onChange={(e) => setFormMax(Math.max(1, Number(e.target.value) || 1))} />
              </label>
              <label style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "center", gap: 8 }}>
                <span>Sort</span>
                <input type="number" value={formSort} onChange={(e) => setFormSort(Math.max(0, Number(e.target.value) || 0))} />
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <button className="btn" onClick={() => setCreateOpen(false)}>Annuleren</button>
              <button className="btn primary" onClick={saveGroup}>Opslaan</button>
            </div>
          </div>
        </div>
      )}

      {optionEditTarget && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }} onMouseDown={(e) => { if (e.target === e.currentTarget) setOptionEditTarget(null); }}>
          <div style={{ background: "#fff", borderRadius: 10, padding: 16, width: 440 }} onMouseDown={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontWeight: 800 }}>{optionEditTarget.option ? "Optie bewerken" : "Nieuwe optie"}</div>
              <button className="btn" onClick={() => setOptionEditTarget(null)}>Sluiten</button>
            </div>
            <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
              <label style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "center", gap: 8 }}>
                <span>Naam</span>
                <input value={optName} onChange={(e) => setOptName(e.target.value)} autoFocus />
              </label>
              <label style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "center", gap: 8 }}>
                <span>Prijs delta (EUR)</span>
                <input value={optPrice} onChange={(e) => setOptPrice(e.target.value)} placeholder="0,00" inputMode="decimal" />
              </label>
              <label style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "center", gap: 8 }}>
                <span>Sort</span>
                <input type="number" value={optSort} onChange={(e) => setOptSort(Math.max(0, Number(e.target.value) || 0))} />
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <button className="btn" onClick={() => setOptionEditTarget(null)}>Annuleren</button>
              <button className="btn primary" onClick={saveOption}>Opslaan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatEuro(cents: number) {
  try { return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format((cents ?? 0) / 100); } catch { return `€ ${(cents/100).toFixed(2)}`; }
}

function parseEuroToCents(v: string): number {
  const t = (v || "").trim().replace(/\s+/g, "").replace(/,/g, ".");
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
