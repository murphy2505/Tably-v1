import type { OrderDTO } from "../../api/pos/orders";

export function normalizeOrder(ord: OrderDTO): OrderDTO {
  return {
    ...ord,
    lines: Array.isArray(ord.lines) ? ord.lines : [],
    customer: ord.customer ?? null,
    table: ord.table ?? (ord as any).table ?? null,
  } as OrderDTO;
}

export function deriveOrderTitle(order: OrderDTO | null): string {
  if (!order) return "Bon";
  const label = (order.label || order.receiptLabel || order.draftLabel || "").trim();
  const tableName = (order as any)?.table?.name as string | undefined;
  if (label) return `Bon ${label}${tableName ? " • Tafel " + tableName : ""}`;
  if (tableName) return `Tafel ${tableName}`;
  // Fallback to type LOS when nothing else is set
  const type = (order.type || (order as any).orderType || "LOS") as string;
  return type === "LOS" ? "LOS" : type;
}

export type Chip = { key: string; label: string };

export function deriveOrderChips(order: OrderDTO | null): Chip[] {
  if (!order) return [];
  const chips: Chip[] = [];

  const type = (order.type || (order as any).orderType || null) as string | null;
  const source = (order.source || null) as string | null;
  const intent = (order.paymentIntent || null) as string | null;
  const customerName = order.customer?.name || order.customer?.phoneE164 || null;
  const tableName = (order as any)?.table?.name || null;

  if (type) chips.push({ key: "type", label: type });
  if (source) chips.push({ key: "source", label: source === "WEBSHOP" ? "Webshop" : source });
  if (intent) chips.push({ key: "paymentIntent", label: intent === "PAY_LATER" ? "\uD83D\uDCB3\u23F3 Later" : "\uD83D\uDCB3 Direct" });
  if (customerName) chips.push({ key: "customer", label: `\uD83D\uDC64 ${customerName}` });
  if (tableName) chips.push({ key: "table", label: `\uD83E\uDE91 ${tableName}` });

  return chips;
}
