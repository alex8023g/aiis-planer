-- CreateTable
CREATE TABLE "SupplyInvoice" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "supplyId" UUID NOT NULL,
    "objectKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "uploadedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplyInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SupplyInvoice_supplyId_key" ON "SupplyInvoice"("supplyId");

-- CreateIndex
CREATE UNIQUE INDEX "SupplyInvoice_objectKey_key" ON "SupplyInvoice"("objectKey");

-- AddForeignKey
ALTER TABLE "SupplyInvoice" ADD CONSTRAINT "SupplyInvoice_supplyId_fkey" FOREIGN KEY ("supplyId") REFERENCES "Supply"("id") ON DELETE CASCADE ON UPDATE CASCADE;
