import { prisma } from "../src/lib/prisma";

async function makeOrder(data: any) {
  const order = await prisma.order.create({ data, include: { lines: true } });
  return order;
}

function cents(n: number) {
  return Math.round(n * 100);
}

async function main() {
  const tenantId = process.env.DEFAULT_TENANT_ID || "cafetaria-centrum";
  const now = new Date();

  // Helper times
  const minutes = (m: number) => new Date(now.getTime() + m * 60000);

  // SENT — Webshop, planned pickup in 45m
  await makeOrder({
    tenantId,
    status: "SENT",
    source: "WEB",
    type: "AFHAAL",
    pickupAt: minutes(45),
    sentAt: now,
    lines: {
      create: [
        { tenantId, title: "Friet groot", qty: 2, priceCents: cents(3.5) },
        { tenantId, title: "Frikandel", qty: 1, priceCents: cents(2.5) },
      ],
    },
  });

  // IN_PREP — Afhaal, no pickup time
  await makeOrder({
    tenantId,
    status: "IN_PREP",
    source: "POS",
    type: "AFHAAL",
    sentAt: minutes(-10),
    inPrepAt: minutes(-5),
    lines: {
      create: [
        { tenantId, title: "Kapsalon kip", qty: 1, priceCents: cents(9.0) },
        { tenantId, title: "Cola", qty: 1, priceCents: cents(2.8) },
      ],
    },
  });

  // READY — Balie/POS, made 5m ago
  await makeOrder({
    tenantId,
    status: "READY",
    source: "POS",
    type: "TER_PLAATSE",
    sentAt: minutes(-20),
    inPrepAt: minutes(-15),
    readyAt: minutes(-5),
    lines: {
      create: [
        { tenantId, title: "Kroket", qty: 3, priceCents: cents(2.2) },
        { tenantId, title: "Fanta", qty: 2, priceCents: cents(2.8) },
      ],
    },
  });

  // SENT — Webshop, planned pickup in 15m
  await makeOrder({
    tenantId,
    status: "SENT",
    source: "WEB",
    type: "AFHAAL",
    pickupAt: minutes(15),
    sentAt: now,
    lines: {
      create: [
        { tenantId, title: "Burger", qty: 1, priceCents: cents(7.5) },
        { tenantId, title: "Friet", qty: 1, priceCents: cents(3.0) },
      ],
    },
  });

  console.log("Created KDS demo orders for", tenantId);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
