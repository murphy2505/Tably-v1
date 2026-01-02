import { useEffect, useRef, useState } from "react";
import { apiGetSumupSettings, apiUpdateSumupSettings, apiStartSumupOAuth, apiTestSumupConnection, type SumupSettings } from "../../api/payments/sumupSettings";
import { apiListSoloReaders, apiPairSoloReader } from "../../api/payments/sumup";

export default function SumUpSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [form, setForm] = useState<SumupSettings>({ defaultCurrency: "EUR", idealEnabled: true });
  const [connected, setConnected] = useState<boolean>(false);
  const [readers, setReaders] = useState<Array<{ id: string; label: string; readerId: string; status?: string }>>([]);
  const [readersError, setReadersError] = useState<string | null>(null);
  const [readersLoading, setReadersLoading] = useState(false);
  const [pairOpen, setPairOpen] = useState(false);
  const [pairCodePrefix, setPairCodePrefix] = useState("");
  const [pairCodeSuffix, setPairCodeSuffix] = useState("");
  const [pairLabel, setPairLabel] = useState("");
  const [pairing, setPairing] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);
  const suffixRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const s = await apiGetSumupSettings();
        if (!alive) return;
        setForm({ defaultCurrency: "EUR", idealEnabled: true, ...s });
        setConnected(!!s.accessToken);
        // If redirected from OAuth, or token present, test connection to confirm
        const url = new URL(window.location.href);
        const hasConnectedFlag = url.searchParams.get("connected") === "1";
        if (hasConnectedFlag || s.accessToken) {
          try {
            const res = await apiTestSumupConnection();
            setConnected(res.ok);
          } catch {}
        }
        // Load readers if connected
        if (connected || s.accessToken) {
          await loadReaders();
        } else {
          setReaders([]);
        }
      } catch (e: any) {
        setError(e?.message || "Kon SumUp instellingen niet laden");
      } finally {
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  async function loadReaders() {
    try {
      setReadersLoading(true);
      setReadersError(null);
      const res = await apiListSoloReaders();
      setReaders(res.readers || []);
      setReadersError(null);
    } catch (e: any) {
      setReaders([]);
      const data = e?.response?.data || e?.response || null;
      const msg = data?.message || data?.error?.message || e?.message || "Readers laden mislukt";
      const details = data?.details || data?.error?.details;
      const isDev = typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)/.test(window.location.hostname);
      if (isDev) setReadersError([msg, details && typeof details === "string" ? details : ""].filter(Boolean).join(" — "));
    } finally {
      setReadersLoading(false);
    }
  }

  function set<K extends keyof SumupSettings>(key: K, value: SumupSettings[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save() {
    try {
      setError(null);
      const updated = await apiUpdateSumupSettings(form);
      setForm((f) => ({ ...f, ...updated }));
      setSaved("Opgeslagen");
      setTimeout(() => setSaved(null), 2000);
    } catch (e: any) {
      setError(e?.message || "Opslaan mislukt");
    }
  }

  async function startOAuth() {
    try {
      setError(null);
      const { authorizeUrl } = await apiStartSumupOAuth();
      window.location.href = authorizeUrl;
    } catch (e: any) {
      setError(e?.message || "SumUp login starten mislukt");
    }
  }

  async function testConnection() {
    try {
      setError(null);
      const res = await apiTestSumupConnection();
      if (res.ok) {
        setSaved("Verbinding OK");
        setTimeout(() => setSaved(null), 2000);
      } else {
        setError("Verbinding mislukt");
      }
    } catch (e: any) {
      setError(e?.message || "Verbinding testen mislukt");
    }
  }

  async function disconnect() {
    try {
      setError(null);
      const updated = await apiUpdateSumupSettings({ accessToken: undefined });
      setForm((f) => ({ ...f, ...updated, accessToken: undefined }));
      setConnected(false);
      setSaved("Verbinding verwijderd");
      setTimeout(() => setSaved(null), 2000);
    } catch (e: any) {
      setError(e?.message || "Verbinding verbreken mislukt");
    }
  }

  async function pairReader() {
    const prefix = pairCodePrefix.replace(/\D/g, "");
    const suffix = pairCodeSuffix.replace(/\D/g, "");
    const codeCombined = (prefix + suffix).trim();
    if (!suffix) {
      setPairError("Vul minimaal de laatste 3 cijfers in.");
      suffixRef.current?.focus();
      return;
    }
    if (suffix.length === 3 && prefix.length === 0) {
      setPairError("Vul ook de eerste 3 cijfers in (XXX-" + suffix + ")");
      return;
    }
    if (codeCombined.length !== 6) {
      setPairError("Ongeldige code — verwacht 6 cijfers, bijv. 123-456.");
      return;
    }
    if (!pairLabel) {
      setPairError("Naam/locatie is verplicht");
      return;
    }
    try {
      setPairError(null);
      setPairing(true);
      await apiPairSoloReader(codeCombined, pairLabel.trim());
      setPairOpen(false);
      setPairCodePrefix("");
      setPairCodeSuffix("");
      setPairLabel("");
      await loadReaders();
      setSaved("Terminal gekoppeld");
      setTimeout(() => setSaved(null), 2000);
    } catch (e: any) {
      const respErr = e?.response?.data?.error;
      if (respErr?.message === "MERCHANT_CODE_REQUIRED") {
        setPairError("Vul je merchant code in bij Instellingen → SumUp.");
      } else if (respErr?.message === "SUMUP_API_ERROR") {
        const code = respErr?.code || "?";
        setPairError(`SumUp fout (${code}). Controleer de code op de terminal en probeer opnieuw.`);
      } else {
        setPairError(e?.message || "Koppelen mislukt");
      }
    } finally {
      setPairing(false);
    }
  }

  return (
    <div className="page settings-page">
      {saved && (
        <div style={{ position: "fixed", right: 16, bottom: 16, background: "#111827", color: "white", padding: "10px 14px", borderRadius: 8, boxShadow: "0 6px 16px rgba(0,0,0,0.25)", zIndex: 1001 }}>
          {saved}
        </div>
      )}
      <div className="settings-grid">
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-title">SumUp</div>
          </div>
          {loading && <div className="settings-note">Laden…</div>}
          {error && <div className="settings-error">{error}</div>}
          {!loading && !error && (
            <div className="settings-form" style={{ gridTemplateColumns: "1fr" }}>
              <div className="settings-input" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Status</span>
                <span className={`chip ${connected ? "chip-success" : "chip"}`}>{connected ? "Verbonden" : "Niet verbonden"}</span>
              </div>
              <label className="settings-input">
                <span>Merchant code</span>
                <input type="text" value={(form as any).merchantCode || ""} onChange={(e) => set("merchantCode" as any, e.target.value)} placeholder="p.e. 123ABC" />
              </label>
              <label className="settings-input">
                <span>Access Token</span>
                <input type="password" value={form.accessToken || ""} onChange={(e) => set("accessToken", e.target.value)} placeholder="Bearer token" />
              </label>
              <label className="settings-input">
                <span>Standaard valuta</span>
                <select value={form.defaultCurrency || "EUR"} onChange={(e) => set("defaultCurrency", e.target.value)}>
                  <option value="EUR">EUR</option>
                </select>
              </label>
              <label className="settings-input">
                <span>iDEAL inschakelen</span>
                <input type="checkbox" checked={!!form.idealEnabled} onChange={(e) => set("idealEnabled", e.target.checked)} />
              </label>
              <div className="settings-note">Voer je SumUp toegangstoken in. Voor productie raden we OAuth aan; voorlopig is handmatige invoer voldoende voor testen. iDEAL beschikbaarheid is afhankelijk van SumUp account/regio.</div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" onClick={startOAuth}>Inloggen met SumUp</button>
                {connected && <button className="btn" onClick={disconnect}>Verbinding verbreken</button>}
                <button className="btn" onClick={testConnection}>Test verbinding</button>
                <button className="btn primary" onClick={save}>Opslaan</button>
              </div>
            </div>
          )}
        </div>

        {/* Solo terminals */}
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-title">SumUp Solo terminals</div>
          </div>
          {!connected ? (
            <div className="settings-note">Koppel eerst je SumUp account om terminals te beheren.</div>
          ) : (
            <div className="settings-form" style={{ gridTemplateColumns: "1fr" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div className="settings-input" style={{ margin: 0 }}>
                  <span>Aantal terminals</span>
                  <span className="chip">{readersLoading ? "Laden…" : readers.length}</span>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn" onClick={loadReaders} disabled={readersLoading}>{readersLoading ? "Ververs…" : "Verversen"}</button>
                  <button className="btn primary" onClick={() => {
                    setPairOpen((v) => !v);
                    setTimeout(() => suffixRef.current?.focus(), 0);
                  }}>{pairOpen ? "Annuleer" : "Solo koppelen"}</button>
                </div>
              </div>

              {pairOpen && (
                <div className="card" style={{ display: "grid", gap: 8 }}>
                  {pairError && <div className="settings-error">{pairError}</div>}
                  <div className="settings-input">
                    <span>Pairing code</span>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <input value={pairCodePrefix} onChange={(e) => setPairCodePrefix(e.target.value)} placeholder="123" style={{ width: 80 }} inputMode="numeric" />
                      <div>–</div>
                      <input ref={suffixRef} value={pairCodeSuffix} onChange={(e) => setPairCodeSuffix(e.target.value)} placeholder="456" style={{ width: 80 }} inputMode="numeric" />
                    </div>
                  </div>
                  <label className="settings-input">
                    <span>Naam/locatie</span>
                    <input value={pairLabel} onChange={(e) => setPairLabel(e.target.value)} placeholder="Bar, Balie, Keuken" />
                  </label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="btn" onClick={() => setPairOpen(false)}>Annuleer</button>
                    <button className="btn primary" onClick={pairReader} disabled={pairing}>{pairing ? "Koppelen…" : "Koppelen"}</button>
                  </div>
                  <div className="settings-note">Vul de 6-cijferige code in zoals op de Solo (bijv. 123-456). Je kunt beginnen met de laatste 3 cijfers.</div>
                </div>
              )}

              <div className="card" style={{ display: "grid", gap: 6 }}>
                {readers.length === 0 ? (
                  <div>
                    <div style={{ color: "#6b7280" }}>Geen terminals gevonden.</div>
                    {readersError && (
                      <div className="settings-note" style={{ color: "#ef4444", whiteSpace: "pre-wrap", marginTop: 6 }}>
                        {readersError}
                      </div>
                    )}
                  </div>
                ) : (
                  readers.map((r) => (
                    <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <div style={{ fontWeight: 700 }}>{r.label || "Terminal"}</div>
                        <div style={{ fontSize: 12, color: "#6b7280" }}>{r.readerId}</div>
                      </div>
                      <div className={`chip ${r.status === "ONLINE" ? "chip-success" : ""}`}>{r.status || "ONBEKEND"}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
