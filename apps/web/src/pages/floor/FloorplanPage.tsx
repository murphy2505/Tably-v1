import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import ZoneTabs from "../../components/floor/ZoneTabs";
import ZoneSettingsSheet from "../../components/floor/ZoneSettingsSheet";
import FloorCanvas from "../../components/floor/FloorCanvas";
import type { Zone, FloorObject, ZoneSettings } from "../../lib/floor/types";
import { loadZoneSettings, saveZoneSettings, loadZoneObjects, saveZoneObjects } from "../../lib/floor/storage";
import { apiListTables, type TableDTO } from "../../api/pos/tables";

const DEFAULT_ZONES: Zone[] = [
  { id: "binnen", name: "Binnen", sortOrder: 1 },
  { id: "terras", name: "Terras", sortOrder: 2 },
  { id: "afhaal", name: "Afhaal", sortOrder: 3 },
];

export default function FloorplanPage() {
  const location = useLocation();
  const [zones] = useState<Zone[]>(DEFAULT_ZONES);
  const [zoneId, setZoneId] = useState<string>(DEFAULT_ZONES[0].id);
  const [mode, setMode] = useState<"USE" | "EDIT">("USE");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<ZoneSettings>(() => loadZoneSettings(DEFAULT_ZONES[0].id));
  const [objects, setObjects] = useState<FloorObject[]>(() => loadZoneObjects(DEFAULT_ZONES[0].id));
  const [tables, setTables] = useState<TableDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const currentZone = useMemo(() => zones.find((z) => z.id === zoneId)!, [zones, zoneId]);
  const isPickMode = useMemo(() => {
    try {
      const params = new URLSearchParams(location.search);
      return !!params.get("pickForOrder");
    } catch { return false; }
  }, [location.search]);

  useEffect(() => {
    setSettings(loadZoneSettings(zoneId));
    setObjects(loadZoneObjects(zoneId));
    refreshTables();
  }, [zoneId]);

  // When returning to /tables (navigation changes), always refetch once.
  // Also honor a one-shot refresh flag set by pick-handlers.
  useEffect(() => {
    const needs = (() => {
      try { return window.localStorage.getItem("tables:refresh-once") || null; } catch { return null; }
    })();
    refreshTables();
    if (needs) {
      try { window.localStorage.removeItem("tables:refresh-once"); } catch {}
    }
  }, [location.key]);

  // Lightweight polling to keep tables fresh across multiple POS devices
  useEffect(() => {
    let interval: any = null;
    let visible = typeof document !== "undefined" ? (document.visibilityState !== "hidden") : true;

    const onVisibility = () => {
      visible = typeof document !== "undefined" ? (document.visibilityState !== "hidden") : true;
      if (visible) {
        refreshTables();
      }
    };

    try { document.addEventListener("visibilitychange", onVisibility); } catch {}
    // Start a gentle poll (every 5s) while page is visible
    interval = setInterval(() => { if (visible) refreshTables(); }, 5000);

    return () => {
      try { document.removeEventListener("visibilitychange", onVisibility); } catch {}
      if (interval) clearInterval(interval);
    };
  }, [zoneId]);

  // Subscribe to backend SSE for immediate updates (fallback to polling on error)
  useEffect(() => {
    const tenantId = getTenantIdLocal();
    if (!tenantId) return;
    let es: EventSource | null = null;
    try {
      es = new EventSource(`/pos/tables/stream?tenantId=${encodeURIComponent(tenantId)}`);
      es.onmessage = (_ev) => {
        refreshTables();
      };
      es.onerror = () => {
        try { es && es.close(); } catch {}
        es = null;
      };
    } catch {
      // ignore
    }
    return () => {
      try { es && es.close(); } catch {}
      es = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoneId]);

  async function refreshTables() {
    try {
      const res = await apiListTables();
      const list = (res.tables || []).filter((t) => ((t.area || "Binnen").trim().toLowerCase()) === currentZone.name.toLowerCase());
      setTables(list);
      // Seed default objects if none exist: auto-place tables in a grid
      if ((objects || []).length === 0 && list.length > 0) {
        const margin = 24;
        const shape = (settings.defaultTableShape || "RECT");
        const tileW = shape === "ROUND" ? 120 : 160;
        const tileH = 120;
        const baseW = settings.baseWidth || 1024;
        const cols = Math.max(1, Math.floor((baseW - margin) / (tileW + margin)));
        const seeded = list.map((t, idx) => {
          const row = Math.floor(idx / cols);
          const col = idx % cols;
          const x = margin + col * (tileW + margin);
          const y = margin + row * (tileH + margin);
          return { id: `seed_${t.id}`, zoneId, kind: "TABLE" as const, label: t.name || `T${idx + 1}`, x, y, w: tileW, h: tileH, tableId: t.id, meta: { shape } };
        });
        setObjects(seeded);
        saveZoneObjects(zoneId, seeded);
      }
      // One-time repair: link by unique name match, mark UNLINKED otherwise
      if (list && list.length > 0 && objects && objects.length > 0) {
        const tenantKey = getTenantIdLocal();
        const repairKey = `floorplan:${tenantKey}:${zoneId}:repairDone:v1`;
        const already = window.localStorage.getItem(repairKey);
        if (!already) {
          const nameMap = new Map<string, string>();
          const nameCounts = new Map<string, number>();
          for (const t of list) {
            const nm = (t.name || "").trim().toLowerCase();
            nameMap.set(nm, t.id);
            nameCounts.set(nm, (nameCounts.get(nm) || 0) + 1);
          }
          let changed = false;
          const changesLog: any[] = [];
          const next = objects.map((o) => {
            if (o.kind !== "TABLE" || o.tableId) return o;
            const key = (o.label || "").trim().toLowerCase();
            if (!key) {
              changed = true;
              changesLog.push({ id: o.id, action: "mark-unlinked", reason: "missing-label" });
              return { ...o, meta: { ...(o.meta || {}), unlinked: true } };
            }
            const count = nameCounts.get(key) || 0;
            if (count === 1) {
              const matchId = nameMap.get(key)!;
              changed = true;
              changesLog.push({ id: o.id, action: "link", by: "name", name: o.label, tableId: matchId });
              return { ...o, tableId: matchId, meta: { ...(o.meta || {}), unlinked: false, repairedBy: "name" } };
            }
            changed = true;
            changesLog.push({ id: o.id, action: "mark-unlinked", reason: count === 0 ? "no-match" : "ambiguous" });
            return { ...o, meta: { ...(o.meta || {}), unlinked: true } };
          });
          if (changed) {
            console.log("[floorplan] repair changes", changesLog);
            setObjects(next);
            saveZoneObjects(zoneId, next);
            window.localStorage.setItem(repairKey, JSON.stringify({ at: Date.now(), changes: changesLog }));
          } else {
            window.localStorage.setItem(repairKey, JSON.stringify({ at: Date.now(), changes: [] }));
          }
        }
      }
    } catch {
      setTables([]);
    }
  }

  function getTenantIdLocal(): string {
    try {
      const ls = window.localStorage;
      const t = ls.getItem("tenantId") || ls.getItem("DEFAULT_TENANT") || ls.getItem("x-tenant-id") || "";
      return t || "";
    } catch {
      return "";
    }
  }

  function addObject() {
    if (mode !== "EDIT") return;
    const id = `obj_${Date.now()}`;
    const shape = settings.defaultTableShape || "RECT";
    const newObj: FloorObject = { id, zoneId, kind: "TABLE", label: `T${(objects.length + 1)}`, x: 40, y: 40, w: shape === "ROUND" ? 120 : 160, h: 120, tableId: null, meta: { shape } };
    setObjects([...objects, newObj]);
  }

  function removeSelected() {
    if (mode !== "EDIT") return;
    if (!selectedId) return;
    setObjects(objects.filter((o) => o.id !== selectedId));
    setSelectedId(null);
  }

  function save() {
    saveZoneSettings(zoneId, settings);
    saveZoneObjects(zoneId, objects);
    alert("Plattegrond opgeslagen (lokaal)");
  }

  return (
    <div className="page" style={{ padding: 16, background: "#f9fafb" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <h1 style={{ margin: 0 }}>Gebieden – Tafels</h1>
          {(import.meta as any).env?.DEV && (
            <span style={{ padding: "2px 8px", borderRadius: 12, fontSize: 12, border: "1px solid #e5e7eb", background: "#fff", color: "#374151" }}>
              Tenant: {getTenantIdLocal() || "(ontbreekt)"}
            </span>
          )}
          {(import.meta as any).env?.DEV && (
            <span style={{ padding: "2px 8px", borderRadius: 12, fontSize: 12, border: "1px solid #e5e7eb", background: isPickMode ? "#ecfeff" : "#f0fdf4", color: "#374151" }}>
              Mode: {isPickMode ? "Pick" : "Launcher"}
            </span>
          )}
          <ZoneTabs
            zones={zones}
            currentZoneId={zoneId}
            onSelect={(zid) => setZoneId(zid)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "#374151" }}>
            <input type="checkbox" checked={!!settings.quickAttachWithoutPopup} onChange={(e) => { const next = { ...settings, quickAttachWithoutPopup: e.target.checked }; setSettings(next); saveZoneSettings(zoneId, next); }} />
            Snel boeken (zonder popup)
          </label>
          <button className="btn" onClick={() => setMode(mode === "USE" ? "EDIT" : "USE")}>{mode === "USE" ? "Bewerk" : "Gebruik"}</button>
          {mode === "EDIT" && (
            <>
              <button className="btn" onClick={addObject}>+</button>
              <button className="btn" onClick={removeSelected}>Verwijderen (laatste)</button>
              <button className="btn primary" onClick={save}>Opslaan</button>
            </>
          )}
        </div>
      </div>

      {/* Canvas card */}
      <FloorCanvas
        mode={mode}
        zoneSettings={settings}
        objects={objects}
        onObjectsChange={(objs) => { setObjects(objs); saveZoneObjects(zoneId, objs); }}
        tables={tables}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onRefreshTables={refreshTables}
        onLinkTable={(objId, tableId) => {
          const next = objects.map((o) => (o.id === objId ? { ...o, tableId, meta: { ...(o.meta || {}), unlinked: false } } : o));
          setObjects(next);
          saveZoneObjects(zoneId, next);
        }}
      />

      {/* Settings */}
      <ZoneSettingsSheet open={settingsOpen} initial={settings} onClose={() => setSettingsOpen(false)} onSave={(s) => { setSettings(s); setSettingsOpen(false); }} />
    </div>
  );
}
