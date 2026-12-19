-- AlterTable
-- Строки, что уже есть, получают «Прочее»; их настоящую категорию проставляет сид.
ALTER TABLE "warehouse" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'Прочее';
ALTER TABLE "warehouse" ALTER COLUMN "category" DROP DEFAULT;
