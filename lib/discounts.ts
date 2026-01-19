// lib/discounts.ts
// Скидка по суммарным оплаченным заказам (RUB) + список допустимых ролей.

export function discountByTotal(totalRub: number): number {
  if (totalRub >= 200_000) return 7;
  if (totalRub >= 100_000) return 5;
  if (totalRub >= 50_000)  return 3;
  return 0;
}

export const ROLE_OPTIONS = ["CUSTOMER","MANAGER","ADMIN"] as const;
export type Role = typeof ROLE_OPTIONS[number];
