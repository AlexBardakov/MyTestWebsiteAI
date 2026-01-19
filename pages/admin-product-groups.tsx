// pages/admin-product-groups.tsx
import React, { useEffect, useMemo, useState } from 'react';

type Product = {
  id: string;
  name: string;
  categoryName?: string;
  isActive?: boolean;
};

type ProductGroup = {
  id: string;
  name: string;
  slug: string | null;
  isPublic: boolean;
  useInConstructor: boolean;
  basePercent: number;
  displayOrder: number;
  productIds: string[];
};

type FormState = {
  id: string | null;
  name: string;
  slug: string;
  isPublic: boolean;
  useInConstructor: boolean;
  basePercent: number;
  displayOrder: number;
  productIds: string[];
};

export default function AdminProductGroupsPage() {
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [groupSearch, setGroupSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [form, setForm] = useState<FormState | null>(null);

  // ----------------------
  // Загрузка данных
  // ----------------------
  useEffect(() => {
    loadAll().catch((e) => console.error(e));
  }, []);

  async function loadAll() {
    try {
      setLoading(true);
      setError(null);

      const [groupsRes, productsRes] = await Promise.all([
        fetch('/api/product-groups?includeProducts=1'),
        fetch('/api/products'),
      ]);

      if (!groupsRes.ok) throw new Error(await groupsRes.text());
      if (!productsRes.ok) throw new Error(await productsRes.text());

      const groupsData: ProductGroup[] = await groupsRes.json();
      const productsData: any[] = await productsRes.json();

      const normProducts: Product[] = productsData.map((p) => ({
        id: p.id,
        name: p.name,
        categoryName: p.category?.name || p.categoryName || '',
        isActive: p.isActive ?? true,
      }));

      setGroups(groupsData);
      setProducts(normProducts);
    } catch (e: any) {
      console.error(e);
      setError(e?.message || 'Ошибка загрузки данных');
    } finally {
      setLoading(false);
    }
  }

  // ----------------------
  // Вспомогательные данные
  // ----------------------
  const totalConstructorPercent = useMemo(
    () =>
      groups.reduce(
        (sum, g) => (g.useInConstructor ? sum + (g.basePercent || 0) : sum),
        0,
      ),
    [groups],
  );

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    let arr = groups.slice().sort((a, b) => {
      if (a.displayOrder !== b.displayOrder) {
        return a.displayOrder - b.displayOrder;
      }
      return a.name.localeCompare(b.name, 'ru');
    });
    if (q) {
      arr = arr.filter((g) => g.name.toLowerCase().includes(q));
    }
    return arr;
  }, [groups, groupSearch]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    let arr = products.slice().sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    if (q) {
      arr = arr.filter((p) => {
        if (p.name.toLowerCase().includes(q)) return true;
        if (p.categoryName && p.categoryName.toLowerCase().includes(q)) return true;
        return false;
      });
    }
    return arr;
  }, [products, productSearch]);

  // ----------------------
  // Работа с формой
  // ----------------------
  function startCreate() {
    const maxDisplayOrder =
      groups.reduce((max, g) => Math.max(max, g.displayOrder || 0), 0) || 0;

    setForm({
      id: null,
      name: '',
      slug: '',
      isPublic: true,
      useInConstructor: true,
      basePercent: 0,
      displayOrder: maxDisplayOrder + 10,
      productIds: [],
    });
  }

  function startEdit(g: ProductGroup) {
    setForm({
      id: g.id,
      name: g.name,
      slug: g.slug || '',
      isPublic: g.isPublic,
      useInConstructor: g.useInConstructor,
      basePercent: g.basePercent || 0,
      displayOrder: g.displayOrder || 0,
      productIds: g.productIds || [],
    });
  }

  function cancelForm() {
    setForm(null);
  }

  function updateForm<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function toggleProductInForm(productId: string) {
    setForm((prev) => {
      if (!prev) return prev;
      const exists = prev.productIds.includes(productId);
      return {
        ...prev,
        productIds: exists
          ? prev.productIds.filter((id) => id !== productId)
          : prev.productIds.concat(productId),
      };
    });
  }

  async function saveForm() {
    if (!form) return;
    if (!form.name.trim()) {
      alert('Введите название группы');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || null,
        isPublic: form.isPublic,
        useInConstructor: form.useInConstructor,
        basePercent: Number.isFinite(form.basePercent)
          ? form.basePercent
          : 0,
        displayOrder: form.displayOrder,
        productIds: form.productIds,
      };

      if (!form.id) {
        const res = await fetch('/api/product-groups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const text = await res.text();
        if (!res.ok) throw new Error(text);
        const created = JSON.parse(text);
        setGroups((prev) => prev.concat(created));
      } else {
        const res = await fetch(
          `/api/product-groups?id=${encodeURIComponent(form.id)}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
        );
        const text = await res.text();
        if (!res.ok) throw new Error(text);
        const updated = JSON.parse(text);
        setGroups((prev) =>
          prev.map((g) => (g.id === updated.id ? updated : g)),
        );
      }

      setForm(null);
    } catch (e: any) {
      alert(
        e?.message ||
          'Не удалось сохранить группу. Возможно, сумма basePercent превышает 100%.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteGroup(id: string) {
    if (!confirm('Удалить эту рекомендационную группу?')) return;
    setDeletingId(id);
    try {
      const res = await fetch(
        `/api/product-groups?id=${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) throw new Error(await res.text());
      setGroups((prev) => prev.filter((g) => g.id !== id));
    } catch (e: any) {
      alert(e?.message || 'Не удалось удалить группу');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 py-6 md:py-8 space-y-6">
      <div className="flex flex-wrap items-start gap-3">
        <div>
          <h1 className="text-2xl font-bold mb-1">
            Рекомендационные группы товаров
          </h1>
          <p className="text-sm text-gray-600 max-w-xl">
            Группы используются для дополнительных подборок в каталоге и для
            конструктора сырной тарелки. Один товар может входить в несколько
            групп.
          </p>
        </div>
        <div className="ml-auto">
          <button className="btn" onClick={startCreate}>
            + Создать группу
          </button>
        </div>
      </div>

      <div className="p-4 border rounded-xl bg-white flex flex-wrap items-center gap-3">
        <div className="text-sm">
          Суммарный basePercent по группам с флагом{' '}
          <span className="font-semibold">«Использовать в конструкторе»</span>:
        </div>
        <div
          className={`text-lg font-semibold px-3 py-1 rounded ${
            totalConstructorPercent > 100
              ? 'bg-red-50 text-red-700'
              : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          {totalConstructorPercent}%
        </div>
        {totalConstructorPercent > 100 && (
          <div className="text-xs text-red-600">
            Сумма не должна превышать 100%, иначе сохранение группы может
            завершиться ошибкой.
          </div>
        )}
      </div>

      {error && (
        <div className="text-sm text-red-600 border border-red-200 rounded p-3 bg-red-50">
          {error}
        </div>
      )}

      {/* Форма создания/редактирования группы */}
      {form && (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)] p-4 border rounded-xl bg-white">
          <div className="space-y-4">
            <div className="text-base font-semibold">
              {form.id ? 'Редактирование группы' : 'Создание группы'}
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium">
                Название группы
              </label>
              <input
                className="w-full border rounded px-3 py-2"
                value={form.name}
                onChange={(e) => updateForm('name', e.target.value)}
                placeholder="Например, «Для сырной тарелки»"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium">
                Slug (опционально)
              </label>
              <input
                className="w-full border rounded px-3 py-2"
                value={form.slug}
                onChange={(e) => updateForm('slug', e.target.value)}
                placeholder="Например, cheese-board"
              />
              <p className="text-xs text-gray-500">
                Используется только для внутренних нужд/ссылок. Можно оставить
                пустым.
              </p>
            </div>

            <div className="flex flex-wrap gap-4 mt-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isPublic}
                  onChange={(e) => updateForm('isPublic', e.target.checked)}
                />
                Публичная (показывать в каталоге)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.useInConstructor}
                  onChange={(e) =>
                    updateForm('useInConstructor', e.target.checked)
                  }
                />
                Использовать в конструкторе
              </label>
            </div>

            <div className="grid grid-cols-[1.1fr_0.9fr] gap-4 mt-3">
              <div className="space-y-1">
                <label className="block text-sm font-medium">
                  Базовый процент для конструктора
                </label>
                <input
                  type="number"
                  className="w-full border rounded px-3 py-2"
                  value={form.basePercent}
                  onChange={(e) =>
                    updateForm('basePercent', Number(e.target.value) || 0)
                  }
                  min={0}
                  max={100}
                />
                <p className="text-xs text-gray-500">
                  Какую долю от общего количества сыров должна давать эта
                  группа (0–100). Сумма по всем конструкторным группам не должна
                  превышать 100%.
                </p>
              </div>
              <div className="space-y-1">
                <label className="block text-sm font-medium">
                  Порядок отображения
                </label>
                <input
                  type="number"
                  className="w-full border rounded px-3 py-2"
                  value={form.displayOrder}
                  onChange={(e) =>
                    updateForm('displayOrder', Number(e.target.value) || 0)
                  }
                />
                <p className="text-xs text-gray-500">
                  Меньше число — выше в списке.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 mt-4">
              <button
                className="btn"
                onClick={saveForm}
                disabled={saving || !form.name.trim()}
              >
                {saving ? 'Сохранение…' : 'Сохранить группу'}
              </button>
              <button
                className="btn-outline"
                type="button"
                onClick={cancelForm}
                disabled={saving}
              >
                Отмена
              </button>
            </div>
          </div>

          {/* Выбор товаров для группы */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="text-sm font-medium">Товары в группе</div>
              <span className="text-xs text-gray-500">
                Выбрано: {form.productIds.length}
              </span>
            </div>
            <input
              className="w-full border rounded px-3 py-2"
              placeholder="Поиск по названию или категории"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
            />
            <div className="max-h-[360px] overflow-auto border rounded-md divide-y">
              {filteredProducts.map((p) => {
                const checked = form.productIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProductInForm(p.id)}
                    />
                    <div className="flex flex-col">
                      <span className="font-medium text-gray-900">
                        {p.name}
                        {!p.isActive && (
                          <span className="ml-2 text-xs text-red-500">
                            (неактивен)
                          </span>
                        )}
                      </span>
                      {p.categoryName && (
                        <span className="text-xs text-gray-500">
                          {p.categoryName}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
              {filteredProducts.length === 0 && (
                <div className="px-3 py-2 text-xs text-gray-500">
                  Товары не найдены
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Список групп */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="border rounded px-3 py-2 min-w-[260px]"
            placeholder="Поиск по названиям групп"
            value={groupSearch}
            onChange={(e) => setGroupSearch(e.target.value)}
          />
          <div className="text-xs text-gray-500">
            Всего групп: {groups.length}
          </div>
        </div>

        {loading && (
          <div className="text-sm text-gray-600">Загрузка групп…</div>
        )}

        {!loading && filteredGroups.length === 0 && (
          <div className="text-sm text-gray-600">
            Рекомендационные группы пока не созданы.
          </div>
        )}

        <div className="space-y-2">
          {filteredGroups.map((g) => {
            const inConstructor = g.useInConstructor;
            const base = g.basePercent || 0;
            const productCount = g.productIds?.length || 0;
            return (
              <div
                key={g.id}
                className="flex flex-wrap items-center gap-3 p-3 border rounded-xl bg-white hover:bg-gray-50 transition-all"
              >
                <div className="flex-1 min-w-[180px]">
                  <div className="font-medium">{g.name}</div>
                  <div className="text-xs text-gray-500 space-x-2">
                    <span>Порядок: {g.displayOrder}</span>
                    {g.slug && <span>Slug: {g.slug}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={
                      g.isPublic
                        ? 'px-2 py-1 rounded-full bg-emerald-50 text-emerald-700'
                        : 'px-2 py-1 rounded-full bg-gray-100 text-gray-600'
                    }
                  >
                    {g.isPublic ? 'Публичная' : 'Только внутренняя'}
                  </span>
                  <span
                    className={
                      inConstructor
                        ? 'px-2 py-1 rounded-full bg-amber-50 text-amber-800'
                        : 'px-2 py-1 rounded-full bg-gray-100 text-gray-600'
                    }
                  >
                    {inConstructor
                      ? `В конструкторе (${base}%)`
                      : 'Не используется в конструкторе'}
                  </span>
                  <span className="px-2 py-1 rounded-full bg-blue-50 text-blue-700">
                    Товаров: {productCount}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    className="btn-outline text-sm"
                    onClick={() => startEdit(g)}
                  >
                    Редактировать
                  </button>
                  <button
                    className="btn-outline text-sm text-red-600 border-red-300 hover:bg-red-50"
                    onClick={() => deleteGroup(g.id)}
                    disabled={deletingId === g.id}
                  >
                    {deletingId === g.id ? 'Удаление…' : 'Удалить'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
