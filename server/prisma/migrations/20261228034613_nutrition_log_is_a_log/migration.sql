/*
  Warnings:

  - You are about to drop the `NutritionPlan` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "NutritionPlan" DROP CONSTRAINT "NutritionPlan_userId_fkey";

-- DropIndex
DROP INDEX "NutritionLog_userId_idx";

-- AlterTable
ALTER TABLE "NutritionLog" ADD COLUMN     "carbsG" INTEGER,
ADD COLUMN     "fatG" INTEGER,
ADD COLUMN     "kcal" INTEGER,
ADD COLUMN     "portion" TEXT,
ADD COLUMN     "proteinG" INTEGER,
ADD COLUMN     "symptom" INTEGER;

-- DropTable
DROP TABLE "NutritionPlan";

-- CreateIndex
CREATE INDEX "NutritionLog_userId_loggedAt_idx" ON "NutritionLog"("userId", "loggedAt");
