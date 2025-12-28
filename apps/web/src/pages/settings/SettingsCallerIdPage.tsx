import { useState } from "react";

export default function SettingsCallerIdPage() {
  const [enabled, setEnabled] = useState(false);
  const [note] = useState<string | null>(null);

  return (
    <div className="settings-grid">
      {note && <div className="toast-fixed">{note}</div>}
      <div className="settings-card">
        <div className="settings-card-header">
          <div className="settings-card-title">Caller ID</div>
        </div>
        <div className="settings-form" style={{ gridTemplateColumns: "1fr" }}>
          <label className="toggle-row">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <span>
              Caller ID koppeling inschakelen
              <div className="field-help">Toont inkomende telefoonnummers en zoekt automatisch bij Klanten.</div>
            </span>
          </label>
          <div className="settings-note">Integratie-configuratie komt hier (provider, API sleutel, filtering).</div>
        </div>
      </div>
    </div>
  );
}
