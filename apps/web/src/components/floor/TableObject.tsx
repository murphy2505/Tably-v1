import * as React from "react";
import { useMemo, useState } from "react";
import type { FloorObject, ZoneSettings } from "../../lib/floor/types";
import type { TableDTO } from "../../api/pos/tables";
import { getTenantId } from "../../services/http";
import { useLocation, useNavigate } from "react-router-dom";
import { usePosSession } from "../../stores/posSessionStore";
import { apiOpenOrAssignOrderToTable, apiListTables } from "../../api/pos/tables";
import { apiUpdateOrder } from "../../api/pos/orders";
import { usePosActions } from "../../stores/posActions";
import { toast } from "../../ui/toast";

type Props = {
  obj: FloorObject;
  scale: number;
  mode: "USE" | "EDIT";
  zoneSettings: ZoneSettings;
  tableInfo?: TableDTO | null;
  onRefreshTables?: () => Promise<void> | void;
  onLinkTable?: (objId: string, tableId: string) => void;
};

export default function TableObject({ obj, scale, mode, zoneSettings, tableInfo, onRefreshTables, onLinkTable }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const { activeOrderId, setActiveOrderId } = usePosSession();
  const { attachTableToActiveOrder } = usePosActions();
  const [partyOpen, setPartyOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [availableTables, setAvailableTables] = useState<TableDTO[]>([]);
  const [linkTargetId, setLinkTargetId] = useState<string>("");
  const [partyName, setPartyName] = useState("");
  const [partySize, setPartySize] = useState<string>("");
  const [reservationAt, setReservationAt] = useState<string>("");
  const tapLockRef = React.useRef(false);
  const shape = (obj.meta?.shape || zoneSettings.defaultTableShape || "RECT");
  const label = obj.label || (tableInfo?.name ? tableInfo.name : obj.tableId || "Tafel");

  const statusStyle = useMemo(() => {
    const s = (tableInfo?.status || "FREE").toUpperCase();
    if (s === "FREE") return { bg: "#f3f4f6", border: "#e5e7eb" };
    if (s === "BUSY") return { bg: "#d1fae5", border: "#10b981" };
    if (s === "ACTIVE") return { bg: "#bfdbfe", border: "#60a5fa" };
    return { bg: "#f3f4f6", border: "#e5e7eb" };
  }, [tableInfo]);

  const style: React.CSSProperties = {
    position: "absolute",
    left: obj.x * scale,
    top: obj.y * scale,
    width: obj.w * scale,
    height: obj.h * scale,
    background: statusStyle.bg,
    borderRadius: shape === "ROUND" ? Math.max(obj.w, obj.h) * scale : 12,
    border: `2px solid ${statusStyle.border}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#111827",
    fontWeight: 900,
    userSelect: "none",
  };

  const subline = useMemo(() => {
    if (zoneSettings.showNamesOnTables && tableInfo?.openOrderId) {
      return ""; // placeholder; needs order-customer through extra fetch; skip for now
    }
    if (zoneSettings.showAmountsOnTables && tableInfo?.openOrderId) {
      return ""; // totals require API call; skip to keep UI clean
    }
    return "";
  }, [zoneSettings, tableInfo]);

  function devLog(path: "REOPEN" | "ATTACH_CREATE" | "BLOCK_UNLINKED" | "BLOCK_TENANT_MISSING") {
    // DEV-only structured verification log for table flows
    if (!(import.meta as any).env?.DEV) return;
    const tenant = getTenantId() || "missing";
    const tid = obj.tableId || tableInfo?.id || "missing";
    const oid = tableInfo?.openOrderId || null;
    const aid = activeOrderId || null;
    const msg = `[tables] tenant=${tenant} tableId=${tid || "missing"} openOrderId=${oid || "none"} activeOrderId=${aid || "none"} path=${path}`;
    console.info(msg);
  }

  async function onTap(e?: React.MouseEvent<HTMLDivElement> | React.PointerEvent<HTMLDivElement>) {
    // Stop event bubbling and default to avoid parent handlers and duplicate clicks
    try {
      e?.stopPropagation?.();
      e?.preventDefault?.();
    } catch {}

    // Tap-lock to guarantee single action per user tap
    if (tapLockRef.current) return;
    tapLockRef.current = true;
    try {
      if (mode !== "USE") return;
    const tenant = getTenantId();
    const params = new URLSearchParams(location.search);
    const pickForOrder = params.get("pickForOrder");
    const returnTo = params.get("returnTo") || "/pos";
    const targetTableId = obj.tableId || tableInfo?.id || null;
    // Precedence: tenant missing -> block
    if (!tenant) {
      devLog("BLOCK_TENANT_MISSING");
      toast.show("Tenant ontbreekt — stel eerst in");
      return;
    }
    // Unlinked -> block
    if (!targetTableId) {
      devLog("BLOCK_UNLINKED");
      try {
        const res = await apiListTables();
        setAvailableTables(res.tables || []);
      } catch {
        setAvailableTables([]);
      }
      setLinkTargetId("");
      setLinkOpen(true);
      return;
    }
    const isPickMode = pickForOrder === "1";
    // Pick mode: always attach to current order via return params
    if (isPickMode) {
      devLog("ATTACH_CREATE");
      const qs = new URLSearchParams();
      qs.set("pickForOrder", "1");
      if (targetTableId) qs.set("pickedTableId", targetTableId);
      navigate(`${returnTo}?${qs.toString()}`, { replace: true, state: { pickFlow: true } });
      return;
    }
    // Launcher mode: reopen if BUSY, else attach/create
    try {
      if (tableInfo?.openOrderId) {
        devLog("REOPEN");
        setActiveOrderId(tableInfo.openOrderId);
        try { await (onRefreshTables?.() as any); } catch {}
        toast.show(`Geopend: ${(tableInfo?.name || obj.label || targetTableId)}`);
        await new Promise((r) => setTimeout(r, 500));
        navigate("/pos", { replace: true });
        return;
      }
      devLog("ATTACH_CREATE");
      const quick = !!zoneSettings.quickAttachWithoutPopup;
      if (!quick) {
        setPartyOpen(true);
        return;
      }
      const opened = await apiOpenOrAssignOrderToTable(targetTableId);
      const ord = (opened as any)?.order;
      if (ord?.id) setActiveOrderId(ord.id);
      try { await (onRefreshTables?.() as any); } catch {}
      toast.show(`Geboekt op ${(tableInfo?.name || obj.label || targetTableId)}`);
      await new Promise((r) => setTimeout(r, 800));
      navigate("/pos", { replace: true });
      return;
    } catch {}
    } finally {
      // Release tap-lock after a short debounce window
      setTimeout(() => { tapLockRef.current = false; }, 300);
    }
  }

  async function confirmParty() {
    const params = new URLSearchParams(location.search);
    const pickForOrder = params.get("pickForOrder");
    const returnTo = params.get("returnTo") || "/pos";
    const name = partyName.trim();
    const size = (partySize || "").trim();
    const resAt = (reservationAt || "").trim();
    const targetTableId = obj.tableId || tableInfo?.id || null;
    if (!targetTableId) {
      setPartyOpen(false);
      toast.show("Koppel tafelblok eerst");
      return;
    }
    if (pickForOrder === "1") {
      const qs = new URLSearchParams();
      qs.set("pickForOrder", "1");
      if (obj.tableId) qs.set("pickedTableId", obj.tableId);
      if (name) qs.set("pickedPartyName", name);
      if (size) qs.set("pickedPartySize", size);
      if (resAt) qs.set("pickedReservationAt", resAt);
      setPartyOpen(false);
      navigate(`${returnTo}?${qs.toString()}`, { replace: true, state: { pickFlow: true } });
      setPartyName("");
      setPartySize("");
      setReservationAt("");
      return;
    }
    try {
      // Prefer reopening existing table order if present; still persist note if provided
      if (tableInfo?.openOrderId) {
        const parts: string[] = [];
        if (name) parts.push(`Naam: ${name}`);
        if (size) parts.push(`Aantal: ${size}`);
        if (resAt) parts.push(`Reservering: ${resAt}`);
        if (parts.length > 0) {
          try { await apiUpdateOrder(tableInfo.openOrderId, { note: parts.join(" • ") }); } catch {}
        }
        setActiveOrderId(tableInfo.openOrderId);
        try { await (onRefreshTables?.() as any); } catch {}
        const tableName = (tableInfo?.name || obj.label || obj.tableId || "tafel");
        toast.show(`Geopend: ${tableName}`);
        await new Promise((r) => setTimeout(r, 800));
        navigate("/pos");
        return;
      }
      // Launcher FREE: create new order on table and persist note
      const opened = await apiOpenOrAssignOrderToTable(targetTableId!);
      const ord = (opened as any)?.order;
      if (ord?.id) {
        const parts: string[] = [];
        if (name) parts.push(`Naam: ${name}`);
        if (size) parts.push(`Aantal: ${size}`);
        if (resAt) parts.push(`Reservering: ${resAt}`);
        if (parts.length > 0) {
          try { await apiUpdateOrder(ord.id, { note: parts.join(" • ") }); } catch {}
        }
        setActiveOrderId(ord.id);
      }
      try { await (onRefreshTables?.() as any); } catch {}
      const tableName = (tableInfo?.name || obj.label || obj.tableId || "tafel");
      toast.show(`Geboekt op ${tableName}`);
      await new Promise((r) => setTimeout(r, 1200));
      navigate("/pos");
    } catch {}
    setPartyOpen(false);
    setPartyName("");
    setPartySize("");
    setReservationAt("");
  }

  return (
    <>
      <div style={style} onClick={onTap} title={subline ? subline : label}>
        <div style={{ textAlign: "center", position: "relative", width: "100%" }}>
          {!obj.tableId && (
            <div style={{ position: "absolute", top: 6, right: 6, background: "#fde68a", color: "#7c2d12", border: "1px solid #f59e0b", borderRadius: 6, fontSize: 11, fontWeight: 800, padding: "2px 6px" }}>
              UNLINKED
            </div>
          )}
          <div>{label}</div>
          {subline && <div style={{ fontSize: 12, color: "#374151" }}>{subline}</div>}
        </div>
      </div>
      {linkOpen && (
        <div className="checkout-modal-overlay" onClick={() => setLinkOpen(false)}>
          <div className="checkout-modal" onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 12, padding: 16, width: 420 }}>
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ fontWeight: 800 }}>Koppel tafel voor blok “{label}”</div>
              <select className="orders-search" value={linkTargetId} onChange={(e) => setLinkTargetId(e.target.value)}>
                <option value="">— kies tafel —</option>
                {availableTables.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" onClick={() => setLinkOpen(false)}>Annuleer</button>
                <button className="btn primary" disabled={!linkTargetId} onClick={() => {
                  if (!linkTargetId) return;
                  onLinkTable?.(obj.id, linkTargetId);
                  setLinkOpen(false);
                  toast.show("Tafel gekoppeld");
                }}>Koppelen</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {partyOpen && (
        <div className="checkout-modal-overlay" onClick={() => setPartyOpen(false)}>
          <div className="checkout-modal" onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 12, padding: 16, width: 420 }}>
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ fontWeight: 800 }}>Boek tafel {(tableInfo?.name || label)}</div>
              <input className="orders-search" placeholder="Naam" value={partyName} onChange={(e) => setPartyName(e.target.value)} />
              <input className="orders-search" placeholder="Aantal personen" value={partySize} onChange={(e) => setPartySize(e.target.value)} />
              <input className="orders-search" placeholder="Reservering (datum/tijd)" value={reservationAt} onChange={(e) => setReservationAt(e.target.value)} />
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" onClick={() => setPartyOpen(false)}>Annuleer</button>
                <button className="btn primary" onClick={confirmParty}>OK</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
