// pages/cheese-plate.tsx
import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import { useCart } from '../components/CartProvider';
import Toast from '../components/Toast';

type Product = {
  id: string;
  name: string;
  categoryId: string;
  imageUrl?: string | null;
  priceRub: number;
  unit: 'kg' | 'pcs';
  remainder: number; // grams for kg, pieces for pcs
  avgPackWeightGrams?: number | null;
  isActive?: boolean;
};

type Category = {
  id: string;
  name: string;
  isActive?: boolean;
  isMold?: boolean;
};

type ProductGroup = {
  id: string;
  name: string;
  useInConstructor: boolean;
  basePercent: number;
  productIds: string[];
};

type CheesePlateItem = {
  id: string;
  name: string;
  imageUrl?: string | null;
  unit: 'kg' | 'pcs';
  priceRub: number;
  approxPiecePriceRub?: number;
  categoryId?: string;
  categoryName?: string;
};

type CheesePlate = {
  products: CheesePlateItem[];
  approxTotalRub: number;
};

type BuildPayload = {
  ok: boolean;
  plate?: CheesePlate;
  error?: string;
};

type SuggestionsPayload = {
  ok: boolean;
  suggestions?: CheesePlate[];
};

function formatPrice(rub: number | undefined | null): string {
  const n = Math.max(0, Math.round(rub || 0));
  return n.toLocaleString('ru-RU');
}

function formatPortionLabel(prod?: Product): string {
  if (!prod) return '';
  if (prod.unit === 'pcs') return '1 шт.';
  const grams =
    prod.avgPackWeightGrams && prod.avgPackWeightGrams > 0
      ? prod.avgPackWeightGrams
      : 200;
  return `≈ ${grams} г`;
}

// Нормализация сырной тарелки из API
function normalizeCheesePlate(raw: any): CheesePlate {
  const products: CheesePlateItem[] = Array.isArray(raw?.products)
    ? raw.products.map((it: any) => ({
        id: it.id,
        name: it.name,
        imageUrl: it.imageUrl ?? null,
        unit: it.unit,
        priceRub: it.priceRub,
        approxPiecePriceRub: it.approxPiecePriceRub,
        categoryId: it.categoryId,
        categoryName: it.categoryName,
      }))
    : [];

  const approxTotalRub =
    typeof raw?.approxTotalRub === 'number'
      ? raw.approxTotalRub
      : products.reduce(
          (sum, it) =>
            sum +
            (typeof it.approxPiecePriceRub === 'number'
              ? it.approxPiecePriceRub
              : it.priceRub || 0),
          0,
        );

  return { products, approxTotalRub };
}

// Применяем флаг excludeMold: убираем сыры из категорий с плесенью
function applyMoldFilterToPlate(
  plate: CheesePlate,
  excludeMold: boolean,
  moldProductIds: Set<string>,
): CheesePlate {
  if (!excludeMold || moldProductIds.size === 0) return plate;

  const filteredProducts = plate.products.filter(
    (p) => !moldProductIds.has(p.id),
  );
  const approxTotalRub = filteredProducts.reduce(
    (sum, it) =>
      sum +
      (typeof it.approxPiecePriceRub === 'number'
        ? it.approxPiecePriceRub
        : it.priceRub || 0),
    0,
  );

  return {
    ...plate,
    products: filteredProducts,
    approxTotalRub,
  };
}

