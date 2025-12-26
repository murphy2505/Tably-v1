export function openEscposNetworkPrinter() {
  const printer = {
    align: (_: string) => {},
    style: (_: string) => {},
    size: (_w: number, _h: number) => {},
    text: (_: string) => {},
    drawLine: () => {},
    close: () => {},
  } as any;
  const device = {
    open: (cb: (err?: any) => void) => cb(),
  } as any;
  return { device, printer, ip: "127.0.0.1", port: 9100 };
}

export function safeCut(_printer: any) {
  // no-op stub
}
