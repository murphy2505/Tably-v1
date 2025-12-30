import * as React from "react";
import type { PosMenuItemDTO } from "../../types/pos";

export default function ProductQuickInfoSheet({
  open,
  item,
  soldOut,
  onSoldOutChange,
  onStockAdjust,
  onClose,
}: {
  open: boolean;
  item: PosMenuItemDTO | null;
  soldOut?: boolean;
  onSoldOutChange?: (next: boolean) => void;
  onStockAdjust?: (delta: number) => void;
  onClose: () => void;
}) {
  if (!open || !item) return null;
  const p = item.product;
  const allergens: string[] = Array.isArray(p.allergenTags)
    ? (p.allergenTags as any[]).map(String)
    : typeof p.allergenTags === "string"
      ? (p.allergenTags as string).split(",").map((t) => t.trim()).filter(Boolean)
      : [];

  return (
    <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 1000 }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.35)" }} onClick={onClose} />
      <div style={{ position: "relative", margin: "0 auto", maxWidth: 560, background: "#fff", borderTopLeftRadius: 12, borderTopRightRadius: 12, boxShadow: "0 -8px 24px rgba(0,0,0,0.25)" }}>
        <div style={{ padding: 12, borderBottom: "1px solid #eee", display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ fontWeight: 700 }}>{p.name}</div>
          <div style={{ fontSize: 12, color: "#6b7280" }}>Snel-informatie</div>
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={onClose}>Sluit</button>
        </div>
        <div style={{ maxHeight: 360, overflow: "auto", padding: 12, display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 12, alignItems: "start" }}>
            <div style={{ width: 120, height: 90, borderRadius: 8, border: "1px solid #e5e7eb", background: "#f3f4f6", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {p.imageUrl ? <img src={p.imageUrl} alt={p.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div style={{ color: "#9ca3af", fontSize: 12 }}>Geen foto</div>}
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" onClick={() => onStockAdjust?.(+1)}>Voorraad +1</button>
                <button className="btn" onClick={() => onStockAdjust?.(-1)}>Voorraad -1</button>
                <button className={`btn ${soldOut ? "danger" : ""}`} onClick={() => onSoldOutChange?.(!soldOut)}>{soldOut ? "Markeer beschikbaar" : "Markeer uitverkocht"}</button>
              </div>
              {allergens.length > 0 && (
                <div>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>Allergenen</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {allergens.map((a, i) => (
                      <span key={`${a}-${i}`} className="chip">{a}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <div style={{ padding: 12, borderTop: "1px solid #eee", display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button className="btn" onClick={onClose}>Sluit</button>
        </div>
      </div>
    </div>
  );
}
