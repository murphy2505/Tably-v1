export default function SettingsPersonnelPage() {
  return (
    <div className="settings-grid">
      <div className="settings-card">
        <div className="settings-card-header">
          <div className="settings-card-title">Personeel</div>
          <div className="settings-card-actions">
            <button className="btn" disabled>Nieuwe medewerker</button>
          </div>
        </div>
        <div className="settings-note">
          Beheer van medewerkers (rollen, inlog, rechten) komt hier.
          Voor nu is dit een placeholder.
        </div>
      </div>
    </div>
  );
}
