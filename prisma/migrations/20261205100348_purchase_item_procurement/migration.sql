-- Purchase items move from a project to a procurement.
-- An item that is in a supply takes the supply's procurement. Items without a
-- supply (or in a supply without a procurement) have no procurement to move to
-- and are deleted: the project link is the only thing that tied them anywhere.

-- AlterTable
ALTER TABLE "PurchaseEquipmentItem" ADD COLUMN "procurementId" UUID;

-- Backfill
UPDATE "PurchaseEquipmentItem" AS item
SET "procurementId" = supply."procurementId"
FROM "Supply" AS supply
WHERE supply."id" = item."supplyId";

DELETE FROM "PurchaseEquipmentItem" WHERE "procurementId" IS NULL;

ALTER TABLE "PurchaseEquipmentItem" ALTER COLUMN "procurementId" SET NOT NULL;

-- DropForeignKey
ALTER TABLE "PurchaseEquipmentItem" DROP CONSTRAINT "PurchaseEquipmentItem_projectId_fkey";

-- DropIndex
DROP INDEX "PurchaseEquipmentItem_projectId_idx";

-- AlterTable
ALTER TABLE "PurchaseEquipmentItem" DROP COLUMN "projectId";

-- CreateIndex
CREATE INDEX "PurchaseEquipmentItem_procurementId_idx" ON "PurchaseEquipmentItem"("procurementId");

-- AddForeignKey
ALTER TABLE "PurchaseEquipmentItem" ADD CONSTRAINT "PurchaseEquipmentItem_procurementId_fkey" FOREIGN KEY ("procurementId") REFERENCES "Procurement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
