-- CreateTable
CREATE TABLE "DeliveryReceipt" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "supplyId" UUID NOT NULL,
    "objectKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "uploadedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryReceipt_objectKey_key" ON "DeliveryReceipt"("objectKey");

-- CreateIndex
CREATE INDEX "DeliveryReceipt_supplyId_idx" ON "DeliveryReceipt"("supplyId");

-- AddForeignKey
ALTER TABLE "DeliveryReceipt" ADD CONSTRAINT "DeliveryReceipt_supplyId_fkey" FOREIGN KEY ("supplyId") REFERENCES "Supply"("id") ON DELETE CASCADE ON UPDATE CASCADE;
