import React, { useEffect, useMemo, useRef, useState } from 'react';

type Category = {
  id: string;
  name: string;
  isActive: boolean;
  displayOrder: number;
  isMold?: boolean;
};

export default function AdminCategories() {
  const [items, setItems] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newActive, setNewActive] = useState(true);
  const [newIsMold, setNewIsMold] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editActive, setEditActive] = useState<boolean>(true);
  const [editIsMold, setEditIsMold] = useState<boolean>(false);

  const [savingOrder, setSavingOrder] = useState(false);
  const [saveOkAt, setSaveOkAt] = useState<number | null>(null);
  const saveTimer = useRef<NodeJS.Timeout | null>(null);

  const dragIndex = useRef<number | null>(null);

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function load() {
    try {
      setLoading(true);
      const res = await fetch('/api/categories');
      if (!res.ok) throw new Error(await res.text());
      const data: Category[] = await res.json();
      setItems(data);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    let arr = items.slice();
    if (s) {
      arr = arr.filter((c) => c.name.toLowerCase().includes(s));
    }
    return arr;
  }, [items, q]);

  function stableSort(arr: Category[]): Category[] {
    return arr
      .slice()
      .sort((a, b) => {
        if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
        return a.name.localeCompare(b.name, 'ru');
      });
  }

  // -------------------
  // helper: обновление категории на сервере без дублей
  // -------------------
  async function updateCategoryOnServer(cat: Category) {
    // Важно: обновление существующей категории делаем через PUT + id в query.
    // POST в /api/categories предназначен ТОЛЬКО для создания и иначе приводит к дублям.
    const payload = {
      name: cat.name,
      isActive: cat.isActive,
      displayOrder: cat.displayOrder,
      isMold: !!cat.isMold,
    };

    const res = await fetch(`/api/categories?id=${encodeURIComponent(cat.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(await res.text());
    }

    const updated: Category = await res.json();

    // Подстраиваем локальное состояние под то, что вернул сервер
    setItems((prev) =>
      prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)),
    );
  }

  // -------------------
  // Создание категории
  // -------------------
  async function createCategory() {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          isActive: newActive,
          isMold: newIsMold,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const created: Category = await res.json();

      setItems((prev) => {
        const next = prev.concat(created);
        return stableSort(next);
      });

      setNewName('');
      setNewActive(true);
      setNewIsMold(false);
    } catch (e: any) {
      alert(e?.message || 'Не удалось создать категорию');
    } finally {
      setCreating(false);
    }
  }

  // -------------------
  // Редактирование
  // -------------------
  function startEdit(cat: Category) {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditActive(!!cat.isActive);
    setEditIsMold(!!cat.isMold);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName('');
    setEditActive(true);
    setEditIsMold(false);
  }

  async function saveEdit() {
    if (!editingId || !editName.trim()) return;
    const id = editingId;

    const existing = items.find((c) => c.id === id);
    if (!existing) {
      alert('Категория не найдена в списке');
      return;
    }

    const updatedLocal: Category = {
      ...existing,
      name: editName.trim(),
      isActive: editActive,
      isMold: editIsMold,
    };

    // оптимистично обновляем локально
    setItems((prev) =>
      prev.map((c) => (c.id === id ? updatedLocal : c)),
    );

    try {
      await updateCategoryOnServer(updatedLocal);
      cancelEdit();
    } catch (e: any) {
      alert(e?.message || 'Не удалось сохранить изменения');
      // при ошибке лучше перезагрузить с сервера, чтобы не держать сломанное состояние
      load().catch(() => {});
    }
  }

  // -------------------
  // Удаление
  // -------------------
  async function deleteCategory(cat: Category) {
    if (
      !confirm(
        `Удалить категорию «${cat.name}»?\nЕсли к ней привязаны товары, сервер может вернуть ошибку.`,
      )
    ) {
      return;
    }
    try {
      const res = await fetch(
        `/api/categories?id=${encodeURIComponent(cat.id)}`,
        {
          method: 'DELETE',
        },
      );
      if (!res.ok) throw new Error(await res.text());
      setItems((prev) => prev.filter((c) => c.id !== cat.id));
    } catch (e: any) {
      alert(e?.message || 'Не удалось удалить категорию');
    }
  }

  // -------------------
  // Перетаскивание
  // -------------------
  function onDragStart(e: React.DragEvent<HTMLDivElement>, index: number) {
    dragIndex.current = index;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  }

  function onDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
  }

  async function saveOrder(ids: string[]) {
    try {
      const res = await fetch('/api/categories/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (!res.ok) throw new Error(await res.text());
      setSaveOkAt(Date.now());
    } catch (e: any) {
      alert(e?.message || 'Не удалось сохранить порядок');
    } finally {
      setSavingOrder(false);
    }
  }

  function triggerSaveOrder(ids: string[]) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSavingOrder(true);
    saveTimer.current = setTimeout(() => saveOrder(ids), 500);
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>, index: number) {
    e.preventDefault();
    const from = dragIndex.current;
    if (from == null || from === index) return;
    setItems((prev) => {
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      const dropIndex = index < 0 ? next.length : index;
      next.splice(dropIndex, 0, moved);
      triggerSaveOrder(next.map((x) => x.id));
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="border rounded px-3 py-2 min-w-[260px]"
          placeholder="Поиск по названию"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="ml-auto text-sm">
          {savingOrder && <span className="opacity-80">Сохраняю порядок…</span>}
          {!savingOrder && saveOkAt && (
            <span className="text-green-600">Порядок сохранён ✓</span>
          )}
        </div>
      </div>

      {/* Создание — без дерганья, только локальная вставка */}
      <div className="card p-4 transition-all">
        <div className="text-base font-medium mb-2">Создать категорию</div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="border rounded px-3 py-2 min-w-[260px]"
            placeholder="Название категории"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={newActive}
              onChange={(e) => setNewActive(e.target.checked)}
            />
            Активна
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={newIsMold}
              onChange={(e) => setNewIsMold(e.target.checked)}
            />
            Категория с плесенью
          </label>
          <button
            className="btn"
            onClick={createCategory}
            disabled={creating || !newName.trim()}
          >
            {creating ? 'Создание…' : 'Создать'}
          </button>
        </div>
      </div>

      {/* Список — drag&drop, inline-редактирование */}
      <div className="flex flex-col gap-2">
        {loading && <div className="text-sm opacity-70">Загрузка…</div>}
        {error && <div className="text-sm text-red-600">{error}</div>}

        {filtered.map((cat, idx) => {
          const isEditing = editingId === cat.id;
          return (
            <div
              key={cat.id}
              className="flex items-center gap-3 p-2 border rounded bg-white hover:bg-gray-50 transition-all"
              draggable
              onDragStart={(e) => onDragStart(e, idx)}
              onDragOver={onDragOver}
              onDrop={(e) => onDrop(e, idx)}
            >
              {/* Ручка перетаскивания */}
              <div className="cursor-grab select-none pr-2 text-gray-500">≡</div>

              {/* Контент/редактирование */}
              {!isEditing ? (
                <>
                  <div className="flex-1">
                    <div className="font-medium">{cat.name}</div>
                    <div className="text-xs text-gray-500">
                      Порядок: {cat.displayOrder}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={!!cat.isActive}
                      onChange={async (e) => {
                        const isActive = e.target.checked;

                        // оптимистичное обновление
                        const updatedLocal: Category = {
                          ...cat,
                          isActive,
                        };
                        setItems((prev) =>
                          prev.map((c) =>
                            c.id === cat.id ? updatedLocal : c,
                          ),
                        );

                        try {
                          await updateCategoryOnServer(updatedLocal);
                        } catch (err) {
                          alert('Не удалось обновить статус');
                          // откат + перезагрузка состояния
                          load().catch(() => {});
                        }
                      }}
                    />
                    Активна
                  </label>

                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={!!cat.isMold}
                      onChange={async (e) => {
                        const isMold = e.target.checked;

                        const updatedLocal: Category = {
                          ...cat,
                          isMold,
                        };
                        setItems((prev) =>
                          prev.map((c) =>
                            c.id === cat.id ? updatedLocal : c,
                          ),
                        );

                        try {
                          await updateCategoryOnServer(updatedLocal);
                        } catch (err) {
                          alert('Не удалось обновить флаг плесени');
                          load().catch(() => {});
                        }
                      }}
                    />
                    С плесенью
                  </label>

                  <button
                    className="btn-outline"
                    onClick={() => startEdit(cat)}
                  >
                    Редактировать
                  </button>
                  <button
                    className="btn-outline text-red-600 border-red-300 hover:bg-red-50"
                    onClick={() => deleteCategory(cat)}
                  >
                    Удалить
                  </button>
                </>
              ) : (
                <>
                  <input
                    className="border rounded px-3 py-2 flex-1"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={editActive}
                      onChange={(e) => setEditActive(e.target.checked)}
                    />
                    Активна
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={editIsMold}
                      onChange={(e) => setEditIsMold(e.target.checked)}
                    />
                    С плесенью
                  </label>
                  <button
                    className="btn"
                    onClick={saveEdit}
                    disabled={!editName.trim()}
                  >
                    Сохранить
                  </button>
                  <button
                    className="btn-outline"
                    onClick={cancelEdit}
                  >
                    Отмена
                  </button>
                </>
              )}
            </div>
          );
        })}

        {!loading && filtered.length === 0 && (
          <div className="text-sm opacity-70">Категории не найдены</div>
        )}
      </div>
    </div>
  );
}
