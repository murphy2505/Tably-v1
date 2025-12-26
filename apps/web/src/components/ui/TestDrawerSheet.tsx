import * as React from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
  info?: string;
  onOpenFloorplan?: () => void;
  onAddTable?: () => void;
};

export default function TestDrawerSheet({ open, onClose, title = "Test Lade", info, onOpenFloorplan, onAddTable }: Props) {
  if (!open) return null;
  return (
    <div className="checkout-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="checkout-modal" onMouseDown={(e) => e.stopPropagation()} style={{ width: 420 }}>
        <div className="modal-header">
          <div className="modal-title">{title}</div>
          <button className="modal-close" onClick={onClose}>Sluiten</button>
        </div>
        <div className="modal-body" style={{ display: "grid", gap: 12 }}>
          <div>Deze lade is enkel voor test/verify van de bottombar.</div>
          {info && <div style={{ fontSize: 12, color: "#374151" }}>{info}</div>}
          <div style={{ display: "grid", gap: 8 }}>
            <button className="btn" onClick={onClose}>OK</button>
            <button className="btn" onClick={onOpenFloorplan}>Plattegrond</button>
            <button className="btn" onClick={onAddTable}>Tafel toevoegen</button>
          </div>
        </div>
      </div>
    </div>
  );
}
