export type ReceiptItem = { title: string; qty: number; priceCents: number };

export function formatReceiptLines(items: ReceiptItem[], width: number): string[] {
  const lines: string[] = [];
  for (const it of items) {
    const total = ((it.qty ?? 0) * (it.priceCents ?? 0)) / 100;
    const title = String(it.title ?? "");
    const qty = String(it.qty ?? 0);
    const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(total);
    lines.push(`${title}  ${qty}×  ${euro}`.slice(0, Math.max(0, width)));
  }
  return lines;
}

export function safeLines(lines: string[]): string[] {
  return (lines || []).map((l) => String(l));
}
