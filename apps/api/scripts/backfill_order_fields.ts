import { prisma } from "../src/lib/prisma";

async function run() {
  console.log("[backfill] start");
  const tenants = await prisma.tenant.findMany({ select: { id: true } });
  for (const t of tenants) {
    const tenantId = t.id;
    console.log(`[backfill] tenant ${tenantId}`);
    // Backfill new fields with safe defaults where null
    const updatedType = await prisma.order.updateMany({ where: { tenantId, type: null as any }, data: { type: "LOS" as any } });
    const updatedSource = await prisma.order.updateMany({ where: { tenantId, source: null as any }, data: { source: "POS" as any } });
    const updatedPI = await prisma.order.updateMany({ where: { tenantId, paymentIntent: null as any }, data: { paymentIntent: "DIRECT" as any } });
    const updatedPS = await prisma.order.updateMany({ where: { tenantId, paymentStatus: null as any }, data: { paymentStatus: "UNPAID" as any } });
    console.log(`[backfill] counts`, { tenantId, typeUpdated: updatedType.count, sourceUpdated: updatedSource.count, paymentIntentUpdated: updatedPI.count, paymentStatusUpdated: updatedPS.count });
  }
  console.log("[backfill] done");
}

run().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
