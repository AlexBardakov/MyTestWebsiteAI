/*
  Warnings:

  - You are about to alter the column `price` on the `Product` table. The data in that column could be lost. The data in that column will be cast from `Int` to `Float`.
  - You are about to alter the column `remainder` on the `Product` table. The data in that column could be lost. The data in that column will be cast from `Int` to `Float`.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Product" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "price" REAL,
    "unit" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sigmaSku" TEXT,
    "sigmaName" TEXT,
    "isWeight" BOOLEAN NOT NULL DEFAULT false,
    "weightStep" INTEGER,
    "remainder" REAL DEFAULT 0,
    "image" TEXT,
    "description" TEXT,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Product" ("categoryId", "description", "displayOrder", "id", "image", "isActive", "isWeight", "name", "price", "remainder", "sigmaName", "sigmaSku", "weightStep") SELECT "categoryId", "description", "displayOrder", "id", "image", "isActive", "isWeight", "name", "price", "remainder", "sigmaName", "sigmaSku", "weightStep" FROM "Product";
DROP TABLE "Product";
ALTER TABLE "new_Product" RENAME TO "Product";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
