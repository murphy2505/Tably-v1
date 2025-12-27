-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('LOS', 'AFHAAL', 'TER_PLAATSE', 'DELIVERY', 'ONLINE');

-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('POS', 'PHONE', 'WEB', 'QR', 'KIOSK');

-- CreateEnum
CREATE TYPE "PaymentIntent" AS ENUM ('DIRECT', 'PAY_LATER', 'INVOICE', 'DEPOSIT');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PAID');

-- AlterTable
ALTER TABLE "Floorplan" ADD COLUMN     "data" JSONB,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "label" TEXT,
ADD COLUMN     "paymentIntent" "PaymentIntent",
ADD COLUMN     "paymentStatus" "PaymentStatus",
ADD COLUMN     "source" "OrderSource",
ADD COLUMN     "type" "OrderType";
