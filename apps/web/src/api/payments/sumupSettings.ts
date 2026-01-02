import http from "../../services/http";

export type SumupSettings = {
  accessToken?: string;
  merchantId?: string;
  defaultCurrency?: string; // e.g., EUR
  idealEnabled?: boolean;
};

export async function apiGetSumupSettings(): Promise<SumupSettings> {
  const res = await http.get<{ ok: boolean; sumup: SumupSettings }>("/payments/sumup/settings");
  return res.data.sumup || {};
}

export async function apiUpdateSumupSettings(input: Partial<SumupSettings>): Promise<SumupSettings> {
  const res = await http.put<{ ok: boolean; sumup: SumupSettings }>("/payments/sumup/settings", input);
  return res.data.sumup || {};
}

export async function apiStartSumupOAuth(): Promise<{ authorizeUrl: string }> {
  const res = await http.get<{ ok: boolean; authorizeUrl: string }>("/payments/sumup/oauth/start");
  return { authorizeUrl: res.data.authorizeUrl };
}

export async function apiTestSumupConnection(): Promise<{ ok: boolean; details?: any }> {
  const res = await http.get<{ ok: boolean; details?: any }>("/payments/sumup/test");
  return res.data;
}
