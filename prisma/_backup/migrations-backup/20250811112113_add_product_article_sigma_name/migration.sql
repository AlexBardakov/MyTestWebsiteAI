-- AlterTable
ALTER TABLE "Product" ADD COLUMN "article" TEXT;
ALTER TABLE "Product" ADD COLUMN "sigmaName" TEXT;

-- CreateIndex
CREATE INDEX "Product_article_idx" ON "Product"("article");

-- CreateIndex
CREATE INDEX "Product_sigmaName_idx" ON "Product"("sigmaName");
