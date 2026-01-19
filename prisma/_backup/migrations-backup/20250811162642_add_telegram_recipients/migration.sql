-- CreateTable
CREATE TABLE "TelegramRecipient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "chatId" TEXT NOT NULL,
    "username" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "TelegramRecipient_chatId_key" ON "TelegramRecipient"("chatId");
