// lib/orderTotals.ts
// Пересчёт итоговой суммы заказа без плавающей точки.
// Скидка (percent, 0..100) применяется только к сумме позиций, доставка без скидки.

export function calcOrderTotals({
  itemsSumRub,
  deliveryRub,
  discountPercent,
}: {
  itemsSumRub: number;      // сумма позиций (руб.)
  deliveryRub: number;      // доставка (руб.)
  discountPercent: number;  // 0..100
}) {
  const safe = (n: number) => Math.max(0, Math.floor(Number(n || 0)));
  const items = safe(itemsSumRub);
  const delivery = safe(deliveryRub);
  const dp = Math.min(100, Math.max(0, Math.floor(discountPercent || 0)));

  const discountRub = Math.floor(items * dp / 100);
  const itemsAfterDiscount = items - discountRub;

  const totalRub = itemsAfterDiscount + delivery;

  return {
    itemsRub: items,
    discountPercent: dp,
    discountRub,
    itemsAfterDiscount,
    deliveryRub: delivery,
    totalRub,
  };
}
