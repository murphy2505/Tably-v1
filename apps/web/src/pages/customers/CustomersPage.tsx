import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import CustomerCardOverlay from "../../components/customers/CustomerCardOverlay";
import { apiSearchCustomers, apiCreateCustomer, type CustomerDTO } from "../../api/loyalty";

export default function CustomersPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [customers, setCustomers] = useState<CustomerDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState<{ name: string; phone: string; email: string }>({ name: "", phone: "", email: "" });
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerDTO | null>(null);
  const params = new URLSearchParams(location.search);
  const pickForOrder = params.get("pickForOrder") || null;
  const returnTo = params.get("returnTo") || "/pos";

  function displayKey(c: CustomerDTO): string {
    return (c.name || c.phoneE164 || c.email || c.id || "").toLowerCase();
  }

  function sortAlpha(arr: CustomerDTO[]): CustomerDTO[] {
    return [...arr].sort((a, b) => displayKey(a).localeCompare(displayKey(b), "nl", { sensitivity: "base" }));
  }

  async function doSearch(query?: string) {
    try {
      setLoading(true);
      setError(null);
      const term = typeof query === "string" ? query : q.trim();
      const resp = await apiSearchCustomers(term, 50);
      const list = sortAlpha(resp.customers || []);
      setCustomers(list);
    } catch (e) {
      setError("Zoeken mislukt");
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Initial list: fetch default customers and sort alphabetically
    doSearch("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return customers.filter((c) => {
      const name = (c.name || c.phoneE164 || c.email || c.id || "").toLowerCase();
      return !qq || name.includes(qq);
    });
  }, [customers, q]);

  return (
    <div className="page" style={{ padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Klanten</h1>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginLeft: "auto" }}>
          <Search size={16} />
          <input className="orders-search" placeholder="Zoek klant…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" onClick={() => doSearch()} disabled={loading || !q.trim()}>Zoek</button>
        </div>
      </div>
      {pickForOrder && (
        <div style={{ display: "grid", gap: 8, marginBottom: 12, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
          <div style={{ fontWeight: 800 }}>Kies klant voor bon</div>
          <div style={{ display: "flex", gap: 8 }}>
            <input className="orders-search" placeholder="Klant-ID of telefoon" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn" onClick={() => {
              const id = q.trim();
              if (!id) return;
              navigate(`${returnTo}?pickForOrder=${encodeURIComponent(pickForOrder)}&pickedCustomerId=${encodeURIComponent(id)}`, { replace: true });
            }}>Selecteer</button>
          </div>
          <div style={{ fontSize: 12, color: "#6b7280" }}>Of klik een bestaande op-naam bon hieronder om deze klant te kiezen.</div>
        </div>
      )}
      {error && <div style={{ color: "#991b1b", marginBottom: 8 }}>{error}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
        {/* LEFT: results */}
        <div style={{ display: "grid", gap: 8 }}>
          {loading && <p>Zoekresultaten laden…</p>}
          {filtered.map((c) => (
            <button
              key={c.id}
              className="order-row"
              onClick={() => {
                if (pickForOrder) {
                  navigate(`${returnTo}?pickForOrder=${encodeURIComponent(pickForOrder)}&pickedCustomerId=${encodeURIComponent(c.id)}`, { replace: true });
                } else {
                  setSelectedCustomer(c);
                  setOverlayOpen(true);
                }
              }}
            >
              <div className="order-row-title">{c.name || c.phoneE164 || c.email || c.id}</div>
              <div className="order-row-meta">Klant #{c.id.slice(-6)}</div>
            </button>
          ))}
          {!loading && filtered.length === 0 && (
            <div style={{ color: "#6b7280" }}>Geen klanten gevonden.</div>
          )}
        </div>

        {/* RIGHT: create */}
        <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ fontWeight: 800 }}>Nieuwe klant</div>
            {!creating && <button className="btn" onClick={() => setCreating(true)}>Toevoegen</button>}
          </div>
          {creating ? (
            <div className="settings-form" style={{ display: "grid", gap: 8 }}>
              <label>
                <span>Naam</span>
                <input value={createForm.name} onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))} />
              </label>
              <label>
                <span>Telefoon</span>
                <input value={createForm.phone} onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))} placeholder="06… of +31…" />
              </label>
              <label>
                <span>Email</span>
                <input value={createForm.email} onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))} />
              </label>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button className="btn" onClick={() => { setCreating(false); setCreateForm({ name: "", phone: "", email: "" }); }}>Annuleren</button>
                <button
                  className="btn primary"
                  disabled={!createForm.name.trim()}
                  onClick={async () => {
                    try {
                      setError(null);
                      const payload: any = { name: createForm.name.trim() };
                      const ph = createForm.phone.trim();
                      if (ph) {
                        const stripped = ph.replace(/[\s-]/g, "");
                        if (/^06\d{7}$/.test(stripped)) payload.phoneE164 = "+31" + stripped.slice(1);
                        else if (/^\+\d{6,}$/.test(stripped)) payload.phoneE164 = stripped;
                      }
                      const em = createForm.email.trim();
                      if (em) payload.email = em;
                      const created = await apiCreateCustomer(payload);
                      setCustomers((prev) => sortAlpha([created, ...prev]));
                      setCreating(false);
                      setCreateForm({ name: "", phone: "", email: "" });
                      if (pickForOrder) {
                        navigate(`${returnTo}?pickForOrder=${encodeURIComponent(pickForOrder)}&pickedCustomerId=${encodeURIComponent(created.id)}`, { replace: true });
                      }
                      // Refresh base list to reflect backend state
                      doSearch("");
                    } catch (e) {
                      setError("Aanmaken mislukt");
                    }
                  }}
                >Aanmaken</button>
              </div>
            </div>
          ) : (
            <div style={{ color: "#6b7280" }}>Voeg snel een klant toe met naam, telefoon en email.</div>
          )}
        </div>
      </div>

      <CustomerCardOverlay customer={selectedCustomer} open={overlayOpen} onClose={() => setOverlayOpen(false)} />
    </div>
  );
}
