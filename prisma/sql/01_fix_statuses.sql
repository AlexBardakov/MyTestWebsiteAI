-- Приведение статусов к нижнему регистру
UPDATE "Order" SET status = LOWER(status) WHERE status IS NOT NULL;

-- Сопоставление legacy-значений к единому словарю:
-- new, picking, awaiting_payment, paid, completed, cancelled
UPDATE "Order" SET status = 'awaiting_payment' WHERE status IN ('awaiting_payment','pending','confirmed');
UPDATE "Order" SET status = 'completed'         WHERE status IN ('completed','ready','done');
UPDATE "Order" SET status = 'cancelled'         WHERE status IN ('cancelled','canceled');
UPDATE "Order" SET status = 'new'               WHERE status IN ('new','created');

-- Если где-то остались значения вне словаря — сбросим в 'new'
UPDATE "Order" SET status = 'new'
WHERE status NOT IN ('new','picking','awaiting_payment','paid','completed','cancelled');

-- Категория + сортировка по позициям
CREATE INDEX IF NOT EXISTS "Product_categoryId_displayOrder_idx"
  ON "Product"("categoryId","displayOrder");

-- Для быстрого получения позиций заказа
CREATE INDEX IF NOT EXISTS "OrderItem_orderId_idx"
  ON "OrderItem"("orderId");