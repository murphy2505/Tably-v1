import http from "../../services/http";

export type LoyaltyCustomerDTO = {
  id: string;
  name?: string | null;
  phoneE164?: string | null;
  email?: string | null;
  note?: string | null;
};

export async function apiSearchCustomers(query: string, take: number = 20): Promise<{ customers: LoyaltyCustomerDTO[] }> {
  const q = encodeURIComponent(query);
  const t = encodeURIComponent(String(take));
  const res = await http.get<{ customers: LoyaltyCustomerDTO[] }>(`/api/loyalty/customers?query=${q}&take=${t}`);
  return res.data;
}

export async function apiCreateCustomer(payload: Partial<{ name: string; phoneE164: string; email: string; note: string }>): Promise<LoyaltyCustomerDTO> {
  const res = await http.post<{ customer: LoyaltyCustomerDTO }>(`/api/loyalty/customers`, payload);
  return res.data.customer;
}

export async function apiGetCustomer(id: string): Promise<LoyaltyCustomerDTO | null> {
  try {
    const res = await http.get<{ customer: LoyaltyCustomerDTO }>(`/api/loyalty/customers/${id}`);
    return res.data.customer;
  } catch {
    return null;
  }
}
