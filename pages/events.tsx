// pages/events.tsx
import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';

type WhoAmI = { ok: boolean; isAdmin: boolean; user: any|null };
type Event = {
  id: string;
  title: string;
  place: string;
  startsAt: string;
  durationMin: number|null;
  priceRub: number;
  description: string;
  photoUrl?: string|null;
  seatsTotal: number;
  seatsLeft: number;
  isActive: boolean;
};
type Booking = { id: string; name: string; phone: string; qty: number; amountRub: number; status: 'pending'|'paid'; createdAt: string };

function formatDateTime(dt: string) {
  const d = new Date(dt);
  if (isNaN(d.getTime())) return dt;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy} ${hh}:${mi}`;
}

function formatPhoneRu(raw: string): string {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('8')) d = '7' + d.slice(1);
  if (d.startsWith('9')) d = '7' + d;
  if (!d.startsWith('7')) d = '7' + d;
  d = d.slice(0, 11);
  const parts: string[] = [];
  if (d.length >= 1) parts.push('+7');
  if (d.length > 1) {
    const a = d.slice(1, 4);
    if (a) parts.push(` (${a}`);
    const b = d.slice(4, 7);
    if (b) parts[parts.length - 1] += `) ${b}`;
    const c = d.slice(7, 9);
    if (c) parts[parts.length - 1] += `-${c}`;
    const e = d.slice(9, 11);
    if (e) parts[parts.length - 1] += `-${e}`;
  }
  return parts.join('');
}

function NoticeEditor({ isAdmin }: { isAdmin: boolean }) {
  const [content, setContent] = useState<string>('');
  const [editing, setEditing] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    fetch('/api/events/notice').then(r => r.json()).then((j) => setContent(j.content || ''));
  }, []);

  async function save() {
    setSaving(true);
    try {
      const r = await fetch('/api/events/notice', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Save error');
      setContent(j.content || '');
      setEditing(false);
    } catch (e) {
      alert((e as any).message || 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4">
      <div className="flex items-start gap-3">
        <div className="text-amber-700 font-semibold text-lg">Важно:</div>
        {!editing && <div className="whitespace-pre-wrap text-amber-900">{content || '—'}</div>}
      </div>
      {isAdmin && (
        <div className="mt-3">
          {!editing ? (
            <button className="px-3 py-2 rounded bg-amber-600 text-white hover:bg-amber-700" onClick={() => setEditing(true)}>
              Редактировать
            </button>
          ) : (
            <div className="space-y-2">
              <textarea className="w-full min-h-[120px] rounded border p-3" value={content} onChange={(e) => setContent(e.target.value)} />
              <div className="flex gap-2">
                <button disabled={saving} className="px-3 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50" onClick={save}>Сохранить</button>
                <button className="px-3 py-2 rounded border" onClick={() => setEditing(false)}>Отмена</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ImageUploader({ value, onChange }:{ value?: string|null; onChange: (url: string|null)=>void }) {
  const [busy, setBusy] = useState(false);
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f);
    setBusy(true);
    try {
      const r = await fetch('/api/upload-image', { method: 'POST', body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Upload error');
      onChange(j.url || j.urls?.[0] || null);
    } catch (e) {
      alert((e as any).message || 'Ошибка загрузки');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      {value ? <img src={value} alt="" className="max-h-48 rounded" /> : <div className="text-sm text-gray-500">Фото не выбрано</div>}
      <div className="flex gap-2 items-center">
        <input type="file" accept="image/*" onChange={onFile} />
        {value && <button className="px-2 py-1 border rounded" onClick={() => onChange(null)}>Удалить</button>}
        {busy && <span className="text-sm text-gray-500">Загрузка…</span>}
      </div>
    </div>
  );
}

function EventEditorModal({
  initial, onClose, onSaved,
}:{ initial?: Partial<Event>, onClose:()=>void, onSaved:(ev: Event)=>void }) {
  const [title, setTitle] = useState(initial?.title || '');
  const [place, setPlace] = useState(initial?.place || '');
  const [startsAt, setStartsAt] = useState<string>(initial?.startsAt ? new Date(initial.startsAt).toISOString().slice(0,16) : '');
  const [durationMin, setDurationMin] = useState<number|string>(initial?.durationMin ?? '');
  const [priceRub, setPriceRub] = useState<number|string>(initial?.priceRub ?? '');
  const [description, setDescription] = useState(initial?.description || '');
  const [photoUrl, setPhotoUrl] = useState<string|null>(initial?.photoUrl || null);
  const [seatsTotal, setSeatsTotal] = useState<number|string>(initial?.seatsTotal ?? '');
  const [seatsLeft, setSeatsLeft] = useState<number|string>(initial?.seatsLeft ?? '');
  const [isActive, setIsActive] = useState<boolean>(initial?.isActive ?? true);
  const [saving, setSaving] = useState(false);

  const isEdit = !!initial?.id;

  async function save() {
    setSaving(true);
    try {
      const payload: any = {
        title, place,
        startsAt: startsAt ? new Date(startsAt).toISOString() : null,
        durationMin: durationMin === '' ? null : Number(durationMin),
        priceRub: Number(priceRub),
        description, photoUrl,
        seatsTotal: Number(seatsTotal),
        seatsLeft: seatsLeft === '' ? undefined : Number(seatsLeft),
        isActive,
      };
      if (isEdit) {
        const r = await fetch(`/api/events/${initial!.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type':'application/json' },
          body: JSON.stringify(payload),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Save error');
        onSaved(j.event);
      } else {
        const r = await fetch('/api/events', {
          method: 'POST',
          headers: { 'Content-Type':'application/json' },
          body: JSON.stringify(payload),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Create error');
        onSaved(j.event);
      }
      onClose();
    } catch (e) {
      alert((e as any).message || 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div className="text-lg font-semibold">{isEdit ? 'Редактировать событие' : 'Новое событие'}</div>
          <button className="px-2 py-1 rounded border" onClick={onClose}>✕</button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Название</div>
            <input className="w-full rounded border p-2" value={title} onChange={(e)=>setTitle(e.target.value)} />
          </label>
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Место</div>
            <input className="w-full rounded border p-2" value={place} onChange={(e)=>setPlace(e.target.value)} />
          </label>
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Дата и время</div>
            <input type="datetime-local" className="w-full rounded border p-2" value={startsAt} onChange={(e)=>setStartsAt(e.target.value)} />
          </label>
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Длительность (мин)</div>
            <input type="number" className="w-full rounded border p-2" value={durationMin} onChange={(e)=>setDurationMin(e.target.value)} />
          </label>
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Стоимость (₽ за место)</div>
            <input type="number" className="w-full rounded border p-2" value={priceRub} onChange={(e)=>setPriceRub(e.target.value)} />
          </label>
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Всего мест</div>
            <input type="number" className="w-full rounded border p-2" value={seatsTotal} onChange={(e)=>setSeatsTotal(e.target.value)} />
          </label>
          {isEdit && (
            <label className="block">
              <div className="text-sm text-gray-600 mb-1">Осталось мест</div>
              <input type="number" className="w-full rounded border p-2" value={seatsLeft} onChange={(e)=>setSeatsLeft(e.target.value)} />
            </label>
          )}
          <label className="block md:col-span-2">
            <div className="text-sm text-gray-600 mb-1">Описание</div>
            <textarea className="w-full rounded border p-2 min-h-[120px]" value={description} onChange={(e)=>setDescription(e.target.value)} />
          </label>
          <div className="md:col-span-2">
            <div className="text-sm text-gray-600 mb-1">Фото (опционально)</div>
            <ImageUploader value={photoUrl || null} onChange={setPhotoUrl} />
          </div>
          <label className="flex items-center gap-2 md:col-span-2">
            <input type="checkbox" checked={isActive} onChange={(e)=>setIsActive(e.target.checked)} />
            <span>Событие активно</span>
          </label>
        </div>
        <div className="mt-4 flex gap-2 justify-end">
          <button className="px-3 py-2 rounded border" onClick={onClose}>Отмена</button>
          <button disabled={saving} className="px-3 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50" onClick={save}>
            {isEdit ? 'Сохранить' : 'Создать'}
          </button>
        </div>
      </div>
    </div>
  );
}

function BookingsViewerModal({ eventId, isAdmin, onClose, onAfterChange }:{
  eventId: string; isAdmin: boolean; onClose:()=>void; onAfterChange:()=>void;
}) {
  const [rows, setRows] = useState<Booking[]|null>(null);
  const [busyId, setBusyId] = useState<string|null>(null);

  async function load() {
    const r = await fetch(`/api/events/${eventId}/bookings`);
    const j = await r.json();
    setRows(j.bookings || []);
  }

  useEffect(() => { load(); }, [eventId]);

  async function confirmBooking(id: string) {
    setBusyId(id);
    try {
      const r = await fetch(`/api/events/bookings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ action: 'confirm' }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Confirm failed');
      await load();
      onAfterChange(); // seatsLeft изменились — обновим список событий
    } catch (e:any) {
      alert(e?.message || 'Ошибка подтверждения');
    } finally {
      setBusyId(null);
    }
  }

  async function cancelBooking(id: string) {
    if (!confirm('Аннулировать бронь? Места вернутся в доступные (если были списаны).')) return;
    setBusyId(id);
    try {
      const r = await fetch(`/api/events/bookings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Cancel failed');
      await load();
      onAfterChange(); // seatsLeft могли измениться — обновим список событий
    } catch (e:any) {
      alert(e?.message || 'Ошибка аннулирования');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div className="text-lg font-semibold">Брони</div>
          <button className="px-2 py-1 rounded border" onClick={onClose}>✕</button>
        </div>
        {!rows && <div>Загрузка…</div>}
        {rows && rows.length === 0 && <div className="text-gray-500">Нет броней</div>}
        {rows && rows.length > 0 && (
          <div className="space-y-2 max-h-[60vh] overflow-auto pr-1">
            {rows.map(b => (
              <div key={b.id} className="rounded border p-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{b.name} — {b.phone}</div>
                  <div className="text-sm text-gray-600">
                    Мест: {b.qty} • Сумма: {b.amountRub.toLocaleString('ru-RU')} ₽ • Статус: {b.status === 'paid' ? 'подтверждена' : 'ожидает'} • {formatDateTime(b.createdAt)}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex gap-2">
                    {b.status === 'pending' && (
                      <button
                        className="px-3 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                        onClick={() => confirmBooking(b.id)}
                        disabled={busyId === b.id}
                      >
                        Подтвердить
                      </button>
                    )}
                    <button
                      className="px-3 py-2 rounded bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
                      onClick={() => cancelBooking(b.id)}
                      disabled={busyId === b.id}
                    >
                      Аннулировать
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function phoneLooksValid(raw: string) {
  const digits = String(raw || '').replace(/\D+/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function BookingModal({
  ev, qtyDefault, onClose,
}:{ ev: Event; qtyDefault: number; onClose:()=>void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [comment, setComment] = useState('');
  const [qty, setQty] = useState(qtyDefault);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string|null>(null);
  const [ok, setOk] = useState(false);

  const total = useMemo(() => qty * (ev.priceRub || 0), [qty, ev.priceRub]);
  const phoneBad = phone.trim().length > 0 && !phoneLooksValid(phone);
  const canSubmit = !!name.trim() && !!phone.trim() && !phoneBad && qty > 0 && qty <= ev.seatsLeft;

  async function submit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    setOk(false);
    try {
      const r = await fetch(`/api/events/request-booking`, {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({
          eventId: ev.id,
          name,
          phone,
          qty,
          comment,
        }),
      });
      const j = await r.json();
      if (!r.ok || !j?.ok) throw new Error(j?.error || 'Ошибка бронирования');
      setOk(true);
    } catch (e: any) {
      setError(e?.message || 'Ошибка бронирования');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div className="text-lg font-semibold">Бронирование — {ev.title}</div>
          <button className="px-2 py-1 rounded border" onClick={onClose}>✕</button>
        </div>

        <div className="space-y-3">
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Имя *</div>
            <input className="w-full rounded border p-2" value={name} onChange={(e)=>setName(e.target.value)} />
          </label>
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Телефон для связи *</div>
            <input
              className={`w-full rounded border p-2 ${phoneBad ? 'border-red-500' : ''}`}
              value={phone}
              onChange={(e)=>setPhone(formatPhoneRu(e.target.value))}
              placeholder="+7 (9XX) XXX-XX-XX"
              inputMode="tel"
              pattern="[\d\s()+-]{10,}"
              title="Введите номер телефона"
            />
            {phoneBad && <div className="mt-1 text-xs text-red-600">Номер выглядит некорректно</div>}
          </label>
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Комментарий (необязательно)</div>
            <textarea className="w-full rounded border p-2 min-h-[80px]" value={comment} onChange={(e)=>setComment(e.target.value)} />
          </label>

          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-700">Количество мест</div>
            <input
              type="number"
              min={1}
              max={Math.max(1, ev.seatsLeft)}
              className="w-24 rounded border p-2"
              value={qty}
              onChange={(e)=> {
                const v = Number(e.target.value||1);
                const clamped = Math.max(1, Math.min(v, ev.seatsLeft));
                setQty(clamped);
              }}
            />
          </div>

          <div className="text-right text-lg">
            Итого: <b>{total.toLocaleString('ru-RU')} ₽</b>
          </div>

          {error && <div className="text-sm text-red-600">{error}</div>}
          {ok && (
            <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
              Заявка отправлена. Мы свяжемся с вами для подтверждения.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button className="px-3 py-2 rounded border" onClick={onClose}>Отмена</button>
            <button
              disabled={!canSubmit || busy}
              className="px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              onClick={submit}
            >
              {busy ? 'Отправляем…' : 'Забронировать'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CheckBookingModal({ ev, onClose }:{ ev: Event; onClose:()=>void }) {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<number|null>(null);
  const [error, setError] = useState<string|null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await fetch(`/api/events/${ev.id}/check`, {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ phone }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Check failed');
      setResult(Number(j.total || 0));
    } catch (e) {
      setError((e as any).message || 'Ошибка проверки');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div className="text-lg font-semibold">Проверить бронирование — {ev.title}</div>
          <button className="px-2 py-1 rounded border" onClick={onClose}>✕</button>
        </div>
        <div className="space-y-3">
          <label className="block">
            <div className="text-sm text-gray-600 mb-1">Номер телефона</div>
            <input className="w-full rounded border p-2" value={phone} onChange={(e)=>setPhone(e.target.value)} placeholder="+7XXXXXXXXXX или 8XXXXXXXXXX" />
          </label>
          <div className="flex justify-end">
            <button disabled={busy || !phone.trim()} className="px-4 py-2 rounded bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50" onClick={submit}>
              Проверить
            </button>
          </div>
          {error && <div className="text-red-600 text-sm">{error}</div>}
          {result != null && (
            <div className="mt-2">
              {result > 0
                ? <div>На ваш номер забронировано <b>{result}</b> мест.</div>
                : <div>На ваш номер броней не найдено.</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EventCard({
  ev, isAdmin, onEdit, onDelete, onShowBookings, onBook, onCheck,
}:{ ev: Event; isAdmin: boolean; onEdit:(e:Event)=>void; onDelete:(id:string)=>void; onShowBookings:(id:string)=>void; onBook:(e:Event)=>void; onCheck:(e:Event)=>void }) {
  const canBook = ev.isActive && new Date(ev.startsAt).getTime() > Date.now() && ev.seatsLeft > 0;

  return (
    <div className="rounded-2xl border p-4 shadow-sm flex flex-col md:flex-row gap-4">
      {ev.photoUrl && <img src={ev.photoUrl} className="w-full md:w-56 h-40 object-cover rounded" alt="" />}
      <div className="flex-1">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xl font-semibold">{ev.title}</div>
            <div className="text-sm text-gray-600">{ev.place}</div>
            <div className="mt-1 text-gray-800">{formatDateTime(ev.startsAt)}</div>
            {ev.durationMin != null && <div className="text-gray-600 text-sm">Длительность: {ev.durationMin} мин</div>}
          </div>
          <div className="text-right">
            <div className="text-lg font-semibold">{ev.priceRub.toLocaleString('ru-RU')} ₽</div>
            <div className="text-sm text-gray-600">за место</div>
          </div>
        </div>

        <div className="mt-3 whitespace-pre-wrap">{ev.description}</div>

        <div className="mt-3 flex items-center justify-between">
          <div className="text-sm text-gray-700">Осталось мест: <b>{ev.seatsLeft}</b></div>
          <div className="flex items-center gap-2">
            <button
              className="px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              disabled={!canBook}
              onClick={() => onBook(ev)}
            >
              Забронировать
            </button>
            <button
              className="px-4 py-2 rounded border hover:bg-gray-50"
              onClick={() => onCheck(ev)}
            >
              Проверить бронирование
            </button>
          </div>
        </div>

        {isAdmin && (
          <div className="mt-3 flex gap-2">
            <button className="px-3 py-2 rounded border" onClick={() => onEdit(ev)}>Редактировать</button>
            <button className="px-3 py-2 rounded border" onClick={() => onShowBookings(ev.id)}>Брони</button>
            <button className="px-3 py-2 rounded bg-red-50 text-red-700 hover:bg-red-100" onClick={() => onDelete(ev.id)}>Удалить</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function EventsPage() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [events, setEvents] = useState<Event[]|null>(null);
  const [editor, setEditor] = useState<{ open: boolean; initial?: Event }|null>(null);
  const [bookingsFor, setBookingsFor] = useState<string|null>(null);
  const [toBook, setToBook] = useState<Event|null>(null);
  const [toCheck, setToCheck] = useState<Event|null>(null);

  useEffect(() => {
    fetch('/api/whoami').then(r=>r.json()).then((j:WhoAmI)=> setIsAdmin(!!j.isAdmin)).catch(()=>setIsAdmin(false));
    fetch('/api/events').then(r=>r.json()).then(j=> setEvents(j.events || [])).catch(()=> setEvents([]));
  }, []);

  async function reload() {
    const r = await fetch('/api/events');
    const j = await r.json();
    setEvents(j.events || []);
  }

  async function handleDelete(id: string) {
    if (!confirm('Удалить событие?')) return;
    const r = await fetch(`/api/events/${id}`, { method: 'DELETE' });
    const j = await r.json();
    if (!r.ok) return alert(j.error || 'Ошибка удаления');
    reload();
  }

  return (
    <div className="min-h-screen">
      <Head><title>События — Запись на мероприятие</title></Head>
      <div className="max-w-5xl mx-auto p-4 sm:p-6">
        <h1 className="text-2xl sm:text-3xl font-bold mb-4">События</h1>
        <NoticeEditor isAdmin={isAdmin} />

        {isAdmin && (
          <div className="mb-4">
            <button className="px-4 py-2 rounded bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => setEditor({ open: true })}>
              Добавить событие
            </button>
          </div>
        )}

        {!events && <div>Загрузка…</div>}
        {events && events.length === 0 && <div className="text-gray-500">Пока нет событий</div>}
        {events && events.length > 0 && (
          <div className="space-y-4">
            {events.map(ev => (
              <EventCard
                key={ev.id}
                ev={ev}
                isAdmin={isAdmin}
                onEdit={(e)=> setEditor({ open: true, initial: e })}
                onDelete={handleDelete}
                onShowBookings={(id)=> setBookingsFor(id)}
                onBook={(e)=> setToBook(e)}
                onCheck={(e)=> setToCheck(e)}
              />
            ))}
          </div>
        )}
      </div>

      {editor?.open && (
        <EventEditorModal
          initial={editor.initial}
          onClose={() => setEditor(null)}
          onSaved={(ev)=> {
            if (!events) return reload();
            const idx = events.findIndex(x => x.id === ev.id);
            if (idx === -1) setEvents([ev, ...events]);
            else {
              const copy = events.slice();
              copy[idx] = ev;
              setEvents(copy);
            }
          }}
        />
      )}

      {bookingsFor && (
        <BookingsViewerModal
          eventId={bookingsFor}
          isAdmin={isAdmin}
          onClose={()=> setBookingsFor(null)}
          onAfterChange={reload}
        />
      )}
      {toBook && <BookingModal ev={toBook} qtyDefault={1} onClose={()=> setToBook(null)} />}
      {toCheck && <CheckBookingModal ev={toCheck} onClose={()=> setToCheck(null)} />}
    </div>
  );
}
