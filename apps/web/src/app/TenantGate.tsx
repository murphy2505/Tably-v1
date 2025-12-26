// @ts-nocheck
import * as React from "react";

function getTenantSafe(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const ls = window.localStorage;
    const t = ls.getItem("tenantId") || ls.getItem("x-tenant-id") || ls.getItem("DEFAULT_TENANT") || null;
    return t;
  } catch {
    return null;
  }
}

function setTenantSafe(id: string): void {
  try {
    if (typeof window === "undefined") return;
    const v = (id || "").trim();
    if (!v) return;
    const ls = window.localStorage;
    ls.setItem("tenantId", v);
    ls.setItem("x-tenant-id", v);
    // DEFAULT_TENANT optional fallback
    if (!(ls.getItem("DEFAULT_TENANT") || "")) ls.setItem("DEFAULT_TENANT", v);
  } catch {}
}

export default function TenantGate({ children }: { children: React.ReactNode }) {
  const [tenant, setTenant] = React.useState<string | null>(null);
  const [checking, setChecking] = React.useState(true);
  const [input, setInput] = React.useState<string>("");
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    const t = getTenantSafe();
    setTenant(t);
    setInput(t || "cafetaria-centrum");
    setChecking(false);
    // Safe auto-focus
    try {
      if (!t && inputRef.current) inputRef.current.focus();
    } catch {}
  }, []);

  function saveTenant(value: string) {
    setTenantSafe(value || "cafetaria-centrum");
    setTenant(getTenantSafe());
  }

  function resetTenant() {
    try {
      const ls = window.localStorage;
      ls.removeItem("tenantId");
      ls.removeItem("x-tenant-id");
      ls.removeItem("DEFAULT_TENANT");
    } catch {}
    setTenant(null);
    setInput("cafetaria-centrum");
    try { if (inputRef.current) inputRef.current.focus(); } catch {}
  }

  if (checking) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: "100vh", background: "#f9fafb" }}>
        <div style={{ color: "#374151" }}>Controleren…</div>
      </div>
    );
  }

  if (!tenant) {
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: "100vh", background: "#f9fafb", padding: 16 }}>
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 20, width: 420 }}>
          <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>Tenant vereist</div>
          <div style={{ color: "#6b7280", marginBottom: 12 }}>
            Stel eerst een tenant-id in om POS te gebruiken.
          </div>
          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 13, color: "#374151" }}>Tenant-id</span>
            <input
              className="orders-search"
              placeholder="bijv. cafetaria-centrum"
              value={input}
              ref={inputRef}
              onChange={(e) => setInput(e.target.value)}
            />
          </label>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button className="btn" onClick={() => saveTenant(input || "cafetaria-centrum")}>Opslaan</button>
            {(import.meta as any).env?.DEV && (
              <button className="btn" onClick={resetTenant}>Reset tenant (DEV)</button>
            )}
          </div>
          {(import.meta as any).env?.DEV && (
            <div style={{ marginTop: 8, fontSize: 12, color: "#6b7280" }}>
              Default: cafetaria-centrum
            </div>
          )}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
