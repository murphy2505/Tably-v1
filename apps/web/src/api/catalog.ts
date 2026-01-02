import http from "../services/http";

export type ProductDTO = {
  id: string;
  name: string;
  priceCents?: number;
  visibility?: { pos?: boolean; webshop?: boolean };
};

export async function apiListProducts(): Promise<{ products: ProductDTO[] }> {
  const res = await http.get<{ products: ProductDTO[] }>("/core/catalog/products");
  return res.data;
}
