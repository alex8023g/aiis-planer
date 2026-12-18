-- AlterTable
-- Полное наименование сначала совпадает с наименованием из книги.
ALTER TABLE "warehouse" ADD COLUMN "fullName" TEXT;
UPDATE "warehouse" SET "fullName" = "name";
ALTER TABLE "warehouse" ALTER COLUMN "fullName" SET NOT NULL;
