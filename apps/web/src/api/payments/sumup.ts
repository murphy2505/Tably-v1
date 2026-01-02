import http from "../../services/http";

export async function apiCreateSumupCheckout(orderId: string): Promise<{ providerCheckoutId: string; status: string; checkoutUrl?: string }> {
  const res = await http.post<{ ok: boolean; provider: string; providerCheckoutId: string; status: string; checkoutUrl?: string }>("/payments/sumup/checkout", { orderId });
  return { providerCheckoutId: res.data.providerCheckoutId, status: res.data.status, checkoutUrl: res.data.checkoutUrl };
}

export async function apiPollSumupCheckout(providerCheckoutId: string): Promise<{ providerCheckoutId: string; status: string }> {
  const res = await http.get<{ providerCheckoutId: string; status: string }>(`/payments/sumup/checkout/${encodeURIComponent(providerCheckoutId)}`);
  return res.data;
}

// Webshop hosted start + status
export async function apiWebshopStartHosted(orderId: string): Promise<{ redirectUrl: string; attemptId: string }> {
  const res = await http.post<{ redirectUrl: string; attemptId: string }>(`/payments/sumup/shop/start`, { orderId });
  return res.data;
}

export async function apiWebshopHostedStatus(orderId: string): Promise<{ status: string; paid: boolean; attempt: any }> {
  const res = await http.get<{ status: string; paid: boolean; attempt: any }>(`/payments/sumup/shop/status/${encodeURIComponent(orderId)}`);
  return res.data;
}

// POS Solo
export async function apiListSoloReaders(): Promise<{ readers: Array<{ id: string; label: string; readerId: string; status?: string }> }> {
  // Canonical core route; axios base '/api' yields '/api/core/payments/sumup/readers', which Vite rewrites to '/core/payments/sumup/readers'
  const res = await http.get<{ readers: any[] }>(`/core/payments/sumup/readers`);
  return { readers: res.data.readers };
}

export async function apiPairSoloReader(pairingCode: string, label: string): Promise<{ reader: any }> {
  const res = await http.post<{ reader: any }>(`/payments/sumup/core/readers/pair`, { pairingCode, label });
  return res.data;
}

export async function apiStartSoloPayment(orderId: string, readerId: string): Promise<{ attemptId: string; clientTransactionId: string }> {
  const res = await http.post<{ attemptId: string; clientTransactionId: string }>(`/payments/sumup/core/solo/start`, { orderId, readerId });
  return res.data;
}

export async function apiPollSoloPayment(attemptId: string): Promise<{ status: string; attempt: any }> {
  const params = new URLSearchParams({ attemptId });
  const res = await http.get<{ status: string; attempt: any }>(`/payments/sumup/core/solo/status?${params.toString()}`);
  return res.data;
}
