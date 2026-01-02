import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiWebshopHostedStatus } from "../../api/payments/sumup";

export default function WebshopReturn() {
  const [params] = useSearchParams();
  const orderId = params.get("orderId");
  const navigate = useNavigate();
  const [status, setStatus] = useState<string>("PENDING");
  const [tries, setTries] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!orderId) return;
    const poll = async () => {
      try {
        const res = await apiWebshopHostedStatus(orderId);
        if (!alive) return;
        setStatus(res.status);
        if (res.paid) {
          setTimeout(() => navigate("/webshop/cart"), 800);
          return;
        }
        if (tries < 20) {
          setTimeout(() => setTries((t) => t + 1), 1500);
        } else {
          setError("Geen bevestiging ontvangen. Probeer opnieuw te betalen.");
        }
      } catch (e: any) {
        if (!alive) return;
        setError(e?.message || "Controle mislukt");
      }
    };
    poll();
    return () => { alive = false; };
  }, [orderId, tries]);

  if (!orderId) {
    return (
      <div className="page" style={{ padding: 16 }}>
        <div className="page-header"><div style={{ fontSize: 22, fontWeight: 900 }}>SumUp</div></div>
        <div className="page-scroll">Geen orderId in URL.</div>
      </div>
    );
  }

  return (
    <div className="page" style={{ padding: 16 }}>
      <div className="page-header"><div style={{ fontSize: 22, fontWeight: 900 }}>Betaling controleren…</div></div>
      <div className="page-scroll" style={{ display: "grid", gap: 12 }}>
        <div>Status: <strong>{status}</strong></div>
        {error && <div style={{ color: "#991b1b" }}>{error}</div>}
        <div>
          <button className="btn" onClick={() => navigate("/webshop/cart")}>Terug naar winkelwagen</button>
        </div>
      </div>
    </div>
  );
}
