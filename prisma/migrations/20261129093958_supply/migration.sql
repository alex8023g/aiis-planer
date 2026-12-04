-- CreateEnum
CREATE TYPE "SupplyStatus" AS ENUM ('NOT_STARTED', 'INVOICE_REQUESTED', 'INVOICE_RECEIVED', 'INVOICE_PAYING', 'INVOICE_PAID', 'INVOICE_CANCELLED', 'EQUIPMENT_EN_ROUTE_TO_EPR', 'EQUIPMENT_RECEIVED_AT_EPR', 'EQUIPMENT_EN_ROUTE_TO_OBJECT', 'EQUIPMENT_RECEIVED_AT_OBJECT');

-- AlterTable
ALTER TABLE "PurchaseEquipmentItem" ADD COLUMN     "supplyId" TEXT;

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "officialName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supply" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "status" "SupplyStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supply_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "PurchaseEquipmentItem" ADD CONSTRAINT "PurchaseEquipmentItem_supplyId_fkey" FOREIGN KEY ("supplyId") REFERENCES "Supply"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supply" ADD CONSTRAINT "Supply_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;
