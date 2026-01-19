import Link from 'next/link';
import React, { useState } from 'react';
import { useCart } from './CartProvider';

export type Product = {
  id: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  priceRub: number;
  unit: 'kg' | 'pcs';
  remainder: number; // grams for kg, pieces for pcs
  isActive?: boolean | null;
  categoryId: string;
  avgPackWeightGrams?: number | null;
};

export default function ProductCard({ product }: { product: Product }) {
  const { addItem } = useCart();

  const isKg = product.unit === 'kg';
  const inStock = (product.remainder || 0) > 0;
  const lowStock =
    inStock &&
    ((isKg && product.remainder <= 200) || (!isKg && product.remainder <= 1));
  const avg = isKg ? Math.max(0, Math.round(product.avgPackWeightGrams || 0)) : 0;

  const [qty, setQty] = useState<number>(() => {
    if (isKg) return clampQty(200, product); // дефолт 200 г
    return Math.min(product.remainder, 1);
  });

  function clampQty(n: number, p: Product) {
    if (p.unit === 'kg') {
      const step = 50;
      const max = Math.max(0, p.remainder);
      const rounded = Math.round((n || 0) / step) * step;
      return Math.min(max, Math.max(0, rounded));
    }
    const max = Math.max(0, p.remainder);
    return Math.min(max, Math.max(0, Math.round(n || 0)));
  }

  function addToCart() {
    if (!inStock) return;
    addItem({
      productId: product.id,
      name: product.name,
      unit: product.unit,
      priceRub: product.priceRub,
      quantity: clampQty(qty, product),
    });
  }

  function btnClass() {
    if (!inStock)
      return 'bg-neutral-200 text-neutral-500 border border-neutral-300 cursor-not-allowed';
    if (lowStock)
      return 'bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200';
    return 'bg-yellow-400 text-black border border-yellow-500 hover:bg-yellow-500';
  }

  const btnLabel = !inStock ? 'Нет в наличии' : lowStock ? 'Может закончиться' : 'В корзину';
  const btnTextSize = lowStock ? 'text-xs' : 'text-sm'; // ниже обычного для «Может закончиться»
  return (
    <div
      className="
        group card h-full p-3 flex flex-col
        rounded-2xl border border-amber-100 bg-white
        shadow-sm hover:shadow-md hover:ring-1 hover:ring-amber-300 transition
      "
    >
      {/* Весь верх — кликабелен. Ставим flex-1, чтобы низ карточки фиксировался и все карточки выравнивались по высоте */}
      <div className="flex-1 flex flex-col">
        <Link href={`/product/${product.id}`} title="Нажмите меня" className="block">
          <div className="relative">
            <img
              src={product.imageUrl || '/no-image.svg'}
              alt={product.name}
              className="w-full h-56 object-cover rounded-xl border border-amber-100"
            />
            {/* Подсказка при наведении */}
            <div className="absolute top-2 left-2 text-[11px] px-2 py-0.5 rounded-full bg-amber-500/90 text-white opacity-0 group-hover:opacity-100 transition-opacity">
              Нажмите меня
            </div>
          </div>

          <div className="mt-2">
            <div className="font-medium leading-snug hover:underline text-neutral-900">
              {product.name}
            </div>
            {product.description && (
              <p className="text-sm text-neutral-600 line-clamp-2 hover:underline">
                {product.description}
              </p>
            )}
          </div>
        </Link>

        {/* Цена / остаток / средний кусочек */}
        <div className="mt-2 text-sm text-neutral-800">
          <div className="flex items-center justify-between">
            <span className="font-semibold">
              {product.priceRub} ₽ / {isKg ? 'кг' : 'шт'}
            </span>
            <span className="text-neutral-600">
              В наличии:{' '}
              {isKg ? `${(product.remainder / 1000).toFixed(2)} кг` : `${product.remainder} шт`}
            </span>
          </div>
          {isKg && avg > 0 && (
            <div className="text-xs text-neutral-500 mt-1">
              Средний кусочек ≈ {(avg / 1000).toFixed(2)} кг
            </div>
          )}
        </div>
      </div>

      {/* Нижняя панель фиксированной позиции (прижатая к низу карточки) */}
      <div className="mt-3 flex items-end gap-3">
        <div className="flex-1">
          <label className="text-xs text-amber-700">Количество ({isKg ? 'г' : 'шт.'})</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              className="border rounded px-3 py-2 w-full
                         border-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-amber-300"
              value={qty}
              onChange={(e) => setQty(clampQty(Number(e.target.value || 0), product))}
              min={0}
              step={isKg ? 50 : 1}
            />
            <span className="text-sm text-neutral-600 whitespace-nowrap">
              {isKg ? 'г' : 'шт.'}
            </span>
          </div>
        </div>

        <div className="shrink-0">
          <button
            className={`px-4 py-2 rounded-xl shadow-sm whitespace-nowrap ${btnTextSize} ${btnClass()}`}
            disabled={!inStock}
            onClick={addToCart}
            title={!inStock ? 'Нет в наличии' : lowStock ? 'Осталось совсем немного' : 'Добавить в корзину'}
          >
            {btnLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
