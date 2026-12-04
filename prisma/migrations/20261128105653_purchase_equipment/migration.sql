-- CreateTable
CREATE TABLE "PurchaseEquipmentItem" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kindId" TEXT NOT NULL,
    "modelId" TEXT,
    "quantity" INTEGER,
    "note" TEXT,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseEquipmentItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PurchaseEquipmentItem_projectId_idx" ON "PurchaseEquipmentItem"("projectId");

-- CreateIndex
CREATE INDEX "PurchaseEquipmentItem_kindId_idx" ON "PurchaseEquipmentItem"("kindId");

-- CreateIndex
CREATE INDEX "PurchaseEquipmentItem_modelId_idx" ON "PurchaseEquipmentItem"("modelId");

-- AddForeignKey
ALTER TABLE "PurchaseEquipmentItem" ADD CONSTRAINT "PurchaseEquipmentItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseEquipmentItem" ADD CONSTRAINT "PurchaseEquipmentItem_kindId_fkey" FOREIGN KEY ("kindId") REFERENCES "EquipmentKind"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseEquipmentItem" ADD CONSTRAINT "PurchaseEquipmentItem_modelId_kindId_fkey" FOREIGN KEY ("modelId", "kindId") REFERENCES "EquipmentModel"("id", "kindId") ON DELETE RESTRICT ON UPDATE CASCADE;
