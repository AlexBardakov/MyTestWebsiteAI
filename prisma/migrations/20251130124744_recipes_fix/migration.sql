/*
  Warnings:

  - The primary key for the `RecipeProduct` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The required column `id` was added to the `RecipeProduct` table with a prisma-level default value. This is not possible if the table is not empty. Please add this column as optional, then populate it before making it required.

*/
-- AlterTable
ALTER TABLE "Recipe" ADD COLUMN "previewImageUrl" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_RecipeProduct" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "recipeId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    CONSTRAINT "RecipeProduct_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RecipeProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_RecipeProduct" ("productId", "recipeId") SELECT "productId", "recipeId" FROM "RecipeProduct";
DROP TABLE "RecipeProduct";
ALTER TABLE "new_RecipeProduct" RENAME TO "RecipeProduct";
CREATE INDEX "RecipeProduct_productId_idx" ON "RecipeProduct"("productId");
CREATE UNIQUE INDEX "RecipeProduct_recipeId_productId_key" ON "RecipeProduct"("recipeId", "productId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
