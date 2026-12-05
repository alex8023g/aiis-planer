-- AlterTable
ALTER TABLE "Supply" ADD COLUMN     "procurementId" UUID;

-- CreateIndex
CREATE INDEX "Supply_procurementId_idx" ON "Supply"("procurementId");

-- AddForeignKey
ALTER TABLE "Supply" ADD CONSTRAINT "Supply_procurementId_fkey" FOREIGN KEY ("procurementId") REFERENCES "Procurement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- DropForeignKey
ALTER TABLE "Supply" DROP CONSTRAINT "Supply_supplierId_fkey";

-- AddForeignKey
ALTER TABLE "Supply" ADD CONSTRAINT "Supply_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
