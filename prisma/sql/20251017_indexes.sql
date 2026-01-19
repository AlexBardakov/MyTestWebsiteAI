-- Категория + сортировка по позициям
CREATE INDEX IF NOT EXISTS "Product_categoryId_displayOrder_idx"
  ON "Product"("categoryId","displayOrder");

-- Для быстрого получения позиций заказа
CREATE INDEX IF NOT EXISTS "OrderItem_orderId_idx"
  ON "OrderItem"("orderId");