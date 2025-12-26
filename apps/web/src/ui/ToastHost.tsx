import * as React from "react";
import { useEffect, useState } from "react";
import { toast, type ToastPayload } from "./toast";

export default function ToastHost() {
  const [current, setCurrent] = useState<ToastPayload | null>(null);

  useEffect(() => {
    return toast.subscribe(setCurrent);
  }, []);

  if (!current) return null;

  const baseStyle: React.CSSProperties = {
    position: "fixed",
    zIndex: 1002,
    left: current.placement === "bottom-center" ? "50%" : undefined,
    transform: current.placement === "bottom-center" ? "translateX(-50%)" : undefined,
    right: current.placement === "bottom-right" ? 16 : undefined,
    bottom: 16,
    background: "#111827",
    color: "#fff",
    padding: "10px 14px",
    borderRadius: 8,
    boxShadow: "0 6px 16px rgba(0,0,0,0.25)",
    pointerEvents: "none",
    maxWidth: 360,
    fontSize: 14,
  };

  return <div style={baseStyle}>{current.message}</div>;
}
