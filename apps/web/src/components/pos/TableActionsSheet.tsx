import * as React from "react";

export default function TableActionsSheet({
  open,
  onClose,
  onChangeTable,
  onFreeTable,
}: {
  open: boolean;
  onClose: () => void;
  onChangeTable: () => void;
  onFreeTable: () => void | Promise<void>;
}) {
  if (!open) return null;
  return (
    <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 1000 }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.35)" }} onClick={onClose} />
      <div style={{ position: "relative", margin: "0 auto", maxWidth: 640, background: "#fff", borderTopLeftRadius: 12, borderTopRightRadius: 12, boxShadow: "0 -8px 24px rgba(0,0,0,0.25)" }}>
        <div style={{ padding: 16, borderBottom: "1px solid #eee" }}>
          <div style={{ fontWeight: 800 }}>Tafel acties</div>
          <div style={{ opacity: 0.7, fontSize: 13 }}>Wijzig of maak vrij</div>
        </div>
        <div style={{ display: "grid", gap: 10, padding: 12 }}>
          <button className="order-row" onClick={onChangeTable}>
            <div className="order-row-title">Wijzig tafel</div>
            <div className="order-row-meta">Open tafel picker</div>
          </button>
          <button className="order-row" onClick={onFreeTable}>
            <div className="order-row-title">Maak vrij</div>
            <div className="order-row-meta">Koppel tafel los</div>
          </button>
        </div>
        <div style={{ padding: 12, borderTop: "1px solid #eee", display: "flex", alignItems: "center", gap: 12 }}>
          <button className="btn" onClick={onClose}>Sluiten</button>
        </div>
      </div>
    </div>
  );
}