export default function CheesePlatePage() {
  const { addItem } = useCart();

  const [initialLoading, setInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [suggestions, setSuggestions] = useState<CheesePlate[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  const [favoriteCategoryId, setFavoriteCategoryId] = useState<string>('');
  const [excludeMold, setExcludeMold] = useState(false);
  const [cheeseCount, setCheeseCount] = useState<string>(''); // 3–7 или пусто
  const [targetPriceRub, setTargetPriceRub] = useState<string>(''); // рубли или пусто

  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [currentPlate, setCurrentPlate] = useState<CheesePlate | null>(null);

  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>(
    'success',
  );

  // -------------------------
  // Загрузка исходных данных
  // -------------------------
  useEffect(() => {
    (async () => {
      try {
        setInitialLoading(true);
        setInitialError(null);

        const [prRes, ctRes, grRes, suggRes] = await Promise.all([
          fetch('/api/products'),
          fetch('/api/categories'),
          fetch('/api/product-groups?forConstructor=1&includeProducts=1'),
          fetch('/api/cheese-plates/suggestions'),
        ]);

        if (!prRes.ok) throw new Error(await prRes.text());
        if (!ctRes.ok) throw new Error(await ctRes.text());
        if (!grRes.ok) throw new Error(await grRes.text());
        if (!suggRes.ok) throw new Error(await suggRes.text());

        const prJson: any[] = await prRes.json();
        const ctJson: any[] = await ctRes.json();
        const grJson: any[] = await grRes.json();
        const suggJson: SuggestionsPayload = await suggRes.json();

        const pr: Product[] = Array.isArray(prJson)
          ? prJson.map((p: any) => ({
              id: p.id,
              name: p.name,
              categoryId: p.categoryId,
              imageUrl: p.imageUrl ?? null,
              priceRub: p.priceRub,
              unit: p.unit,
              remainder: p.remainder,
              avgPackWeightGrams: p.avgPackWeightGrams ?? null,
              isActive: p.isActive ?? true,
            }))
          : [];

        const ct: Category[] = Array.isArray(ctJson)
          ? ctJson.map((c: any) => ({
              id: c.id,
              name: c.name,
              isActive: c.isActive ?? true,
              isMold: c.isMold ?? false,
            }))
          : [];

        const gr: ProductGroup[] = Array.isArray(grJson)
          ? grJson.map((g: any) => ({
              id: g.id,
              name: g.name,
              useInConstructor: !!g.useInConstructor,
              basePercent: g.basePercent ?? 0,
              productIds: Array.isArray(g.productIds) ? g.productIds : [],
            }))
          : [];

        const sugg: CheesePlate[] = Array.isArray(suggJson?.suggestions)
          ? suggJson.suggestions.map((plate: any) =>
              normalizeCheesePlate(plate),
            )
          : [];

        // немного фильтруем товары: только активные
        const activeProducts = pr.filter(
          (p) =>
            p.isActive !== false &&
            (p.unit === 'kg' ? p.remainder > 0 : p.remainder >= 1),
        );

        setProducts(activeProducts);
        setCategories(ct);
        setGroups(gr.filter((g) => g.useInConstructor));
        setSuggestions(sugg);
      } catch (e: any) {
        console.error(e);
        setInitialError(
          e?.message || 'Не удалось загрузить данные для конструктора',
        );
      } finally {
        setInitialLoading(false);
      }
    })();
  }, []);

  // -------------------------
  // Карта продуктов по id
  // -------------------------
  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  // Продукты из категорий с плесенью (для приоритетного исключения)
  const moldProductIds = useMemo(() => {
    if (!categories.length || !products.length) return new Set<string>();

    const moldCategoryIds = new Set<string>();
    categories.forEach((c) => {
      if (c.isMold) moldCategoryIds.add(c.id);
    });

    const ids = new Set<string>();
    products.forEach((p) => {
      if (moldCategoryIds.has(p.categoryId)) {
        ids.add(p.id);
      }
    });

    return ids;
  }, [categories, products]);

  // -------------------------
  // Категории, доступные для конструктора
  // -------------------------
  const favoriteCategories = useMemo(() => {
    if (!products.length || !groups.length || !categories.length) return [];

    const allowedProductIds = new Set<string>();
    groups.forEach((g) => g.productIds.forEach((id) => allowedProductIds.add(id)));

    const allowedCategoryIds = new Set<string>();
    products.forEach((p) => {
      if (allowedProductIds.has(p.id)) {
        allowedCategoryIds.add(p.categoryId);
      }
    });

    const activeCategories = categories.filter(
      (c) => allowedCategoryIds.has(c.id) && c.isActive !== false,
    );

    return activeCategories
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  }, [products, groups, categories]);

  const hasFavoriteCategories = favoriteCategories.length > 0;

  // -------------------------
  // Обновление готовых вариантов (кнопка под карточками)
  // -------------------------
  async function reloadSuggestions() {
    try {
      setSuggestionsLoading(true);
      const res = await fetch('/api/cheese-plates/suggestions');
      if (!res.ok) throw new Error(await res.text());
      const suggJson: SuggestionsPayload = await res.json();

      const sugg: CheesePlate[] = Array.isArray(suggJson?.suggestions)
        ? suggJson.suggestions.map((plate: any) => normalizeCheesePlate(plate))
        : [];

      setSuggestions(sugg);
    } catch (e: any) {
      console.error(e);
      setToastType('error');
      setToastMessage('Не удалось обновить готовые варианты тарелок.');
    } finally {
      setSuggestionsLoading(false);
    }
  }

  // -------------------------
  // Сборка тарелки
  // -------------------------
  async function handleBuild(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setBuildError(null);
    setBuilding(true);
    setCurrentPlate(null);

    try {
      const body: any = {
        excludeMold: !!excludeMold,
      };
      if (hasFavoriteCategories && favoriteCategoryId) {
        body.favoriteCategoryId = favoriteCategoryId;
      }
      if (cheeseCount.trim()) {
        const n = Number(cheeseCount);
        if (Number.isFinite(n) && n > 0) body.cheeseCount = n;
      }
      if (targetPriceRub.trim()) {
        const n = Number(targetPriceRub);
        if (Number.isFinite(n) && n > 0) body.targetPriceRub = n;
      }

      const res = await fetch('/api/cheese-plates/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json: BuildPayload = await res.json();

      if (!res.ok || !json.ok || !json.plate) {
        setBuildError(json.error || 'Не удалось собрать сырную тарелку');
        return;
      }

      const normalized = normalizeCheesePlate(json.plate);
      const filtered = applyMoldFilterToPlate(
        normalized,
        excludeMold,
        moldProductIds,
      );

      setCurrentPlate(filtered);
    } catch (err) {
      console.error(err);
      setBuildError('Произошла ошибка при запросе. Попробуйте ещё раз.');
    } finally {
      setBuilding(false);
    }
  }

  // -------------------------
  // Удалить сыр из текущей тарелки
  // -------------------------
  function removeFromCurrent(id: string) {
    setCurrentPlate((prev) => {
      if (!prev) return prev;
      const products = prev.products.filter((p) => p.id !== id);
      const approxTotalRub = products.reduce(
        (sum, it) => sum + (it.approxPiecePriceRub || it.priceRub || 0),
        0,
      );
      return { ...prev, products, approxTotalRub };
    });
  }

  // -------------------------
  // Попробовать заменить сыр
  // -------------------------
  async function replaceInCurrent(index: number) {
    if (!currentPlate || index < 0 || index >= currentPlate.products.length)
      return;
    setReplaceIndex(index);

    try {
      const body: any = {
        excludeMold: !!excludeMold,
      };
      if (hasFavoriteCategories && favoriteCategoryId) {
        body.favoriteCategoryId = favoriteCategoryId;
      }
      if (cheeseCount.trim()) {
        const n = Number(cheeseCount);
        if (Number.isFinite(n) && n > 0) body.cheeseCount = n;
      }
      if (targetPriceRub.trim()) {
        const n = Number(targetPriceRub);
        if (Number.isFinite(n) && n > 0) body.targetPriceRub = n;
      }

      const res = await fetch('/api/cheese-plates/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json: BuildPayload = await res.json();
      if (!res.ok || !json.ok || !json.plate) {
        setToastType('error');
        setToastMessage(
          json.error || 'Не удалось подобрать замену. Попробуйте ещё раз.',
        );
        return;
      }

      const newPlateRaw = normalizeCheesePlate(json.plate);
      const newPlate = applyMoldFilterToPlate(
        newPlateRaw,
        excludeMold,
        moldProductIds,
      );

      const currentIds = new Set(currentPlate.products.map((p) => p.id));
      const candidate =
        newPlate.products.find((p) => !currentIds.has(p.id)) ||
        newPlate.products[0];

      if (!candidate) {
        setToastType('info');
        setToastMessage(
          'Не удалось подобрать другой сыр в рамках текущих условий — попробуйте собрать тарелку заново.',
        );
        return;
      }

      setCurrentPlate((prev) => {
        if (!prev) return prev;
        const products = prev.products.slice();
        products[index] = candidate;
        const approxTotalRub = products.reduce(
          (sum, it) => sum + (it.approxPiecePriceRub || it.priceRub || 0),
          0,
        );
        return { ...prev, products, approxTotalRub };
      });
    } catch (err) {
      console.error(err);
      setToastType('error');
      setToastMessage('Что-то пошло не так при замене сыра.');
    } finally {
      setReplaceIndex(null);
    }
  }

  // -------------------------
  // Добавить тарелку в корзину
  // -------------------------
  function addPlateToCart(plate: CheesePlate) {
    if (!plate.products.length) return;

    let addedCount = 0;

    plate.products.forEach((it) => {
      const full = productMap.get(it.id);
      if (!full) return;

      const remainder = full.remainder ?? 0;
      if (remainder <= 0) return;

      let qty = 0;
      if (full.unit === 'kg') {
        const avg =
          full.avgPackWeightGrams && full.avgPackWeightGrams > 0
            ? full.avgPackWeightGrams
            : 200;
        qty = Math.min(avg, remainder);
      } else {
        qty = remainder > 0 ? 1 : 0;
      }

      if (qty <= 0) return;

      addItem({
        productId: full.id,
        name: full.name,
        unit: full.unit,
        priceRub: full.priceRub,
        quantity: qty,
      });
      addedCount += 1;
    });

    if (addedCount > 0) {
      setToastType('success');
      setToastMessage(
        addedCount === plate.products.length
          ? 'Вся сырная тарелка добавлена в корзину.'
          : `Добавили в корзину ${addedCount} из ${plate.products.length} сыров (некоторые временно недоступны).`,
      );
    } else {
      setToastType('info');
      setToastMessage(
        'Не удалось добавить сыры: похоже, они сейчас отсутствуют на складе.',
      );
    }
  }

  // -------------------------
  // Рендер
  // -------------------------
  return (
    <>
      <Head>
        <title>Конструктор сырной тарелки — FOUR KINGS</title>
        <meta
          name="description"
          content="Соберите идеальную сырную тарелку из сыров FOUR KINGS: выберите любимые категории, укажите бюджет и позвольте нам подобрать сочетания."
        />
      </Head>

      <div className="min-h-screen bg-gradient-to-b from-amber-50/40 via-white to-white text-black pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-8">
          {/* Заголовок */}
          <section className="rounded-2xl border border-amber-100 bg-white/70 backdrop-blur supports-[backdrop-filter]:bg-white/60 shadow-sm p-4 sm:p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight">
                  Конструктор сырной тарелки
                </h1>
                <p className="mt-3 text-sm sm:text-base text-gray-700 max-w-2xl">
                  Расскажите, что вы любите, и мы подберём прекрасное сочетание
                  сыров. Можно довериться готовым вариантам или собрать тарелку
                  под себя: выбрать любимую категорию, задать бюджет и
                  количество сыров.
                </p>
              </div>
              <div className="text-xs sm:text-sm text-gray-600 space-y-1 bg-amber-50/80 border border-amber-100 rounded-xl px-3 py-2">
                <p>В рекомендованных тарелках всегда 4–5 видов сыра</p>
                <p>В сырную тарелку всегда включаются только сыры в наличии</p>
                <p>Цена каждого сыра ориентировочная, за один кусочек или штуку.</p>
              </div>
            </div>

            {initialError && (
              <div className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {initialError}
              </div>
            )}
          </section>

          {/* Готовые рекомендации */}
          <section className="space-y-4 rounded-2xl border border-amber-100/80 bg-gradient-to-b from-amber-50/60 via-white to-amber-50/40 shadow-sm p-4 sm:p-6">
            <div className="flex flex-wrap items-baseline gap-2">
	    <h2 className="mt-3 text-sm sm:text-base text-gray-700">
                Обратите внимание, что мы не сервируем сырные тарелки. Все кусочки будут упакованы отдельно. Целью конструктора является непосредственно удобная рекомендация возможного состава сырной тарелки.
            </h2>
	    </div>
	    <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-xl sm:text-2xl font-semibold">
                Готовые варианты сырных тарелок 
              </h2>
              <span className="text-xs sm:text-sm text-gray-600">
                Добавьте в корзину как есть или используйте как вдохновение.
              </span>
            </div>

            {(initialLoading || suggestionsLoading) && (
              <div className="text-sm text-gray-600">
                Подбираем варианты сырных тарелок…
              </div>
            )}

            {!initialLoading && !suggestionsLoading && suggestions.length === 0 && (
              <div className="text-sm text-gray-600">
                Пока нет готовых рекомендаций — попробуйте собрать тарелку через
                конструктор ниже.
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-3 max-w-5xl mx-auto">
              {suggestions.slice(0, 3).map((plate, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-amber-200 bg-white shadow-sm p-4 flex flex-col gap-3 hover:shadow-md hover:border-amber-300 transition"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="text-sm font-semibold text-amber-900">
                      Сырная тарелка #{idx + 1}
                    </div>
                    <div className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
                      ≈ {formatPrice(plate.approxTotalRub)} ₽
                    </div>
                  </div>
                  <ul className="divide-y divide-amber-100/80 text-sm">
                    {plate.products.map((p) => {
                      const full = productMap.get(p.id);
                      const portionLabel = formatPortionLabel(full);
                      return (
                        <li key={p.id} className="py-2 flex gap-3 items-start">
                          {p.imageUrl && (
                            <div className="w-12 h-12 rounded-xl overflow-hidden bg-amber-50 flex-shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={p.imageUrl}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="flex-1">
                            <div className="font-medium">{p.name}</div>
                            <div className="text-xs text-gray-500">
                              {portionLabel && `${portionLabel} · `}≈{' '}
                              {formatPrice(
                                p.approxPiecePriceRub || p.priceRub,
                              )}{' '}
                              ₽
                            </div>
                            {p.categoryName && (
                              <div className="mt-0.5 text-[11px] uppercase tracking-wide text-amber-700/80">
                                {p.categoryName}
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <button
                    className="btn mt-1 self-start bg-amber-600 hover:bg-amber-700 text-white border-transparent shadow-sm"
                    onClick={() => addPlateToCart(plate)}
                  >
                    Добавить всю тарелку в корзину
                  </button>
                </div>
              ))}
            </div>

            {suggestions.length > 0 && (
              <div className="flex justify-center mt-4">
                <button
                  type="button"
                  className="btn bg-amber-700 hover:bg-amber-800 text-white border-transparent shadow-md px-6 py-2 rounded-full text-sm"
                  onClick={reloadSuggestions}
                  disabled={suggestionsLoading}
                >
                  {suggestionsLoading
                    ? 'Обновляем варианты…'
                    : 'Обновить варианты тарелок'}
                </button>
              </div>
            )}
          </section>

          {/* Конструктор */}
          <section className="grid gap-6 lg:grid-cols-[minmax(0,1.03fr)_minmax(0,1.1fr)] items-start">
            {/* Форма */}
            <div className="rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50/70 via-white to-amber-50/40 shadow-sm p-4 sm:p-6 space-y-4">
              <h2 className="text-lg sm:text-xl font-semibold">
                Собрать сырную тарелку самостоятельно
              </h2>
              <p className="text-xs sm:text-sm text-gray-700">
                Все поля необязательны. Если вы ничего не укажете, мы случайным
                образом подберём 4–5 сыров. Вы можете заменить любую позицию в подборке.
              </p>

              <form className="space-y-4" onSubmit={handleBuild}>
                {/* Любимая категория */}
                <div className="space-y-1">
                  <label className="text-sm font-medium">
                    Любимая категория сыров
                  </label>
                  <select
                    className="w-full border rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400"
                    value={favoriteCategoryId}
                    onChange={(e) => setFavoriteCategoryId(e.target.value)}
                    disabled={!hasFavoriteCategories}
                  >
                    <option value="">
                      {hasFavoriteCategories
                        ? 'Не выбрано'
                        : 'Категории пока не загружены'}
                    </option>
                    {favoriteCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-600">
                    Если выбрать категорию, конструктор постарается отдать ей
                    приоритет среди сыров в наличии.
                  </p>
                </div>

                {/* Исключить плесень */}
                <div className="space-y-1 rounded-xl bg-white/80 border border-amber-100 px-3 py-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={excludeMold}
                      onChange={(e) => setExcludeMold(e.target.checked)}
                      className="rounded border-gray-300 text-amber-700 focus:ring-amber-500"
                    />
                    <span>Исключить сыры с благородной плесенью</span>
                  </label>
                  <p className="text-xs text-gray-600">
                    Этот флажок имеет приоритет над остальными условиями —
                    сыры из категорий с плесенью не будут попадать в подборку.
                  </p>
                </div>

                {/* Количество сыров + целевая цена */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-sm font-medium">
                      Количество сыров в тарелке
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={7}
                      className="w-full border rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400"
                      value={cheeseCount}
                      onChange={(e) => setCheeseCount(e.target.value)}
                      placeholder="От 3 до 7"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium">
                      Примерная стоимость тарелки, ₽
                    </label>
                    <input
                      type="number"
                      min={0}
                      className="w-full border rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400"
                      value={targetPriceRub}
                      onChange={(e) => setTargetPriceRub(e.target.value)}
                      placeholder="Например, 2000"
                    />
                    <p className="text-xs text-gray-600">
                      Мы подберём состав так, чтобы суммарная цена была как
                      можно ближе к указанной (±300 ₽).
                    </p>
                  </div>
                </div>

                {buildError && (
                  <div className="text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                    {buildError}
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    className="btn bg-amber-700 hover:bg-amber-800 text-white border-transparent shadow-md"
                    disabled={building || initialLoading}
                  >
                    {building ? 'Собираем тарелку…' : 'Собрать тарелку'}
                  </button>
                  {currentPlate && (
                    <button
                      type="button"
                      className="btn text-sm border-amber-600 text-amber-700 hover:bg-amber-50"
                      onClick={() => handleBuild()}
                      disabled={building}
                    >
                      Собрать заново по этим же пожеланиям
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* Результат конструктора */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 shadow-sm p-4 sm:p-6 min-h-[200px] flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg sm:text-xl font-semibold">
                  Результат конструктора
                </h2>
                {currentPlate && (
                  <div className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
                    ≈ {formatPrice(currentPlate.approxTotalRub)} ₽
                  </div>
                )}
              </div>

              {!currentPlate && !building && (
                <p className="text-sm text-gray-600">
                  Здесь появится ваша сырная тарелка: укажите пожелания и
                  нажмите «Собрать тарелку».
                </p>
              )}

              {building && (
                <p className="text-sm text-gray-600">
                  Подбираем сыры в соответствии с вашими пожеланиями…
                </p>
              )}

              {currentPlate && !building && (
                <>
                  <ul className="divide-y divide-amber-100/80 text-sm">
                    {currentPlate.products.map((p, idx) => {
                      const full = productMap.get(p.id);
                      const portionLabel = formatPortionLabel(full);
                      const approxPrice =
                        p.approxPiecePriceRub || p.priceRub || 0;

                      return (
                        <li
                          key={p.id}
                          className="py-2 flex gap-3 items-start justify-between"
                        >
                          <div className="flex gap-3 items-start flex-1">
                            {p.imageUrl && (
                              <div className="w-12 h-12 rounded-xl overflow-hidden bg-amber-50 flex-shrink-0">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={p.imageUrl}
                                  alt={p.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}
                            <div className="flex-1">
                              <div className="font-medium">{p.name}</div>
                              <div className="text-xs text-gray-500">
                                {portionLabel && `${portionLabel} · `}≈{' '}
                                {formatPrice(approxPrice)} ₽
                              </div>
                              {p.categoryName && (
                                <div className="mt-0.5 text-[11px] uppercase tracking-wide text-amber-700/80">
                                  {p.categoryName}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-col gap-1 items-end text-xs">
                            <button
                              type="button"
                              className="btn-outline px-2 py-1 rounded-full text-xs border-amber-600 text-amber-700 hover:bg-amber-50"
                              onClick={() => replaceInCurrent(idx)}
                              disabled={replaceIndex === idx}
                            >
                              {replaceIndex === idx
                                ? 'Ищу замену…'
                                : 'Заменить'}
                            </button>
                            <button
                              type="button"
                              className="text-[11px] text-gray-500 hover:text-red-600"
                              onClick={() => removeFromCurrent(p.id)}
                            >
                              Удалить
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {currentPlate.products.length > 0 && (
                    <div className="pt-3 flex flex-wrap items-center gap-3 justify-between">
                      <div className="text-xs sm:text-sm text-gray-600">
                        Можно добавить всю тарелку в корзину — каждый сыр будет
                        добавлен отдельной позицией.
                      </div>
                      <button
                        className="btn bg-amber-700 hover:bg-amber-800 text-white border-transparent shadow-md"
                        onClick={() =>
                          currentPlate && addPlateToCart(currentPlate)
                        }
                      >
                        Добавить всю тарелку в корзину
                      </button>
                    </div>
                  )}
                  {currentPlate.products.length === 0 && (
                    <p className="text-xs sm:text-sm text-gray-600">
                      В текущей подборке не осталось сыров — можно собрать
                      тарелку заново по тем же параметрам.
                    </p>
                  )}
                </>
              )}
            </div>
          </section>
        </div>

        <Toast
          message={toastMessage}
          onClose={() => setToastMessage(null)}
          type={toastType}
        />
      </div>
    </>
  );
}
