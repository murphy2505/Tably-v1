-- CreateEnum
CREATE TYPE "PlanningBlockKind" AS ENUM ('CLOSED', 'NO_PICKUP', 'NO_WEBSHOP', 'CAPACITY_LIMIT');

-- CreateTable
CREATE TABLE "PlanningBlock" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "kind" "PlanningBlockKind" NOT NULL,
    "capacityLimit" INTEGER,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanningBlock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanningBlock_tenantId_startAt_idx" ON "PlanningBlock"("tenantId", "startAt");

-- CreateIndex
CREATE INDEX "PlanningBlock_tenantId_endAt_idx" ON "PlanningBlock"("tenantId", "endAt");

-- AddForeignKey
ALTER TABLE "PlanningBlock" ADD CONSTRAINT "PlanningBlock_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
