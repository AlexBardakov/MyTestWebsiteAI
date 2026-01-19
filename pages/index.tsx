// pages/index.tsx
import Head from 'next/head';
import React, { useEffect, useRef, useState } from 'react';
import prisma from '../lib/prisma';
import { GetServerSideProps } from 'next';

type BlockKind = 'TEXT' | 'IMAGE_LEFT' | 'IMAGE_RIGHT' | 'GALLERY';

type Block = {
  id: string;
  page: string;
  kind: BlockKind;
  displayOrder: number;
  data: any; // { text?, imageUrl?, images?, align?, width?, joinPrev?, joinNext?, fontWeight?, fontItalic?, fontSize? }
};

type Props = { initial: Block[] };

const UPLOAD_URL = '/api/upload-image';

/* ----------------------------- Модалки/утилиты ----------------------------- */

function Modal({
  open,
  onClose,
  children,
  title,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title: string;
}) {
  const esc = useRef<(e: KeyboardEvent) => void>();
  useEffect(() => {
    esc.current = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    if (open) document.addEventListener('keydown', esc.current!);
    return () => esc.current && document.removeEventListener('keydown', esc.current);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center" onMouseDown={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div
        className="relative z-50 w-[min(900px,92vw)] max-h-[90vh] overflow-auto rounded-2xl bg-white shadow-2xl border p-5"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="text-lg font-semibold">{title}</div>
          <button className="px-2 py-1 rounded hover:bg-gray-100" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Lightbox({
  open,
  images,
  index,
  onClose,
  onPrev,
  onNext,
}: {
  open: boolean;
  images: string[];
  index: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const esc = useRef<(e: KeyboardEvent) => void>();
  useEffect(() => {
    esc.current = (e: KeyboardEvent) => {
      if (!open) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };
    document.addEventListener('keydown', esc.current);
    return () => esc.current && document.removeEventListener('keydown', esc.current as any);
  }, [open, onClose, onPrev, onNext]);

  if (!open) return null;
  const src = images[index] || '';

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/90" onClick={onClose} />
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <img src={src} alt="" className="max-w-[92vw] max-h-[92vh] object-contain" />
      </div>
      {images.length > 1 && (
        <>
          <button
            className="group absolute left-4 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 ring-1 ring-white/30"
            onClick={onPrev}
            aria-label="Предыдущая"
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6 text-white">
              <path d="M15 19l-7-7 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
          <button
            className="group absolute right-4 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 ring-1 ring-white/30"
            onClick={onNext}
            aria-label="Следующая"
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6 text-white">
              <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </>
      )}
      <button
        className="absolute top-4 right-4 inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white ring-1 ring-white/30"
        onClick={onClose}
      >
        Закрыть
      </button>
    </div>
  );
}

/* ----------------------------------- Page ---------------------------------- */

export default function AboutPage({ initial }: Props) {
  const [blocks, setBlocks] = useState<Block[]>(initial);
  const [canEdit, setCanEdit] = useState<boolean>(false);

  // admin check
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/whoami');
        const j = await r.json();
        setCanEdit(Boolean(j?.isAdmin));
      } catch {
        setCanEdit(false);
      }
    })();
  }, []);

  // editor modal state
  const [editOpen, setEditOpen] = useState(false);
  const [editBlock, setEditBlock] = useState<Block | null>(null);
  const [form, setForm] = useState<any>({});
  const [uploading, setUploading] = useState(false);

  // order saving
  const [savingOrder, setSavingOrder] = useState(false);

  // lightbox
  const [lbOpen, setLbOpen] = useState(false);
  const [lbImages, setLbImages] = useState<string[]>([]);
  const [lbIndex, setLbIndex] = useState(0);

  function openEditor(b: Block) {
    setEditBlock(b);
    setForm({
      fontWeight: b.data?.fontWeight ?? 'normal',
      fontItalic: !!b.data?.fontItalic,
      fontSize: b.data?.fontSize ?? 'base',
      ...b.data,
    });
    setEditOpen(true);
  }

  async function safeJson<T = any>(res: Response): Promise<T | null> {
    try { return await res.json(); } catch { return null; }
  }

  async function reloadBlocks() {
    const urls = ['/api/page-blocks?page=about', '/api/page-blocks'];
    for (const u of urls) {
      try {
        const r = await fetch(u);
        if (!r.ok) continue;
        const j = await safeJson<Block[]>(r);
        if (Array.isArray(j)) { setBlocks(j.sort((a,b)=>a.displayOrder-b.displayOrder)); return; }
      } catch {}
    }
  }

  async function saveEditor() {
    if (!editBlock) return;
    const payload = JSON.stringify({ data: form, kind: editBlock.kind });
    const methods: Array<'PATCH' | 'POST'> = ['PATCH', 'POST'];

    for (const method of methods) {
      try {
        const res = await fetch(`/api/page-blocks/${editBlock.id}`, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: payload,
        });
        if (!res.ok) continue;
        const saved = await safeJson<Block>(res);
        if (saved && saved.id) {
          setBlocks((prev) => prev.map((x) => (x.id === saved.id ? saved : x)).sort((a,b)=>a.displayOrder-b.displayOrder));
        } else {
          await reloadBlocks();
        }
        setEditOpen(false);
        return;
      } catch {}
    }
    alert('Не удалось сохранить блок');
  }

  async function create(kind: BlockKind) {
    try {
      const res = await fetch('/api/page-blocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, data: defaultData(kind) }),
      });
      if (!res.ok) throw new Error(String(res.status));
      // некоторые бэки возвращают список, некоторые — пусто
      const j = await safeJson<Block[] | Block>(res);
      if (Array.isArray(j)) setBlocks(j.sort((a,b)=>a.displayOrder-b.displayOrder));
      else await reloadBlocks();
    } catch {
      alert('Не удалось создать блок (проверь доступ)');
    }
  }

  async function remove(id: string) {
    if (!confirm('Удалить этот блок?')) return;
    try {
      const res = await fetch(`/api/page-blocks/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(String(res.status));
      setBlocks((prev) => prev.filter((x) => x.id !== id));
    } catch {
      alert('Не удалось удалить');
    }
  }

  function defaultData(kind: BlockKind) {
    const fontDefaults = { fontWeight: 'normal', fontItalic: false, fontSize: 'base' };
    switch (kind) {
      case 'TEXT':
        return { text: 'Новый текстовый блок', width: 'narrow', align: 'left', joinPrev: false, joinNext: false, ...fontDefaults };
      case 'IMAGE_LEFT':
        return { imageUrl: '', text: 'Текст к изображению слева', align: 'left', joinPrev: false, joinNext: false, ...fontDefaults };
      case 'IMAGE_RIGHT':
        return { imageUrl: '', text: 'Текст к изображению справа', align: 'left', joinPrev: false, joinNext: false, ...fontDefaults };
      case 'GALLERY':
        return { images: [] as string[], joinPrev: false, joinNext: false };
    }
  }

  // типографика: классы
  function alignClass(a?: string) {
    switch ((a || 'left') as string) {
      case 'center': return 'text-center';
      case 'right': return 'text-right';
      case 'justify': return 'text-justify';
      default: return 'text-left';
    }
  }
  function weightClass(w?: string) {
    switch ((w || 'normal') as string) {
      case 'medium': return 'font-medium';
      case 'bold': return 'font-bold';
      default: return 'font-normal';
    }
  }
  function sizeClass(s?: string) {
    switch ((s || 'base') as string) {
      case 'sm': return 'text-sm';
      case 'lg': return 'text-lg';
      case 'xl': return 'text-xl';
      case '2xl': return 'text-2xl';
      default: return 'text-base';
    }
  }

  /* --------------------------- Перемещение блоков --------------------------- */

  // “Перенумерация” displayOrder шагом 10 и сохранение на бек
  async function persistOrder(ordered: Block[]) {
    setSavingOrder(true);
    try {
      // назначим новые порядки кратные 10
      const updates = ordered.map((b, i) => ({
        id: b.id,
        displayOrder: (i + 1) * 10,
      }));
      // оптимистично проставим в состоянии
      setBlocks((prev) =>
        prev
          .map((x) => {
            const u = updates.find((uu) => uu.id === x.id);
            return u ? { ...x, displayOrder: u.displayOrder } : x;
          })
          .sort((a, b) => a.displayOrder - b.displayOrder)
      );
      // отправим PATCH'и (последовательно, чтобы не забить бэкенд)
      for (const u of updates) {
        try {
          await fetch(`/api/page-blocks/${u.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ displayOrder: u.displayOrder }),
          });
        } catch {}
      }
    } finally {
      setSavingOrder(false);
      // контрольная синхронизация
      await reloadBlocks();
    }
  }

  function moveBlock(id: string, dir: 'up' | 'down') {
    const idx = blocks.findIndex((b) => b.id === id);
    if (idx < 0) return;
    if (dir === 'up' && idx === 0) return;
    if (dir === 'down' && idx === blocks.length - 1) return;

    const next = blocks.slice();
    const swapWith = dir === 'up' ? idx - 1 : idx + 1;
    [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
    persistOrder(next);
  }

  // загрузка файлов для блоков
  async function uploadFile(file: File): Promise<string> {
    const fd = new FormData();
    fd.append('file', file);
    setUploading(true);
    try {
      const res = await fetch(UPLOAD_URL, { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Upload failed');
      const j = await res.json();
      const url = j.url || j.Location || j.location || j.path || j.secure_url;
      if (!url) throw new Error('No URL returned');
      return url;
    } finally {
      setUploading(false);
    }
  }

  function Uploader({
    onDone,
    multiple = false,
    label = 'Загрузить файл',
  }: {
    onDone: (urls: string[]) => void;
    multiple?: boolean;
    label?: string;
  }) {
    return (
      <label
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 transition cursor-pointer ${
          uploading ? 'opacity-60 pointer-events-none' : ''
        }`}
      >
        <input
          type="file"
          accept="image/*"
          multiple={multiple}
          className="hidden"
          onChange={async (e) => {
            const files = e.target.files;
            if (!files || files.length === 0) return;
            const out: string[] = [];
            for (let i = 0; i < files.length; i++) out.push(await uploadFile(files[i]));
            onDone(out);
            e.currentTarget.value = '';
          }}
        />
        {uploading ? 'Загрузка…' : label}
      </label>
    );
  }

  /* ------------------------------- Рендер ------------------------------- */

  return (
    <>
      <Head>
        <title>О нас — Four Kings</title>
      </Head>

      <div className="min-h-screen bg-gradient-to-b from-amber-50/50 to-white text-black">
        <div className="max-w-6xl mx-auto px-6 py-8">
          <div className="rounded-2xl border border-amber-100 bg-white/75 backdrop-blur supports-[backdrop-filter]:bg-white/60 shadow-sm p-5 mb-6">
            <h1 className="text-3xl font-bold text-neutral-900">О нас</h1>
            <div className="h-1 w-16 rounded-full bg-amber-400 mt-2" />
            {canEdit && <div className="text-xs text-neutral-500 mt-1">Режим редактирования включён.</div>}
          </div>

          {/* Блоки (панелей добавления между блоками больше нет) */}
          {blocks
            .slice()
            .sort((a, b) => a.displayOrder - b.displayOrder)
            .map((b, idx, arr) => {
              const prev = arr[idx - 1];
              const next = arr[idx + 1];
              const joinTop = Boolean(b.data?.joinPrev) || Boolean(prev?.data?.joinNext);
              const joinBottom = Boolean(b.data?.joinNext) || Boolean(next?.data?.joinPrev);
              const sectionMb = joinBottom ? 'mb-0' : 'mb-8';

              return (
                <section key={b.id} className={`scroll-mt-24 ${sectionMb}`}>
                  <BlockView
                    block={b}
                    admin={canEdit}
                    onEdit={() => openEditor(b)}
                    onDelete={() => remove(b.id)}
                    onMoveUp={() => moveBlock(b.id, 'up')}
                    onMoveDown={() => moveBlock(b.id, 'down')}
                    canMoveUp={idx > 0}
                    canMoveDown={idx < arr.length - 1}
                    savingOrder={savingOrder}
                    alignClass={alignClass}
                    weightClass={weightClass}
                    sizeClass={sizeClass}
                    joinTop={joinTop}
                    joinBottom={joinBottom}
                  />
                </section>
              );
            })}

          {/* Панель добавления — только внизу */}
          {canEdit && (
            <div className="my-6">
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2">
                <div className="text-xs text-amber-800">Добавить блок:</div>
                <button className="chip" onClick={() => create('TEXT')}>Текст</button>
                <button className="chip" onClick={() => create('IMAGE_LEFT')}>Фото + текст</button>
                <button className="chip" onClick={() => create('IMAGE_RIGHT')}>Текст + фото</button>
                <button className="chip" onClick={() => create('GALLERY')}>Галерея</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Модалка редактирования */}
      <Modal open={!!editOpen} onClose={() => setEditOpen(false)} title="Редактирование блока">
        {editBlock && (
          <EditorForm
            editBlock={editBlock}
            form={form}
            setForm={setForm}
            saveEditor={saveEditor}
            uploading={uploading}
            Uploader={Uploader}
          />
        )}
      </Modal>

      {/* Утилити-классы */}
      <style jsx global>{`
        .chip {
          padding: 0.4rem 0.75rem;
          border-radius: 9999px;
          border: 1px solid rgb(253 230 138);
          background: rgba(254 243 199 / 0.7);
          color: rgb(146 64 14);
          font-size: 0.875rem;
          transition: background 0.15s ease;
        }
        .chip:hover { background: rgb(254 240 138); }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </>
  );
}

/* ------------------------- Форма редактирования блока ------------------------ */

function EditorForm({
  editBlock,
  form,
  setForm,
  saveEditor,
  uploading,
  Uploader,
}: {
  editBlock: Block;
  form: any;
  setForm: (f: any) => void;
  saveEditor: () => void;
  uploading: boolean;
  Uploader: (p: { onDone: (urls: string[]) => void; multiple?: boolean; label?: string }) => JSX.Element | null;
}) {
  // Общие контролы типографики для TEXT и IMAGE_*:
  const TypographyControls =
    editBlock.kind === 'TEXT' || editBlock.kind === 'IMAGE_LEFT' || editBlock.kind === 'IMAGE_RIGHT' ? (
      <div className="grid md:grid-cols-3 gap-4">
        <label className="block">
          <div className="text-sm text-neutral-600 mb-1">Начертание</div>
          <select
            className="border rounded px-3 py-2 w-full"
            value={form.fontWeight ?? 'normal'}
            onChange={(e) => setForm({ ...form, fontWeight: e.target.value })}
          >
            <option value="normal">Обычный</option>
            <option value="medium">Полужирный</option>
            <option value="bold">Жирный</option>
          </select>
        </label>
        <label className="block">
          <div className="text-sm text-neutral-600 mb-1">Размер</div>
          <select
            className="border rounded px-3 py-2 w-full"
            value={form.fontSize ?? 'base'}
            onChange={(e) => setForm({ ...form, fontSize: e.target.value })}
          >
            <option value="sm">Мелкий</option>
            <option value="base">Обычный</option>
            <option value="lg">Крупный</option>
            <option value="xl">Очень крупный</option>
            <option value="2xl">Заголовок</option>
          </select>
        </label>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={!!form.fontItalic}
            onChange={(e) => setForm({ ...form, fontItalic: e.target.checked })}
          />
          <span className="text-sm text-neutral-700">Курсив</span>
        </label>
      </div>
    ) : null;

  return (
    <div className="space-y-4">
      {TypographyControls}

      {editBlock.kind === 'TEXT' && (
        <>
          <div className="grid md:grid-cols-3 gap-4">
            <label className="block">
              <div className="text-sm text-neutral-600 mb-1">Ширина текста</div>
              <select className="border rounded px-3 py-2 w-full" value={form.width || 'narrow'} onChange={(e) => setForm({ ...form, width: e.target.value })}>
                <option value="narrow">Узкая колонка</option>
                <option value="full">Во всю ширину</option>
              </select>
            </label>
            <label className="block">
              <div className="text-sm text-neutral-600 mb-1">Выравнивание</div>
              <select className="border rounded px-3 py-2 w-full" value={form.align || 'left'} onChange={(e) => setForm({ ...form, align: e.target.value })}>
                <option value="left">По левому краю</option>
                <option value="center">По центру</option>
                <option value="right">По правому краю</option>
                <option value="justify">По ширине</option>
              </select>
            </label>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={!!form.joinNext} onChange={(e) => setForm({ ...form, joinNext: e.target.checked })} />
              <span className="text-sm text-neutral-700">Склеить со следующим блоком</span>
            </label>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={!!form.joinPrev} onChange={(e) => setForm({ ...form, joinPrev: e.target.checked })} />
              <span className="text-sm text-neutral-700">Склеить с предыдущим блоком</span>
            </label>
          </div>
          <label className="block">
            <div className="text-sm text-neutral-600 mb-1">Текст</div>
            <textarea className="border rounded px-3 py-2 min-h-[140px] w-full" value={form.text || ''} onChange={(e) => setForm({ ...form, text: e.target.value })} />
          </label>
        </>
      )}

      {(editBlock.kind === 'IMAGE_LEFT' || editBlock.kind === 'IMAGE_RIGHT') && (
        <>
          <div className="grid md:grid-cols-3 gap-4">
            <label className="block md:col-span-2">
              <div className="text-sm text-neutral-600 mb-1">URL изображения</div>
              <div className="flex items-center gap-2">
                <input className="border rounded px-3 py-2 w-full" value={form.imageUrl || ''} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://..." />
                <Uploader label="Загрузить файл" onDone={(urls) => setForm({ ...form, imageUrl: urls[0] || '' })} />
              </div>
              {form.imageUrl && (
                <div className="mt-2 relative w-full aspect-[4/3] rounded-lg overflow-hidden border bg-neutral-50">
                  <img src={form.imageUrl} alt="" className="absolute inset-0 w-full h-full object-contain" />
                </div>
              )}
            </label>
            <label className="block">
              <div className="text-sm text-neutral-600 mb-1">Выравнивание текста</div>
              <select className="border rounded px-3 py-2 w-full" value={form.align || 'left'} onChange={(e) => setForm({ ...form, align: e.target.value })}>
                <option value="left">По левому краю</option>
                <option value="center">По центру</option>
                <option value="right">По правому краю</option>
                <option value="justify">По ширине</option>
              </select>
            </label>

            <label className="flex items-center gap-3">
              <input type="checkbox" checked={!!form.joinNext} onChange={(e) => setForm({ ...form, joinNext: e.target.checked })} />
              <span className="text-sm text-neutral-700">Склеить со следующим блоком</span>
            </label>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={!!form.joinPrev} onChange={(e) => setForm({ ...form, joinPrev: e.target.checked })} />
              <span className="text-sm text-neutral-700">Склеить с предыдущим блоком</span>
            </label>
          </div>

          <label className="block">
            <div className="text-sm text-neutral-600 mb-1">Текст</div>
            <textarea className="border rounded px-3 py-2 min-h-[120px] w-full" value={form.text || ''} onChange={(e) => setForm({ ...form, text: e.target.value })} />
          </label>
        </>
      )}

      {editBlock.kind === 'GALLERY' && (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <Uploader multiple label="Загрузить изображения" onDone={(urls) => setForm({ ...form, images: [...(form.images || []), ...urls] })} />
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={!!form.joinNext} onChange={(e) => setForm({ ...form, joinNext: e.target.checked })} />
              <span className="text-sm text-neutral-700">Склеить со следующим блоком</span>
            </label>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={!!form.joinPrev} onChange={(e) => setForm({ ...form, joinPrev: e.target.checked })} />
              <span className="text-sm text-neutral-700">Склеить с предыдущим блоком</span>
            </label>
          </div>

          <label className="block">
            <div className="text-sm text-neutral-600 mb-1">Ссылки на изображения (по одной в строке)</div>
            <textarea
              className="border rounded px-3 py-2 min-h-[140px] w-full"
              value={Array.isArray(form.images) ? form.images.join('\n') : ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  images: e.target.value
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="https://...\nhttps://..."
            />
          </label>
          {Array.isArray(form.images) && form.images.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {form.images.map((u: string, i: number) => (
                <div key={i} className="relative w-full aspect-[4/3] rounded-lg overflow-hidden border bg-neutral-50">
                  <img src={u} alt={`img-${i}`} className="absolute inset-0 w-full h-full object-contain" />
                  <button
                    type="button"
                    className="absolute top-1 right-1 text-xs px-2 py-1 rounded bg-white/80 border hover:bg-white"
                    onClick={() =>
                      setForm({
                        ...form,
                        images: form.images.filter((_: string, idx: number) => idx !== i),
                      })
                    }
                  >
                    Удалить
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="flex gap-2">
        <button className="btn" onClick={saveEditor} disabled={uploading}>
          Сохранить
        </button>
        <button className="btn-outline" onClick={() => location.reload()} disabled={uploading}>
          Отмена
        </button>
      </div>
    </div>
  );
}

/* ------------------------------- Block renderer ------------------------------ */

function BlockView({
  block,
  admin,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  savingOrder,
  alignClass,
  weightClass,
  sizeClass,
  joinTop,
  joinBottom,
}: {
  block: Block;
  admin: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  savingOrder: boolean;
  alignClass: (a?: string) => string;
  weightClass: (w?: string) => string;
  sizeClass: (s?: string) => string;
  joinTop: boolean;
  joinBottom: boolean;
}) {
  const d = block.data || {};
  const Toolbar = () =>
    admin ? (
      <div className={`flex flex-wrap gap-2 ${joinTop ? 'mb-2' : 'mb-2'}`}>
        <button className="btn" onClick={onEdit}>Редактировать</button>
        <button className="btn-outline" onClick={onDelete}>Удалить</button>
        <div className="ml-auto flex gap-1">
          <button
            className="px-2 py-1 rounded border bg-white hover:bg-gray-50 disabled:opacity-50"
            onClick={onMoveUp}
            disabled={!canMoveUp || savingOrder}
            title="Переместить выше"
          >
            ↑
          </button>
          <button
            className="px-2 py-1 rounded border bg-white hover:bg-gray-50 disabled:opacity-50"
            onClick={onMoveDown}
            disabled={!canMoveDown || savingOrder}
            title="Переместить ниже"
          >
            ↓
          </button>
        </div>
      </div>
    ) : null;

  const baseCard = 'bg-white/80 border border-amber-100 transition';
  const radiusTop = joinTop ? 'rounded-t-none border-t-0 shadow-none' : 'rounded-t-2xl shadow-sm';
  const radiusBottom = joinBottom ? 'rounded-b-none border-b-0 shadow-none' : 'rounded-b-2xl shadow-sm';
  const pad = 'p-5';

  const textClasses = [
    'text-neutral-800 whitespace-pre-wrap',
    alignClass(d.align),
    weightClass(d.fontWeight),
    sizeClass(d.fontSize),
    d.fontItalic ? 'italic' : '',
  ].join(' ');

  if (block.kind === 'TEXT') {
    const narrow = (d.width || 'narrow') === 'narrow';
    return (
      <div className={`${baseCard} ${radiusTop} ${radiusBottom} ${pad}`}>
        <Toolbar />
        <div className={`${narrow ? 'max-w-3xl' : ''} ${textClasses}`}>{d.text || ''}</div>
      </div>
    );
  }

  if (block.kind === 'IMAGE_LEFT' || block.kind === 'IMAGE_RIGHT') {
    const picLeft = block.kind === 'IMAGE_LEFT';
    return (
      <div className={`${baseCard} ${radiusTop} ${radiusBottom} p-4`}>
        <Toolbar />
        <div className="grid md:grid-cols-2 gap-4 items-center">
          {picLeft && <BlockImage url={d.imageUrl} />}
          <div className={textClasses}>{d.text || ''}</div>
          {!picLeft && <BlockImage url={d.imageUrl} />}
        </div>
      </div>
    );
  }

  const images: string[] = Array.isArray(d.images) ? d.images : [];
  return (
    <div className={`${baseCard} ${radiusTop} ${radiusBottom} p-4`}>
      <Toolbar />
      {images.length ? (
        <Carousel images={images} onOpen={() => {}} />
      ) : (
        <div className="text-sm text-neutral-500">Добавьте изображения…</div>
      )}
    </div>
  );
}

function BlockImage({ url }: { url?: string }) {
  return (
    <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden border bg-neutral-50">
      <img src={url || '/no-image.svg'} alt="" className="absolute inset-0 w-full h-full object-contain" />
    </div>
  );
}

/* ---------------------------- Горизонтальная галерея ---------------------------- */

function Carousel({ images, onOpen }: { images: string[]; onOpen: (idx: number) => void }) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  function scrollByDir(dir: -1 | 1) {
    const el = scrollRef.current;
    if (!el) return;
    const delta = Math.round(el.clientWidth * 0.9) * dir;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  }

  return (
    <div className="relative group">
      <div className="pointer-events-none absolute left-0 top-0 h-full w-8 bg-gradient-to-r from-white/80 to-transparent rounded-l-lg" />
      <div className="pointer-events-none absolute right-0 top-0 h-full w-8 bg-gradient-to-l from-white/80 to-transparent rounded-r-lg" />

      <div ref={scrollRef} className="overflow-x-auto no-scrollbar">
        <div className="mx-auto flex gap-3 items-center justify-center px-2 py-1 snap-x snap-mandatory" style={{ scrollPadding: '1rem' }}>
          {images.map((src, i) => (
            <button
              key={i}
              title="Открыть"
              onClick={() => onOpen(i)}
              className="relative flex-shrink-0 w-[260px] md:w-[300px] aspect-[4/3] rounded-lg overflow-hidden border bg-neutral-50 snap-center hover:shadow transition-transform hover:scale-[1.01]"
            >
              <img src={src} alt={`img-${i}`} className="absolute inset-0 w-full h-full object-contain" />
            </button>
          ))}
        </div>
      </div>

      {images.length > 1 && (
        <>
          <button
            className="hidden md:inline-flex absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 items-center justify-center w-10 h-10 rounded-full bg-white border shadow-sm hover:bg-amber-50 transition"
            onClick={() => scrollByDir(-1)}
            aria-label="Назад"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-neutral-700">
              <path d="M15 19l-7-7 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
          <button
            className="hidden md:inline-flex absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 items-center justify-center w-10 h-10 rounded-full bg-white border shadow-sm hover:bg-amber-50 transition"
            onClick={() => scrollByDir(1)}
            aria-label="Вперёд"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-neutral-700">
              <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </>
      )}
    </div>
  );
}

/* ----------------------------------- SSR ----------------------------------- */

export const getServerSideProps: GetServerSideProps<Props> = async () => {
  const initial = await prisma.pageBlock.findMany({
    where: { page: 'about' },
    orderBy: { displayOrder: 'asc' },
  });
  return { props: { initial: JSON.parse(JSON.stringify(initial)) } };
};
