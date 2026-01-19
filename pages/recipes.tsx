// pages/recipes.tsx
import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';

type WhoAmI = { ok: boolean; isAdmin: boolean; user: any | null };

type RecipeCategory = {
  id: string;
  name: string;
  isActive: boolean;
  displayOrder: number;
};

type RecipePreview = {
  id: string;
  title: string;
  shortDescription?: string | null;
  previewImageUrl?: string | null;
  coverUrl?: string | null;
  categoryId?: string | null;
  isActive?: boolean;
  createdAt?: string;
};

type ProductOption = {
  id: string;
  name: string;
  priceRub: number;
  unit: string;
  imageUrl?: string | null;
  categoryId: string;
};

type RecipeFull = {
  id: string;
  title: string;
  shortDescription?: string | null;
  previewImageUrl?: string | null;
  coverUrl?: string | null;
  content?: string | null;
  mediaNote?: string | null;
  ingredientsText?: string | null;
  isActive?: boolean;
  categoryId?: string | null;
  category?: RecipeCategory | null;
  products?: ProductOption[];
};

type RelatedRecipe = {
  id: string;
  title: string;
  shortDescription?: string | null;
  previewImageUrl?: string | null;
  coverUrl?: string | null;
  categoryId?: string | null;
};

export default function RecipesPage() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [categories, setCategories] = useState<RecipeCategory[]>([]);
  const [recipes, setRecipes] = useState<RecipePreview[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<RecipeFull | null>(null);
  const [relatedRecipes, setRelatedRecipes] = useState<RelatedRecipe[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryBusy, setCategoryBusy] = useState(false);

  const [editorRecipeId, setEditorRecipeId] = useState<string | null>(null);

  // цель для якорного скролла
  const [scrollTargetId, setScrollTargetId] = useState<string | null>(null);

  // HIGHLIGHT: id карточки, которую подсвечиваем после перехода из «похожих рецептов»
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      try {
        const [whoResRaw, recipesRes] = await Promise.all([
          fetch('/api/whoami').then((r) => r.json()).catch(() => null),
          fetch('/api/recipes').then((r) => r.json()),
        ]);

        const whoRes = whoResRaw as WhoAmI | null;
        if (whoRes && whoRes.isAdmin) {
          setIsAdmin(true);
        }

        setCategories(Array.isArray(recipesRes.categories) ? recipesRes.categories : []);
        setRecipes(Array.isArray(recipesRes.recipes) ? recipesRes.recipes : []);
      } catch (e) {
        console.error(e);
        setCategories([]);
        setRecipes([]);
      } finally {
        setLoading(false);
      }
    }

    init();
  }, []);

  // Скролл к конкретному рецепту, когда есть цель
  useEffect(() => {
    if (!scrollTargetId) return;
    const el = document.querySelector<HTMLElement>(`[data-recipe-id="${scrollTargetId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setScrollTargetId(null);
    }
  }, [scrollTargetId]);

  // HIGHLIGHT: гасим подсветку через пару секунд
  useEffect(() => {
    if (!highlightedId) return;
    const timer = setTimeout(() => setHighlightedId(null), 2200);
    return () => clearTimeout(timer);
  }, [highlightedId]);

  async function reload(includeAll?: boolean) {
    try {
      setLoading(true);
      const url = new URL('/api/recipes', window.location.origin);
      if (includeAll) url.searchParams.set('includeAll', '1');
      const r = await fetch(url.toString());
      const j = await r.json();
      setCategories(Array.isArray(j.categories) ? j.categories : []);
      setRecipes(Array.isArray(j.recipes) ? j.recipes : []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function openRecipe(id: string) {
    setSelectedRecipeId(id);
    setDetailLoading(true);
    try {
      const r = await fetch(`/api/recipes/${id}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Ошибка загрузки рецепта');
      setSelectedRecipe(j.recipe as RecipeFull);
      setRelatedRecipes(Array.isArray(j.relatedRecipes) ? j.relatedRecipes : []);
    } catch (e: any) {
      console.error(e);
      alert(e?.message || 'Ошибка загрузки рецепта');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCategoryName.trim()) return;

    try {
      setCategoryBusy(true);
      const r = await fetch('/api/recipe-categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCategoryName.trim() }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Ошибка создания категории');

      setNewCategoryName('');
      await reload(true);
    } catch (e: any) {
      console.error(e);
      alert(e?.message || 'Ошибка сохранения категории');
    } finally {
      setCategoryBusy(false);
    }
  }

  async function handleDeleteCategory(id: string) {
    if (!window.confirm('Удалить категорию? Рецепты останутся без категории.')) return;

    try {
      setCategoryBusy(true);
      const url = `/api/recipe-categories?id=${encodeURIComponent(id)}`;
      const r = await fetch(url, { method: 'DELETE' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((j as any).error || 'Ошибка удаления категории');

      if (selectedCategory === id) setSelectedCategory('all');
      await reload(true);
    } catch (e: any) {
      console.error(e);
      alert(e?.message || 'Ошибка удаления категории');
    } finally {
      setCategoryBusy(false);
    }
  }

  // Клик по рецепту в блоке «похожие рецепты»
  function handleOpenRelated(id: string) {
    // Показать все рецепты, чтобы нужный точно был виден
    setSelectedCategory('all');
    // Поставить цель для скролла
    setScrollTargetId(id);
    // Включить подсветку
    setHighlightedId(id);
    // Открыть рецепт (подгрузить данные + раскрыть карточку)
    openRecipe(id);
  }

  const sortedCategories = useMemo(
    () =>
      categories
        .slice()
        .sort(
          (a, b) =>
            (a.displayOrder ?? 0) - (b.displayOrder ?? 0) ||
            a.name.localeCompare(b.name, 'ru'),
        ),
    [categories],
  );

  const hasUncategorized = useMemo(
    () => recipes.some((r) => !r.categoryId),
    [recipes],
  );

  const filteredRecipes = useMemo(
    () =>
      recipes.filter((r) => {
        if (selectedCategory === 'all') return true;
        if (selectedCategory === 'uncat') return !r.categoryId;
        return r.categoryId === selectedCategory;
      }),
    [recipes, selectedCategory],
  );

  return (
    <>
      <Head>
        <title>Рецепты | Four Kings</title>
      </Head>
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold mb-2">Рецепты</h1>
            <p className="text-sm text-gray-600 max-w-2xl">
              Здесь мы собираем идеи, как вкусно использовать наши сыры: от простых
              закусок до больших ужинов. Нажмите на карточку, чтобы раскрыть полный рецепт.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setEditorRecipeId('NEW')}
              className="hidden sm:inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2 text-sm font-medium text-white shadow hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2"
            >
              + Новый рецепт
            </button>
          )}
        </div>

        {isAdmin && (
          <div className="mb-6 rounded-2xl border border-amber-100 bg-amber-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-medium text-sm">Категории рецептов (только для администратора)</div>
              <button
                type="button"
                onClick={() => reload(true)}
                className="text-xs underline text-amber-700"
              >
                Обновить список
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {sortedCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 shadow-sm border border-amber-100"
                >
                  <span>{cat.name}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="text-gray-400 hover:text-red-500"
                    title="Удалить категорию"
                    disabled={categoryBusy}
                  >
                    ×
                  </button>
                </div>
              ))}
              {!sortedCategories.length && (
                <span className="text-gray-500">Категорий пока нет</span>
              )}
            </div>
            <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Новая категория"
                className="flex-1 min-w-[160px] rounded-lg border border-amber-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={categoryBusy || !newCategoryName.trim()}
                className="inline-flex items-center rounded-lg bg-amber-500 px-3 py-2 text-sm font-medium text-white shadow hover:bg-amber-600 disabled:opacity-60"
              >
                Добавить
              </button>
            </form>
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={classNames(
              'px-3 py-1.5 rounded-full border text-xs sm:text-sm',
              selectedCategory === 'all'
                ? 'bg-amber-500 text-white border-amber-500'
                : 'bg-white text-gray-700 border-gray-200 hover:border-amber-400',
            )}
          >
            Все
          </button>
          {sortedCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={classNames(
                'px-3 py-1.5 rounded-full border text-xs sm:text-sm',
                selectedCategory === cat.id
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-amber-400',
              )}
            >
              {cat.name}
            </button>
          ))}
          {hasUncategorized && (
            <button
              type="button"
              onClick={() => setSelectedCategory('uncat')}
              className={classNames(
                'px-3 py-1.5 rounded-full border text-xs sm:text-sm',
                selectedCategory === 'uncat'
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-amber-400',
              )}
            >
              Без категории
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setEditorRecipeId('NEW')}
              className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1.5 text-xs font-medium text-white shadow hover:bg-amber-600 sm:hidden"
            >
              + Новый рецепт
            </button>
          )}
        </div>

        {loading && (
          <div className="py-10 text-center text-gray-500">Загружаем рецепты…</div>
        )}

        {!loading && !filteredRecipes.length && (
          <div className="py-10 text-center text-gray-500">
            В этой категории пока нет рецептов.
          </div>
        )}

        <div className="grid gap-4">
          {filteredRecipes.map((r) => {
            const isOpen = selectedRecipeId === r.id;
            const previewUrl =
              r.previewImageUrl || (!isVideoUrl(r.coverUrl || '') ? r.coverUrl : null);

            return (
              <div
                key={r.id}
                data-recipe-id={r.id}
                className={classNames(
                  // базовые стили карточки
                  'rounded-2xl bg-white shadow-sm overflow-hidden border transition-shadow transition-colors',
                  // HIGHLIGHT: если карточка подсвечена
                  r.id === highlightedId
                    ? 'border-amber-500 shadow-lg shadow-amber-100 bg-amber-50/70'
                    : 'border-amber-100',
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (isOpen) {
                      setSelectedRecipeId(null);
                    } else {
                      openRecipe(r.id);
                    }
                  }}
                  className="flex w-full items-center gap-4 p-4 text-left hover:bg-amber-50/60 transition"
                >
                  <div className="w-24 h-24 flex-shrink-0 overflow-hidden rounded-xl border border-amber-100 bg-amber-50">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={r.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-gray-400 px-2 text-center">
                        Без изображения
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base sm:text-lg font-medium truncate">{r.title}</h2>
                      {isAdmin && r.isActive === false && (
                        <span className="inline-flex items-center rounded-full border border-gray-300 px-2 py-0.5 text-[10px] uppercase tracking-wide text-gray-500">
                          скрыт
                        </span>
                      )}
                    </div>
                    {r.shortDescription && (
                      <p className="mt-1 text-xs sm:text-sm text-gray-600 line-clamp-2">
                        {r.shortDescription}
                      </p>
                    )}
                    <div className="mt-2 text-[11px] text-amber-700">
                      {isOpen ? 'Скрыть рецепт ↑' : 'Показать рецепт ↓'}
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="hidden sm:flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditorRecipeId(r.id);
                        }}
                        className="rounded-full border border-amber-300 px-3 py-1 text-[11px] text-amber-800 hover:bg-amber-100"
                      >
                        Редактировать
                      </button>
                    </div>
                  )}
                </button>

                {isOpen && (
                  <div className="border-t border-amber-100 bg-amber-50/40 px-4 py-4 sm:px-6 sm:py-5">
                    {detailLoading && !selectedRecipe && (
                      <div className="py-6 text-center text-gray-500">
                        Загружаем рецепт…
                      </div>
                    )}
                    {selectedRecipe && selectedRecipe.id === r.id && (
                      <RecipeDetail
                        recipe={selectedRecipe}
                        related={relatedRecipes}
                        onOpenRelated={handleOpenRelated}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {isAdmin && editorRecipeId && (
          <RecipeEditorModal
            recipeId={editorRecipeId === 'NEW' ? null : editorRecipeId}
            categories={sortedCategories}
            onClose={() => setEditorRecipeId(null)}
            onAfterSave={() => {
              setSelectedRecipe(null);
              setSelectedRecipeId(null);
              reload(true);
            }}
          />
        )}
      </main>
    </>
  );
}

function RecipeDetail({
  recipe,
  related,
  onOpenRelated,
}: {
  recipe: RecipeFull;
  related: RelatedRecipe[];
  onOpenRelated: (id: string) => void;
}) {
  const hasProducts = (recipe.products || []).length > 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          {recipe.coverUrl && (
            <div className="overflow-hidden rounded-xl border border-amber-100 bg-black/80 flex items-center justify-center">
              {isVideoUrl(recipe.coverUrl) ? (
                <video
                  src={recipe.coverUrl}
                  controls
                  className="w-full max-h-[360px] object-contain"
                />
              ) : (
                <img
                  src={recipe.coverUrl}
                  alt={recipe.title}
                  className="w-full max-h-[360px] object-cover"
                />
              )}
            </div>
          )}
          {recipe.mediaNote && (
            <p className="mt-2 text-xs text-gray-600 whitespace-pre-line">
              {recipe.mediaNote}
            </p>
          )}
        </div>
        <div className="space-y-4">
          {recipe.ingredientsText && (
            <section>
              <h3 className="text-sm font-semibold mb-1">Состав</h3>
              <p className="text-sm text-gray-700 whitespace-pre-line">
                {recipe.ingredientsText}
              </p>
            </section>
          )}
          {recipe.content && (
            <section>
              <h3 className="text-sm font-semibold mb-1">Приготовление</h3>
              <p className="text-sm text-gray-700 whitespace-pre-line">
                {recipe.content}
              </p>
            </section>
          )}
          {hasProducts && (
            <section>
              <h3 className="text-sm font-semibold mb-1">Сыры из этого рецепта</h3>
              <ul className="space-y-1 text-sm">
                {(recipe.products || []).map((p) => (
                  <li key={p.id} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    <Link
                      href={`/product/${p.id}`}
                      className="underline decoration-amber-400 hover:text-amber-800"
                    >
                      {p.name}
                    </Link>
                    <span className="text-xs text-gray-500">
                      — {p.priceRub} ₽/{p.unit === 'kg' ? 'кг' : 'шт'}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="border-t border-amber-100 pt-4">
          <h3 className="text-sm font-semibold mb-2">
            Похожие рецепты с этими сырами
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {related.map((r) => {
              const previewUrl =
                r.previewImageUrl || (!isVideoUrl(r.coverUrl || '') ? r.coverUrl : null);

              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenRelated(r.id)}
                  className="flex items-center gap-3 rounded-xl border border-amber-100 bg-white px-3 py-2 text-left hover:bg-amber-50 transition"
                >
                  <div className="w-16 h-16 flex-shrink-0 overflow-hidden rounded-lg border border-amber-50 bg-amber-50">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={r.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[9px] text-gray-400 px-1 text-center">
                        Без изображения
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium line-clamp-2">
                      {r.title}
                    </div>
                    {r.shortDescription && (
                      <div className="mt-0.5 text-[11px] text-gray-600 line-clamp-2">
                        {r.shortDescription}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

type RecipeEditorModalProps = {
  recipeId: string | null;
  categories: RecipeCategory[];
  onClose: () => void;
  onAfterSave: () => void;
};

function RecipeEditorModal({
  recipeId,
  categories,
  onClose,
  onAfterSave,
}: RecipeEditorModalProps) {
  const isEdit = !!recipeId;

  const [loading, setLoading] = useState<boolean>(!!recipeId);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [content, setContent] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [mediaNote, setMediaNote] = useState('');
  const [ingredientsText, setIngredientsText] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [isActive, setIsActive] = useState(true);

  const [allProducts, setAllProducts] = useState<ProductOption[]>([]);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setProductsLoading(true);

        // 1) Загружаем все товары каталога (как в админке)
        const productsRes = await fetch('/api/products');
        const productsJson = await productsRes.json();
        const prodArray: ProductOption[] = Array.isArray(productsJson)
          ? (productsJson as ProductOption[])
          : ((productsJson.items || productsJson.products || []) as ProductOption[]);
        if (!cancelled) {
          setAllProducts(prodArray);
        }

        // 2) Если редактируем рецепт — подгружаем его данные
        if (recipeId) {
          const r = await fetch(`/api/recipes/${recipeId}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || 'Ошибка загрузки рецепта');
          if (cancelled) return;

          const rec = j.recipe as RecipeFull & { products?: ProductOption[] };

          setTitle(rec.title || '');
          setShortDescription(rec.shortDescription || '');
          setContent(rec.content || '');
          setPreviewImageUrl(rec.previewImageUrl || null);
          setCoverUrl(rec.coverUrl || null);
          setMediaNote(rec.mediaNote || '');
          setIngredientsText(rec.ingredientsText || '');
          setCategoryId((rec.categoryId as string) || '');
          setIsActive(rec.isActive !== false);

          const fromProducts =
            Array.isArray(rec.products) && rec.products.length
              ? rec.products.map((p) => p.id)
              : [];
          setProductIds(fromProducts);

          // если превью не задано, но есть фото (не видео) — используем его
          if (!rec.previewImageUrl && rec.coverUrl && !isVideoUrl(rec.coverUrl)) {
            setPreviewImageUrl(rec.coverUrl);
          }
        } else {
          // новый рецепт
          setTitle('');
          setShortDescription('');
          setContent('');
          setPreviewImageUrl(null);
          setCoverUrl(null);
          setMediaNote('');
          setIngredientsText('');
          setCategoryId('');
          setIsActive(true);
          setProductIds([]);
        }
      } catch (e) {
        console.error(e);
        if (recipeId) {
          alert('Не удалось загрузить рецепт для редактирования');
        }
      } finally {
        if (!cancelled) {
          setProductsLoading(false);
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [recipeId]);

  const sortedCategories = useMemo(
    () =>
      categories
        .slice()
        .sort(
          (a, b) =>
            (a.displayOrder ?? 0) - (b.displayOrder ?? 0) ||
            a.name.localeCompare(b.name, 'ru'),
        ),
    [categories],
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return allProducts;
    return allProducts.filter((p) => p.name.toLowerCase().includes(q));
  }, [allProducts, productSearch]);

  function toggleProduct(id: string) {
    setProductIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      alert('Название рецепта обязательно');
      return;
    }

    const payload = {
      title: title.trim(),
      shortDescription: shortDescription.trim() || null,
      content: content.trim() || null,
      previewImageUrl: previewImageUrl || null,
      coverUrl: coverUrl || null,
      mediaNote: mediaNote.trim() || null,
      ingredientsText: ingredientsText.trim() || null,
      categoryId: categoryId || null,
      isActive,
      productIds,
    };

    try {
      setSaving(true);
      const url = recipeId ? `/api/recipes/${recipeId}` : '/api/recipes';
      const method = recipeId ? 'PATCH' : 'POST';
      const r = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Ошибка сохранения рецепта');

      onAfterSave();
      onClose();
    } catch (e: any) {
      console.error(e);
      alert(e?.message || 'Ошибка сохранения рецепта');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6">
      <div className="w-full max-w-3xl max-h-full overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="text-sm font-semibold">
            {isEdit ? 'Редактировать рецепт' : 'Новый рецепт'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-gray-300 px-2 py-0.5 text-xs hover:bg-gray-100"
          >
            ✕
          </button>
        </div>
        <div className="max-h-[calc(100vh-140px)] overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {loading ? (
            <div className="py-10 text-center text-gray-500 text-sm">
              Загружаем данные…
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <div className="mb-1 text-xs font-medium text-gray-700">
                    Название рецепта
                  </div>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    required
                  />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs font-medium text-gray-700">
                    Категория
                  </div>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Без категории</option>
                    {sortedCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <div className="mb-1 text-xs font-medium text-gray-700">
                  Короткое описание (для превью)
                </div>
                <textarea
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-xs font-medium text-gray-700">
                    Фото для превью (обложка)
                  </div>
                  <ImageUploader value={previewImageUrl} onChange={setPreviewImageUrl} />
                  <p className="mt-1 text-[11px] text-gray-500">
                    Это фото используется в карточке рецепта и в блоке похожих рецептов.
                  </p>
                </div>
                <div>
                  <div className="mb-1 text-xs font-medium text-gray-700">
                    Медиа в рецепте (фото или видео)
                  </div>
                  <MediaUploader
                    value={coverUrl}
                    onChange={(url) => {
                      setCoverUrl(url);
                      if (url && !isVideoUrl(url) && !previewImageUrl) {
                        setPreviewImageUrl(url);
                      }
                    }}
                  />
                  <p className="mt-1 text-[11px] text-gray-500">
                    Можно загрузить изображение или вертикальное/горизонтальное видео (до 10&nbsp;МБ).
                    Вертикальное видео показывается целиком (без обрезки).
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <div className="mb-1 text-xs font-medium text-gray-700">
                    Подпись к медиа (автор, ссылка, комментарий)
                  </div>
                  <textarea
                    value={mediaNote}
                    onChange={(e) => setMediaNote(e.target.value)}
                    rows={4}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <div className="mb-1 text-xs font-medium text-gray-700">
                    Состав
                  </div>
                  <textarea
                    value={ingredientsText}
                    onChange={(e) => setIngredientsText(e.target.value)}
                    rows={4}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    placeholder={'Например:\n• 150 г сыра\n• 2 яйца\n• ...'}
                  />
                </label>
              </div>

              <label className="block">
                <div className="mb-1 text-xs font-medium text-gray-700">
                  Полный рецепт (шаги приготовления)
                </div>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={6}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  placeholder={'Опишите шаги приготовления.\nКаждый шаг можно с новой строки.'}
                />
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-medium text-gray-700">
                    Товары из каталога, которые используются в рецепте
                  </div>
                  {productsLoading && (
                    <div className="text-[11px] text-gray-500">
                      Загружаем сыры…
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Поиск по названию сыра"
                  className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                />
                <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5">
                  {!filteredProducts.length && !productsLoading && (
                    <div className="py-2 text-[11px] text-gray-500">
                      Сыры не найдены. Убедитесь, что в каталоге есть активные товары.
                    </div>
                  )}
                  {filteredProducts.map((p) => (
                    <label
                      key={p.id}
                      className="flex items-center gap-2 py-1 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        className="h-3 w-3 rounded border-gray-300"
                        checked={productIds.includes(p.id)}
                        onChange={() => toggleProduct(p.id)}
                      />
                      <span className="truncate">{p.name}</span>
                    </label>
                  ))}
                </div>
                {productIds.length > 0 && (
                  <div className="text-[11px] text-gray-500">
                    Выбрано товаров: {productIds.length}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-gray-100 mt-4">
                <label className="inline-flex items-center gap-2 text-xs text-gray-700">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-3 w-3 rounded border-gray-300"
                  />
                  <span>Показывать рецепт на сайте</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                  >
                    Отменить
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-medium text-white shadow hover:bg-amber-600 disabled:opacity-60"
                  >
                    {saving ? 'Сохраняем…' : isEdit ? 'Сохранить' : 'Создать'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function ImageUploader({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const fd = new FormData();
    fd.append('file', file);
    setBusy(true);

    try {
      const r = await fetch('/api/upload-image', { method: 'POST', body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Ошибка загрузки файла');
      const url = j.url || (Array.isArray(j.urls) && j.urls[0]) || null;
      onChange(url);
    } catch (e: any) {
      console.error(e);
      alert(e?.message || 'Ошибка загрузки файла');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-2">
      {value && (
        <div className="space-y-2">
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-black/5">
            <img src={value} alt="" className="w-full max-h-60 object-cover" />
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-xs text-red-600 underline"
          >
            Удалить фото
          </button>
        </div>
      )}

      <label className="inline-flex items-center gap-2 text-xs">
        <span className="rounded-lg border border-gray-300 bg-gray-50 px-3 py-1.5 cursor-pointer">
          {value ? 'Заменить фото' : 'Загрузить фото'}
        </span>
        <input
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onFile}
          disabled={busy}
        />
        {busy && <span className="text-gray-500 text-[11px]">Загрузка…</span>}
      </label>
    </div>
  );
}

function MediaUploader({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const fd = new FormData();
    fd.append('file', file);
    setBusy(true);

    try {
      const r = await fetch('/api/upload-image', { method: 'POST', body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Ошибка загрузки файла');
      const url = j.url || (Array.isArray(j.urls) && j.urls[0]) || null;
      onChange(url);
    } catch (e: any) {
      console.error(e);
      alert(e?.message || 'Ошибка загрузки файла');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  const isVideo = isVideoUrl(value || '');

  return (
    <div className="space-y-2">
      {value && (
        <div className="space-y-2">
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-black/80 flex items-center justify-center">
            {isVideo ? (
              <video
                src={value as string}
                controls
                className="w-full max-h-60 object-contain"
              />
            ) : (
              <img
                src={value as string}
                alt=""
                className="w-full max-h-60 object-cover"
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-xs text-red-600 underline"
          >
            Удалить файл
          </button>
        </div>
      )}

      <label className="inline-flex items-center gap-2 text-xs">
        <span className="rounded-lg border border-gray-300 bg-gray-50 px-3 py-1.5 cursor-pointer">
          {value ? 'Заменить файл' : 'Загрузить файл'}
        </span>
        <input
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={onFile}
          disabled={busy}
        />
        {busy && <span className="text-gray-500 text-[11px]">Загрузка…</span>}
      </label>
    </div>
  );
}

function isVideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)$/i.test(url.split('?')[0]);
}

function classNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}
