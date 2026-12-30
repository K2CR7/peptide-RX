-- AlterTable
ALTER TABLE "NutritionLog" ADD COLUMN     "foodId" INTEGER,
ADD COLUMN     "grams" DOUBLE PRECISION,
ADD COLUMN     "mealGroup" TEXT,
ADD COLUMN     "nutrients" JSONB;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "nutrientReference" TEXT;

-- CreateTable
CREATE TABLE "Food" (
    "id" SERIAL NOT NULL,
    "source" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "barcode" TEXT,
    "nutrients" JSONB NOT NULL,
    "portions" JSONB NOT NULL,

    CONSTRAINT "Food_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Food_barcode_idx" ON "Food"("barcode");

-- CreateIndex
CREATE UNIQUE INDEX "Food_source_sourceId_key" ON "Food"("source", "sourceId");

-- AddForeignKey
ALTER TABLE "NutritionLog" ADD CONSTRAINT "NutritionLog_foodId_fkey" FOREIGN KEY ("foodId") REFERENCES "Food"("id") ON DELETE SET NULL ON UPDATE CASCADE;
