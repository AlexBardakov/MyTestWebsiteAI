/*
  Warnings:

  - You are about to drop the column `telegramChatId` on the `Customer` table. All the data in the column will be lost.
  - You are about to drop the column `telegramLinkedAt` on the `Customer` table. All the data in the column will be lost.
  - You are about to drop the column `telegramUserId` on the `Customer` table. All the data in the column will be lost.
  - You are about to drop the column `telegramUsername` on the `Customer` table. All the data in the column will be lost.
  - You are about to drop the column `address` on the `Order` table. All the data in the column will be lost.
  - You are about to drop the column `source` on the `SyncLog` table. All the data in the column will be lost.
  - You are about to drop the column `username` on the `TelegramRecipient` table. All the data in the column will be lost.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Customer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "passwordHash" TEXT NOT NULL,
    "mustSetPassword" BOOLEAN NOT NULL DEFAULT false,
    "role" TEXT NOT NULL DEFAULT 'CUSTOMER',
    "discountPercent" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Customer" ("createdAt", "discountPercent", "email", "id", "mustSetPassword", "name", "passwordHash", "phone", "role", "updatedAt") SELECT "createdAt", "discountPercent", "email", "id", "mustSetPassword", "name", "passwordHash", "phone", "role", "updatedAt" FROM "Customer";
DROP TABLE "Customer";
ALTER TABLE "new_Customer" RENAME TO "Customer";
CREATE UNIQUE INDEX "Customer_email_key" ON "Customer"("email");
CREATE UNIQUE INDEX "Customer_phone_key" ON "Customer"("phone");
CREATE TABLE "new_Order" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "customerId" TEXT,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "customerEmail" TEXT,
    "deliveryMethod" TEXT NOT NULL DEFAULT 'pickup',
    "deliveryAddress" TEXT,
    "comment" TEXT,
    "status" TEXT NOT NULL DEFAULT 'new',
    "totalRub" INTEGER NOT NULL,
    "deliveryRub" INTEGER NOT NULL DEFAULT 0,
    "paymentLink" TEXT,
    "cloudpaymentsId" TEXT,
    "paidAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Order" ("cloudpaymentsId", "comment", "createdAt", "customerEmail", "customerId", "customerName", "customerPhone", "deliveryAddress", "deliveryMethod", "deliveryRub", "id", "paidAt", "paymentLink", "status", "totalRub", "updatedAt", "userId") SELECT "cloudpaymentsId", "comment", "createdAt", "customerEmail", "customerId", "customerName", "customerPhone", "deliveryAddress", "deliveryMethod", "deliveryRub", "id", "paidAt", "paymentLink", "status", "totalRub", "updatedAt", "userId" FROM "Order";
DROP TABLE "Order";
ALTER TABLE "new_Order" RENAME TO "Order";
CREATE INDEX "Order_customerId_idx" ON "Order"("customerId");
CREATE TABLE "new_OrderItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "priceRub" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lineTotalRub" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_OrderItem" ("createdAt", "id", "lineTotalRub", "orderId", "priceRub", "productId", "productName", "quantity", "unit") SELECT "createdAt", "id", "lineTotalRub", "orderId", "priceRub", "productId", "productName", "quantity", "unit" FROM "OrderItem";
DROP TABLE "OrderItem";
ALTER TABLE "new_OrderItem" RENAME TO "OrderItem";
CREATE TABLE "new_SyncLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL,
    "message" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_SyncLog" ("createdAt", "id", "message", "status") SELECT "createdAt", "id", "message", "status" FROM "SyncLog";
DROP TABLE "SyncLog";
ALTER TABLE "new_SyncLog" RENAME TO "SyncLog";
CREATE TABLE "new_TelegramRecipient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "chatId" TEXT NOT NULL,
    "label" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_TelegramRecipient" ("chatId", "createdAt", "id") SELECT "chatId", "createdAt", "id" FROM "TelegramRecipient";
DROP TABLE "TelegramRecipient";
ALTER TABLE "new_TelegramRecipient" RENAME TO "TelegramRecipient";
CREATE UNIQUE INDEX "TelegramRecipient_chatId_key" ON "TelegramRecipient"("chatId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
