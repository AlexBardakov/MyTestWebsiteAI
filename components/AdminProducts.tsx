import React, { useEffect, useMemo, useRef, useState } from 'react';

type Category = {
  id: string;
  name: string;
  isActive?: boolean;
  displayOrder?: number;
};

export type Product = {
  id: string;
  name: string;
  sigmaName?: string | null;
  article?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  priceRub: number;
  unit: 'kg' | 'pcs';
  remainder: number;
  isActive?: boolean;
  displayOrder?: number;
  categoryId: string;
  avgPackWeightGrams?: number | null;
};

type Props = {
  categories: Category[];
  fetchProducts: () => Promise<Product[]>;
  createProduct: (payload: Partial<Product>) => Promise<void>;
  updateProduct: (id: string, patch: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
};

function Modal({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: React.ReactNode; title: string; }) {
  const escRef = useRef<(e: KeyboardEvent) => void>();
  useEffect(() => {
    escRef.current = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    if (open) document.addEventListener('keydown', escRef.current);
    return () => { if (escRef.current) document.removeEventListener('keydown', escRef.current); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center" aria-modal="true" role="dialog" onMouseDown={onClose}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[1px]" />
      <div className="relative z-50 w-[min(880px,92vw)] max-h-[90vh] overflow-auto rounded-2xl bg-white shadow-2xl border p-5 animate-[fadeIn_.15s_ease-out]" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <div className="text-lg font-semibold">{title}</div>
          <button className="px-2 py-1 rounded hover:bg-gray-100" aria-label="Закрыть" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl shadow bg-black text-white text-sm">{text}</div>;
}

type FormState = Partial<Product>;

const UPLOAD_URL = '/api/upload-image';

export default function AdminProducts({ categories, fetchProducts, createProduct, updateProduct, deleteProduct }: Props) {
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [cat, setCat] = useState<'all' | string>('all');

  const [isModalOpen, setModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState('Новый товар');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({ unit: 'kg', isActive: true });

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<NodeJS.Timeout | null>(null);
  function showToast(message: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), 1600);
  }

  // --- загрузка изображения (как на главной: FormData -> /api/upload-image)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  async function uploadFile(file: File): Promise<string> {
    const fd = new FormData();
    fd.append('file', file);
    setUploading(true);
    setUploadErr(null);
    try {
      const res = await fetch(UPLOAD_URL, { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Upload failed');
      const j = await res.json();
      const url = j.url || j.Location || j.location || j.path || j.secure_url;
      if (!url) throw new Error('No URL returned');
      return url as string;
    } finally {
      setUploading(false);
    }
  }

  function openFilePicker() {
    setUploadErr(null);
    fileInputRef.current?.click();
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp|gif|avif)$/i.test(f.type)) {
      setUploadErr('Разрешены изображения: PNG/JPG/WEBP/GIF/AVIF');
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setUploadErr('Файл больше 10 МБ');
      return;
    }
    try {
      const url = await uploadFile(f);
      setForm((prev) => ({ ...prev, imageUrl: String(url) }));
      showToast('Изображение загружено');
    } catch {
      setUploadErr('Не удалось загрузить изображение');
    }
  }

  useEffect(() => { load().catch(() => {}); }, []);
  async function load() {
    try {
      setLoading(true);
      const list = await fetchProducts();
      setItems(list);
    } catch (e: any) {
      setErr(e?.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  function setField<K extends keyof FormState>(key: K, val: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  function openCreate() {
    setEditingId(null);
    setForm({
      unit: 'kg', isActive: true, categoryId: categories[0]?.id,
      avgPackWeightGrams: 0, priceRub: undefined, name: '', remainder: 0,
      imageUrl: null,
    });
    setModalTitle('Новый товар');
    setModalOpen(true);
  }
  function openEdit(p: Product) {
    setEditingId(p.id);
    setForm({
      id: p.id, name: p.name, sigmaName: p.sigmaName ?? undefined, article: p.article ?? undefined,
      description: p.description ?? undefined, imageUrl: p.imageUrl ?? null, priceRub: p.priceRub,
      unit: p.unit, remainder: p.remainder, isActive: p.isActive ?? true, displayOrder: p.displayOrder,
      categoryId: p.categoryId, avgPackWeightGrams: p.avgPackWeightGrams ?? 0,
    });
    setModalTitle('Редактирование товара');
    setModalOpen(true);
  }

  async function saveModal() {
    if (!form.name || !form.unit || !form.categoryId || typeof form.priceRub !== 'number') {
      showToast('Заполните обязательные поля');
      return;
    }

    // ✅ Сформируем imageUrl строго:
    // - непустая строка — отправляем строку;
    // - null — явное удаление;
    // - undefined — не шлём поле совсем (оставляем как есть).
    const payload: Partial<Product> = {
      ...form,
      imageUrl:
        typeof form.imageUrl === 'string' && form.imageUrl.trim()
          ? form.imageUrl.trim()
          : (form.imageUrl === null ? null : undefined),
    };

    if (payload.unit === 'pcs') payload.avgPackWeightGrams = 0;

    try {
      if (editingId) {
        await updateProduct(editingId, payload);
        await load();
        showToast('Товар обновлён');
      } else {
        await createProduct(payload);
        await load();
        showToast('Товар создан');
      }
      setModalOpen(false);
    } catch {
      showToast('Ошибка сохранения');
    }
  }

  // --- Остаток
  const [remainderEditId, setRemainderEditId] = useState<string | null>(null);
  const [remainderDraft, setRemainderDraft] = useState<number>(0);
  const [savingRemainder, setSavingRemainder] = useState<string | null>(null);

  function startRemainderEdit(p: Product) {
    setRemainderEditId(p.id);
    setRemainderDraft(p.remainder);
  }
  function cancelRemainderEdit() {
    setRemainderEditId(null);
  }
  async function saveRemainder(p: Product) {
    try {
      setSavingRemainder(p.id);
      const qty = Math.max(0, Math.round(remainderDraft || 0));
      await updateProduct(p.id, { remainder: qty });
      setItems((prev) => prev.map((x) => (x.id === p.id ? { ...x, remainder: qty } : x)));
      showToast('Остаток обновлён');
      setRemainderEditId(null);
    } catch {
      showToast('Не удалось обновить остаток');
    } finally {
      setSavingRemainder(null);
    }
  }

  // --- Видимость
  const [savingActiveId, setSavingActiveId] = useState<string | null>(null);
  async function toggleActive(p: Product) {
    const next = !(p.isActive ?? true);
    setItems((prev) => prev.map((x) => (x.id === p.id ? { ...x, isActive: next } : x))); // оптимистично
    setSavingActiveId(p.id);
    try {
      await updateProduct(p.id, { isActive: next });
      showToast(next ? 'Показывается в каталоге' : 'Скрыт из каталога');
    } catch {
      setItems((prev) => prev.map((x) => (x.id === p.id ? { ...x, isActive: !next } : x))); // откат
      showToast('Не удалось изменить видимость');
    } finally {
      setSavingActiveId(null);
    }
  }

  const filtered = useMemo(() => {
    let arr = items.slice();
    if (cat !== 'all') arr = arr.filter((p) => p.categoryId === cat);
    const s = q.trim().toLowerCase();
    if (s) arr = arr.filter((p) => [p.name, p.sigmaName, p.article].filter(Boolean).join(' ').toLowerCase().includes(s));
    return arr.sort((a, b) => a.name.localeCompare(b.name));
  }, [items, q, cat]);

  return (
    <div className="flex flex-col gap-6">
      <Toast text={toast} />

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" onClick={openCreate}>+ Новый товар</button>
        <input className="border rounded px-3 py-2" placeholder="Поиск..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="border rounded px-3 py-2" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">Все категории</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="ml-auto text-sm opacity-70">{loading ? 'Обновляю…' : `${filtered.length} поз.`}</div>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((p) => {
          const editingStock = remainderEditId === p.id;
          const isSavingStock = savingRemainder === p.id;
          const isTogglingActive = savingActiveId === p.id;
          return (
            <div key={p.id} className="card p-3">
              <div className="flex items-center gap-3">
                <img src={p.imageUrl || '/no-image.svg'} alt={p.name} className="w-20 h-20 rounded border object-cover" />
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{p.name}</div>
                  <div className="text-sm text-gray-600 truncate">
                    {p.priceRub} ₽ / {p.unit === 'kg' ? 'кг' : 'шт'}
                  </div>

                  {!editingStock ? (
                    <div className="text-sm text-gray-600">
                      Остаток:{' '}
                      {p.unit === 'kg' ? `${(p.remainder / 1000).toFixed(2)} кг` : `${p.remainder} шт`}
                      <button className="ml-2 text-xs px-2 py-0.5 rounded border hover:bg-gray-50" onClick={() => startRemainderEdit(p)} title="Изменить остаток вручную">
                        Изм.
                      </button>
                    </div>
                  ) : (
                    <div className="mt-1 flex items中心 gap-2">
                      <input
                        type="number"
                        className="border rounded px-3 py-1 w-32"
                        value={remainderDraft}
                        onChange={(e) => setRemainderDraft(Number(e.target.value || 0))}
                        min={0}
                        step={p.unit === 'kg' ? 50 : 1}
                      />
                      <span className="text-sm text-gray-600">{p.unit === 'kg' ? 'г' : 'шт'}</span>
                      <button className="btn" onClick={() => saveRemainder(p)} disabled={isSavingStock}>
                        {isSavingStock ? 'Сохраняю…' : 'Сохранить'}
                      </button>
                      <button className="btn-outline" onClick={cancelRemainderEdit} disabled={isSavingStock}>Отмена</button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  onClick={() => toggleActive(p)}
                  className={`px-3 py-1 rounded-full border text-sm transition
                    ${p.isActive ? 'bg-green-50 border-green-300 text-green-700 hover:bg-green-100' : 'bg-gray-50 border-gray-300 text-gray-700 hover:bg-gray-100'}
                  `}
                  title={p.isActive ? 'Скрыть из каталога' : 'Показывать в каталоге'}
                  disabled={savingActiveId === p.id}
                >
                  {savingActiveId === p.id ? '…' : (p.isActive ? 'Показывается' : 'Скрыт')}
                </button>

                <button className="btn" onClick={() => openEdit(p)}>Редактировать</button>

                <button
  className="btn-danger ml-auto"
  onClick={async () => {
    if (!confirm('Удалить товар?')) return;
    try {
      await deleteProduct(p.id);
      await load();
      showToast('Товар удалён');
    } catch (e: any) {
      const msg = (e?.message || '').toString();
      // FK-конфликт: товар используется в заказах → архивируем и чистим служебные поля
      if (/P2003/i.test(msg) || /Foreign key/i.test(msg) || /constraint/i.test(msg) || /409/.test(msg)) {
        try {
          await updateProduct(p.id, {
            isActive: false,
            article: null,     // очистить артикул
            sigmaName: null,   // очистить название в Sigma
          });
          await load();
          showToast('Товар используется в заказах — скрыт и очищен артикул/Sigma');
        } catch {
          showToast('Не удалось архивировать товар');
        }
      } else {
        showToast('Ошибка удаления');
      }
    }
  }}
>
  Удалить
</button>

              </div>
            </div>
          );
        })}
      </div>

      <Modal open={isModalOpen} onClose={() => setModalOpen(false)} title={modalTitle}>
        <div className="grid md:grid-cols-2 gap-4">
          {/* --- Окошко изображения --- */}
          <div className="md:col-span-2">
            <div className="text-sm text-gray-600 mb-1">Изображение товара</div>
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={form.imageUrl || '/no-image.svg'}
                alt="preview"
                className="w-24 h-24 object-cover rounded border"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="px-3 py-2 rounded border bg-white hover:bg-gray-50"
                  onClick={openFilePicker}
                  disabled={uploading}
                  title="Загрузить/заменить изображение"
                >
                  {uploading ? 'Загрузка…' : (form.imageUrl ? 'Заменить…' : 'Загрузить…')}
                </button>
                {form.imageUrl ? (
                  <button
                    type="button"
                    className="px-3 py-2 rounded border hover:bg-gray-50"
                    onClick={() => setField('imageUrl', null)}
                    disabled={uploading}
                    title="Удалить изображение"
                  >
                    Удалить
                  </button>
                ) : null}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={onPickFile}
                />
              </div>
            </div>
            {uploadErr && <div className="text-xs text-red-600 mt-1">{uploadErr}</div>}
            <div className="text-xs text-gray-500 mt-1">PNG/JPG/WEBP/GIF/AVIF до 10&nbsp;МБ.</div>
          </div>

          {/* Остальные поля — без изменений */}
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Название *</span>
            <input className="border rounded px-3 py-2" value={form.name || ''} onChange={(e) => setField('name', e.target.value)} />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Категория *</span>
            <select className="border rounded px-3 py-2" value={form.categoryId || ''} onChange={(e) => setField('categoryId', e.target.value)}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>

          <label className="flex flex-col gap-1 md:col-span-2">
            <span className="text-sm text-gray-600">Описание</span>
            <textarea className="border rounded px-3 py-2 min-h-[96px]" value={form.description || ''} onChange={(e) => setField('description', e.target.value)} />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Единица *</span>
            <select className="border rounded px-3 py-2" value={form.unit || 'kg'} onChange={(e) => setField('unit', e.target.value as 'kg' | 'pcs')}>
              <option value="kg">Килограмм</option>
              <option value="pcs">Штука</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Цена (₽ за кг/шт) *</span>
            <input type="number" className="border rounded px-3 py-2" value={typeof form.priceRub === 'number' ? form.priceRub : ''} onChange={(e) => setField('priceRub', Number(e.target.value || 0))} />
          </label>

          {form.unit === 'kg' && (
            <label className="flex flex-col gap-1">
              <span className="text-sm text-gray-600">Средний вес кусочка (г)</span>
              <input
                type="number"
                className="border rounded px-3 py-2"
                value={typeof form.avgPackWeightGrams === 'number' ? form.avgPackWeightGrams : 0}
                onChange={(e) => setField('avgPackWeightGrams', Math.max(0, Math.round(Number(e.target.value || 0))))}
                placeholder="Напр., 200"
              />
              <span className="text-xs text-gray-500">Для unit='pcs' не используется.</span>
            </label>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Артикул</span>
            <input className="border rounded px-3 py-2" value={form.article || ''} onChange={(e) => setField('article', e.target.value)} placeholder="SKU" />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Название в Sigma</span>
            <input className="border rounded px-3 py-2" value={form.sigmaName || ''} onChange={(e) => setField('sigmaName', e.target.value)} />
          </label>

          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.isActive ?? true} onChange={(e) => setField('isActive', e.target.checked)} />
            <span className="text-sm">Показывать в каталоге</span>
          </label>

          <div className="md:col-span-2">
            <div className="text-sm text-gray-600 mb-1">Остаток (ручная установка)</div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                className="border rounded px-3 py-2 w-40"
                value={typeof form.remainder === 'number' ? form.remainder : 0}
                onChange={(e) => setField('remainder', Math.max(0, Math.round(Number(e.target.value || 0))))}
                min={0}
                step={form.unit === 'kg' ? 50 : 1}
              />
              <span className="text-sm text-gray-600">{form.unit === 'kg' ? 'г' : 'шт'}</span>
            </div>
          </div>
        </div>

        <div className="flex gap-2 mt-5">
          <button className="btn" onClick={saveModal}>Сохранить</button>
          <button className="btn-outline" onClick={() => setModalOpen(false)}>Отмена</button>
        </div>
      </Modal>
    </div>
  );
}
