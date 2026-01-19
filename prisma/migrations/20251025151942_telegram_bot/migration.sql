/*
  Warnings:

  - You are about to drop the column `label` on the `TelegramRecipient` table. All the data in the column will be lost.
  - Added the required column `updatedAt` to the `TelegramRecipient` table without a default value. This is not possible if the table is not empty.

*/
-- CreateTable
CREATE TABLE "TelegramReminder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "dueAt" DATETIME NOT NULL,
    "sent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TelegramReminder_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_TelegramRecipient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "chatId" TEXT NOT NULL,
    "username" TEXT,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "allowOrders" BOOLEAN NOT NULL DEFAULT true,
    "customerId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TelegramRecipient_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_TelegramRecipient" ("chatId", "createdAt", "id") SELECT "chatId", "createdAt", "id" FROM "TelegramRecipient";
DROP TABLE "TelegramRecipient";
ALTER TABLE "new_TelegramRecipient" RENAME TO "TelegramRecipient";
CREATE UNIQUE INDEX "TelegramRecipient_chatId_key" ON "TelegramRecipient"("chatId");
CREATE UNIQUE INDEX "TelegramRecipient_customerId_key" ON "TelegramRecipient"("customerId");
CREATE INDEX "TelegramRecipient_username_idx" ON "TelegramRecipient"("username");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "TelegramReminder_dueAt_sent_idx" ON "TelegramReminder"("dueAt", "sent");
