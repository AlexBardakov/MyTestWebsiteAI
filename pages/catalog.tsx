// pages/catalog.tsx
import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import ProductCard from '../components/ProductCard';

type Product = {
  id: string;
  name: string;
  description?: string | null;
  categoryId: string;
  imageUrl?: string | null;
  priceRub: number;
  unit: 'kg' | 'pcs';
  remainder: number;
  isActive?: boolean;
  avgPackWeightGrams?: number | null;
};

type Category = {
  id: string;
  name: string;
  isActive?: boolean;
  displayOrder?: number;
};

type Group = {
  category: Category | { id: 'uncat'; name: 'Без категории' };
  items: Product[];
};

export default function Catalog() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [q, setQ] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [pr, ct] = await Promise.all([
          fetch('/api/products').then((r) => r.json()),
          fetch('/api/categories').then((r) => r.json()),
        ]);
        setProducts(Array.isArray(pr) ? pr.filter((p: any) => p.isActive !== false) : []);
        setCategories(Array.isArray(ct) ? ct.filter((c: any) => c.isActive !== false) : []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const itemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: products.slice(0, 100).map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: `https://fourkings.ru/product/${p.id}`,
      name: p.name,
    })),
  };

  const groups: Group[] = useMemo(() => {
    let arr = products.slice();

    if (onlyAvailable) {
      arr = arr.filter((p) => (p.unit === 'kg' ? p.remainder > 0 : p.remainder >= 1));
    }

    const s = q.trim().toLowerCase();
    if (s) {
      arr = arr.filter((p) =>
        [p.name, p.description].filter(Boolean).join(' ').toLowerCase().includes(s),
      );
    }

    const catMap = new Map<string, Category>();
    categories.forEach((c) => catMap.set(c.id, c));

    const byCat = new Map<string, Product[]>();
    arr.forEach((p) => {
      const key = catMap.has(p.categoryId) ? p.categoryId : 'uncat';
      if (!byCat.has(key)) byCat.set(key, []);
      byCat.get(key)!.push(p);
    });

    const ordered: Group[] = [];
    const orderedCats = categories
      .slice()
      .sort(
        (a, b) =>
          (a.displayOrder ?? 0) - (b.displayOrder ?? 0) ||
          a.name.localeCompare(b.name),
      );

    orderedCats.forEach((c) => {
      const items = (byCat.get(c.id) || []).sort((a, b) => a.name.localeCompare(b.name));
      if (items.length) ordered.push({ category: c, items });
    });

    const uncatItems = (byCat.get('uncat') || []).sort((a, b) => a.name.localeCompare(b.name));
    if (uncatItems.length)
      ordered.push({ category: { id: 'uncat', name: 'Без категории' }, items: uncatItems });

    return ordered;
  }, [products, categories, q, onlyAvailable]);

  return (
    <>
      <Head>
        <title>Каталог — Four Kings</title>
        <meta
          name="description"
          content="Каталог сыров Four Kings: свежие, выдержанные, мягкие и твёрдые сыры. Закажите онлайн с самовывозом или доставкой."
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
        />
      </Head>

      {/* Фон страницы — мягкий светлый градиент в фирменной палитре */}
      <div className="min-h-screen bg-gradient-to-b from-amber-50/50 to-white text-black">
        <div className="max-w-7xl mx-auto px-6 pb-14 scroll-smooth">
          {/* Панель заголовка + поиск + якоря 
              Липкая ТОЛЬКО на md+; на мобилках в потоке, не перекрывает карточки */}
          <div className="md:sticky md:top-16 md:z-20">
            <div className="rounded-2xl border border-amber-100 bg-white/75 backdrop-blur supports-[backdrop-filter]:bg-white/60 shadow-sm p-4 mb-6">
              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
                <div>
                  <h1 className="text-3xl font-bold text-neutral-900">Каталог</h1>
                  <div className="h-1 w-16 rounded-full bg-amber-400 mt-2" />
                </div>

                <div className="flex flex-col md:flex-row gap-3 md:items-center">
                  <input
                    className="border rounded-xl px-3 py-2 w-full md:w-64 border-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-amber-300 placeholder:text-neutral-400"
                    placeholder="Поиск по названию"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                  <label className="flex items-center gap-2 text-sm text-neutral-700">
                    <input
                      type="checkbox"
                      checked={onlyAvailable}
                      onChange={(e) => setOnlyAvailable(e.target.checked)}
                    />
                    Только в наличии
                  </label>
                </div>
              </div>

              {/* Якорные ссылки по категориям */}
              <nav className="mt-4 overflow-x-auto">
                <div className="flex gap-2 min-w-max">
                  {categories.map((c) => (
                    <a
                      key={c.id}
                      href={`#cat-${c.id}`}
                      title={c.name}
                      className="
                        inline-flex items-center gap-2 px-3 py-1.5 rounded-full
                        border border-amber-200 bg-amber-50/80 text-amber-800
                        hover:bg-amber-100 hover:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300
                        transition
                      "
                    >
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span className="text-sm">{c.name}</span>
                    </a>
                  ))}
                  {products.some((p) => !categories.find((c) => c.id === p.categoryId)) && (
                    <a
                      href="#cat-uncat"
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100 hover:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300 transition"
                    >
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span className="text-sm">Без категории</span>
                    </a>
                  )}
                </div>
              </nav>
            </div>
          </div>

          {/* Контент каталога */}
          {loading ? (
            <div>Загрузка…</div>
          ) : groups.length ? (
            <div className="space-y-12">
              {groups.map(({ category, items }) => (
                <section key={category.id} id={`cat-${category.id}`} className="scroll-mt-24">
                  <div className="flex items-end justify-between mb-4">
                    <div>
                      <h2 className="text-xl font-semibold text-neutral-900">
                        {category.name}
                      </h2>
                      <div className="h-[3px] w-14 rounded-full bg-amber-400 mt-1" />
                    </div>
                    <div className="text-sm text-neutral-500">
                      {items.length}{' '}
                      {items.length === 1 ? 'товар' : items.length < 5 ? 'товара' : 'товаров'}
                    </div>
                  </div>

                  <div
                    className="
                      grid gap-4
                      grid-cols-1
                      sm:grid-cols-2
                      md:grid-cols-3
                      lg:grid-cols-4
                      xl:grid-cols-4
                    "
                  >
                    {items.map((p, i) => (
                      <div
                        key={p.id}
                        className="opacity-0 animate-[fade-up_.35s_ease-out_.0s_both]"
                        style={{ animationDelay: `${i * 40}ms` }}
                      >
                        <ProductCard product={p as any} />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="text-neutral-600">Ничего не найдено.</div>
          )}
        </div>
      </div>

      {/* Мини-анимация появления карточек */}
      <style jsx global>{`
        @keyframes fade-up {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </>
  );
}
