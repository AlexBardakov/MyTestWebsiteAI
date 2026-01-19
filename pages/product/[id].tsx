// pages/product/[id].tsx
import Head from 'next/head';
import Link from 'next/link';
import { GetServerSideProps } from 'next';
import React, { useRef, useState } from 'react';
import prisma from '../../lib/prisma';
import { useCart } from '../../components/CartProvider';

type Product = {
  id: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  priceRub: number;
  unit: 'kg' | 'pcs';
  remainder: number;
  avgPackWeightGrams?: number | null;
  categoryId: string;
  isActive?: boolean | null;
};

type Props = { product: Product; related: Product[] };

export default function ProductPage({ product, related }: Props) {
  const { addItem } = useCart();
  const isKg = product.unit === 'kg';
  const step = isKg ? 50 : 1;
  const inStock = product.remainder > 0;
  const avg = isKg ? Math.max(0, Math.round(product.avgPackWeightGrams || 0)) : 0;

  // Числовое значение для корзины
  const [qty, setQty] = useState<number>(() =>
    isKg ? clamp(200) : Math.min(1, product.remainder)
  );
  // Текстовый буфер ввода — позволяет печатать «как есть», без автоокругления на каждую цифру
  const [qtyInput, setQtyInput] = useState<string>(() => String(qty));

  const inputRef = useRef<HTMLInputElement | null>(null);

  function clamp(n: number) {
    if (isKg) {
      const max = Math.max(0, product.remainder);
      const rounded = Math.round((n || 0) / step) * step;
      return Math.min(max, Math.max(0, rounded));
    }
    const max = Math.max(0, product.remainder);
    return Math.min(max, Math.max(0, Math.round(n || 0)));
  }

  function commitQty(from: 'blur' | 'enter' | 'arrow' = 'blur') {
    // Парсим буфер, убираем лидирующие нули, приводим к шагу
    const parsed = parseInt(qtyInput.replace(/^\s+|\s+$/g, ''), 10);
    const next = clamp(Number.isNaN(parsed) ? 0 : parsed);
    setQty(next);
    setQtyInput(String(next));
  }

  function addToCart() {
    if (!inStock) return;
    addItem({
      productId: product.id,
      name: product.name,
      unit: product.unit,
      priceRub: product.priceRub,
      quantity: clamp(qty),
    });
  }

  // Выделяем значение целиком при фокусе
  function selectAll(e: React.FocusEvent<HTMLInputElement>) {
    e.currentTarget.select();
    setTimeout(() => e.currentTarget.select(), 0);
  }

  // Стрелки ↑/↓ работают с нужным шагом и сразу коммитят
  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const current = parseInt(qtyInput || '0', 10);
      const base = Number.isNaN(current) ? qty : current;
      const delta = e.key === 'ArrowUp' ? step : -step;
      const next = clamp(base + delta);
      setQty(next);
      setQtyInput(String(next));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commitQty('enter');
    }
  }

  // Обработчик изменения текста — НИКАКОГО округления/клампа здесь!
  function onChangeVal(v: string) {
    // Разрешаем пустую строку и цифры; всё остальное игнорируем
    if (v === '' || /^[0-9]+$/.test(v)) {
      setQtyInput(v);
    }
  }

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description || '',
    image: product.imageUrl ? [product.imageUrl] : undefined,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'RUB',
      price: product.priceRub,
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url: `https://fourkings.ru/product/${product.id}`,
    },
  };

  return (
    <>
      <Head>
        <title>{product.name} — Four Kings</title>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      </Head>

      <div className="container mx-auto p-4">
        <Link href="/catalog" className="text-sm text-neutral-600 hover:underline">
          ← Назад к товарам
        </Link>

        <div className="grid md:grid-cols-2 gap-6 mt-3">
          {/* Изображение: сохраняем пропорции, без обрезания */}
          <div className="rounded-2xl border border-amber-100 bg-neutral-50 p-1">
            <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden">
              <img
                src={product.imageUrl || '/no-image.svg'}
                alt={product.name}
                className="absolute inset-0 w-full h-full object-contain"
              />
            </div>
          </div>

          {/* Правая колонка */}
          <div className="flex flex-col gap-3">
            <h1 className="text-2xl font-bold text-neutral-900">{product.name}</h1>
            {product.description && <p className="text-neutral-700">{product.description}</p>}

            <div className="text-lg font-semibold text-neutral-900">
              {product.priceRub} ₽ / {isKg ? 'кг' : 'шт'}
            </div>

            <div className="text-sm text-neutral-600">
              Остаток:{' '}
              {isKg ? `${(product.remainder / 1000).toFixed(2)} кг` : `${product.remainder} шт`}
            </div>

            {isKg && avg > 0 && (
              <div className="text-sm text-neutral-600">
                Средний кусочек ≈ {avg} г ({(avg / 1000).toFixed(2)} кг)
                <button
                  className="ml-2 px-2 py-1 rounded-lg border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 transition"
                  onClick={() => {
                    const next = clamp(avg);
                    setQty(next);
                    setQtyInput(String(next));
                  }}
                  title="Задаёт количество на уровне среднего кусочка (округляется до шага 50 г)"
                >
                  Выбрать средний кусок
                </button>
              </div>
            )}

            {/* Количество — без ±, со стрелками и «коммитом» значения по blur/Enter */}
            <div className="mt-2">
              <label className="block text-xs text-amber-700 mb-1">
                Количество ({isKg ? 'г' : 'шт.'})
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  inputMode="numeric"
                  className="border rounded-xl px-3 py-2 w-40
                             border-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-amber-300"
                  value={qtyInput}
                  onFocus={selectAll}
                  onKeyDown={onKeyDown}
                  onChange={(e) => onChangeVal(e.target.value)}
                  onBlur={() => commitQty('blur')}
                  placeholder="0"
                />
                <span className="text-sm text-neutral-600">{isKg ? 'г' : 'шт.'}</span>
              </div>
              <div className="text-xs text-neutral-500 mt-1">
                {isKg ? 'Шаг — 50 г. Стрелки ↑/↓ тоже работают.' : 'Шаг — 1 шт.'}
              </div>
            </div>

            <div className="mt-2">
              <button className="btn" disabled={!inStock} onClick={addToCart}>
                {inStock ? 'Добавить в корзину' : 'Нет в наличии'}
              </button>
            </div>
          </div>
        </div>

        {/* Похожие товары */}
        {related?.length > 0 && (
          <div className="mt-10">
            <div className="text-xl font-semibold mb-3">Похожие товары</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
              {related.map((r) => (
                <Link key={r.id} href={`/product/${r.id}`} className="card p-3 hover:shadow">
                  <div className="relative w-full aspect-[4/3] rounded-lg border overflow-hidden bg-neutral-50">
                    <img
                      src={r.imageUrl || '/no-image.svg'}
                      alt={r.name}
                      className="absolute inset-0 w-full h-full object-contain"
                    />
                  </div>
                  <div className="mt-2 font-medium line-clamp-1 text-neutral-900">{r.name}</div>
                  <div className="text-sm text-neutral-600">
                    {r.priceRub} ₽ / {r.unit === 'kg' ? 'кг' : 'шт'}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export const getServerSideProps: GetServerSideProps<Props> = async (ctx) => {
  const id = String(ctx.params?.id || '');
  const item = await prisma.product.findUnique({ where: { id } });
  if (!item || item.isActive === false) {
    return { notFound: true } as any;
  }

  const related = await prisma.product.findMany({
    where: {
      categoryId: item.categoryId,
      id: { not: item.id },
      NOT: { isActive: false },
    },
    orderBy: [{ remainder: 'desc' }, { updatedAt: 'desc' }],
    take: 8,
  });

  return {
    props: {
      product: JSON.parse(JSON.stringify(item)),
      related: JSON.parse(JSON.stringify(related)),
    },
  };
};
