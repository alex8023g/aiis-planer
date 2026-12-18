-- CreateTable
CREATE TABLE "warehouse" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "sourceNo" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "quantityRaw" TEXT NOT NULL,
    "quantity" DECIMAL(65,30),
    "unit" TEXT,
    "inRepair" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_sourceNo_key" ON "warehouse"("sourceNo");
