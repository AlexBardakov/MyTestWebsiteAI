import { useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useCart } from '../components/CartProvider';
import { useCustomer } from '../lib/useCustomer';

type OrderItem = { id: string; productName: string; unit: 'kg'|'pcs'; priceRub: number; quantity: number; lineTotalRub: number; };
type Order = {
  id: string;
  createdAt: string;
  status: 'new'|'picking'|'awaiting_payment'|'paid'|'completed'|'cancelled'|'payment_failed';
  totalRub: number;
  items: OrderItem[];
  customerName?: string|null;
  customerEmail?: string|null;
  customerPhone?: string|null;
  paymentLink?: string|null;
};

function normalizeContact(s: string) {
  const v = (s||'').trim();
  return /@/.test(v) ? v.toLowerCase() : v.replace(/[^\d]+/g,'');
}

function AccountTgBlock() {
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function refreshStatus() {
    setChecking(true);
    try {
      const r = await fetch('/api/telegram/status');
      if (!r.ok) throw new Error('status failed');
      const j = await r.json();
      setConnected(!!j.connected);
    } catch {
      setConnected(false);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => { refreshStatus(); }, []);

  async function makeLink() {
    try {
      setBusy(true);
      const r = await fetch('/api/telegram/create-link-token', { method: 'POST' });
      const { token } = await r.json();
      const bot = (process.env.NEXT_PUBLIC_TELEGRAM_BOT || process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '');
      const url = `https://t.me/${bot}?start=${token}`;
      setLink(url);
    } finally {
      setBusy(false);
    }
  }

  async function ping() {
    try {
      setBusy(true);
      const r = await fetch('/api/telegram/ping', { method: 'POST' });
      if (!r.ok) {
        const j = await r.json().catch(()=> ({}));
        throw new Error(j?.error || 'Не удалось отправить проверочное сообщение');
      }
      setToast('Проверочное сообщение отправлено в Telegram');
    } catch (e:any) {
      setToast(e?.message || 'Ошибка проверки');
    } finally {
      setBusy(false);
      setTimeout(()=> setToast(null), 2000);
    }
  }

  // Если уже подключён — показываем зелёный блок с кнопкой "Проверить подключение"
  if (connected) {
    return (
      <div className="p-4 rounded-xl border border-green-400 bg-green-50 flex items-center justify-between gap-3">
        <div>
          <div className="font-semibold">Telegram подключён ✅</div>
          <div className="text-sm text-gray-700">Вы будете получать уведомления об изменениях статуса заказа.</div>
        </div>
        <div className="flex gap-2">
          <button className="px-4 py-2 rounded-lg border" onClick={refreshStatus} disabled={checking}>
            {checking ? 'Проверяю…' : 'Обновить статус'}
          </button>
          <button className="px-4 py-2 rounded-lg bg-green-600 text-white disabled:opacity-50" onClick={ping} disabled={busy}>
            {busy ? 'Отправляю…' : 'Проверить подключение'}
          </button>
        </div>
        {toast && <div className="text-sm text-gray-800">{toast}</div>}
      </div>
    );
  }

  // Если не подключён — жёлтый блок + кнопка генерации ссылки + "Проверить" (на случай, если клиент уже жмякнул start в другом окне)
  return (
    <div className="p-4 rounded-xl border border-yellow-400 bg-yellow-50">
      <div className="font-semibold mb-2">Чтобы своевременно получать уведомления об изменении статуса заказа</div>
      <div className="mb-3">Разрешите нашему Telegram-боту присылать вам сообщения.</div>

      <div className="flex flex-wrap items-center gap-2">
        <button className="px-4 py-2 rounded-lg bg-yellow-500 text-white disabled:opacity-50" onClick={makeLink} disabled={busy}>
          {busy ? 'Готовим ссылку…' : 'Подключить Telegram'}
        </button>
        <button className="px-4 py-2 rounded-lg border" onClick={refreshStatus} disabled={checking}>
          {checking ? 'Проверяю…' : 'Проверить подключение'}
        </button>
        {link && (
          <a className="underline text-blue-600 ml-2" href={link} target="_blank" rel="noreferrer">
            Открыть бота и подключиться
          </a>
        )}
      </div>

      {toast && <div className="mt-3 text-sm text-gray-800">{toast}</div>}
    </div>
  );
}

export default function AccountPage() {
  const { addItem } = useCart();
  const { customer, refresh } = useCustomer();
  const [contact, setContact] = useState('');
  const [orders, setOrders] = useState<Order[]|null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string|null>(null);
  const [profileMsg, setProfileMsg] = useState<string|null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [pws, setPws] = useState('');
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (customer) {
      setName(customer.name || '');
      setEmail(customer.email || '');
      setPhone(customer.phone || '');
      const auto = customer.email || customer.phone || '';
      setContact(auto || '');
      if (auto) load(auto);
    } else {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('fk-contact') : '';
      if (saved) setContact(saved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.id]);

  async function load(cArg?: string) {
    setErr(null);
    const c = normalizeContact(typeof cArg === 'string' ? cArg : contact);
    if (!c) { setErr('Введите телефон или email'); setOrders([]); return; }
    setLoading(true);
    try {
      const r = await fetch('/api/orders/by-contact?contact=' + encodeURIComponent(c));
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || 'Ошибка загрузки');
      setOrders(data);
      if (typeof window !== 'undefined') localStorage.setItem('fk-contact', contact);
    } catch (e:any) {
      setErr(e?.message || 'Ошибка');
      setOrders([]);
    } finally { setLoading(false); }
  }

  const needPoll = useMemo(()=> (orders||[]).some(o=>o.status==='awaiting_payment'), [orders]);
  useEffect(() => {
    if (!needPoll) { if (pollRef.current) clearInterval(pollRef.current); return; }
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(() => load(), 10000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [needPoll]);

  async function saveProfile() {
    setProfileMsg(null);
    const r = await fetch('/api/customer/profile', {
      method: 'PUT',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ name, email, phone })
    });
    const d = await r.json();
    if (!r.ok) { setProfileMsg(d?.error || 'Ошибка сохранения'); return; }
    setProfileMsg('Сохранено');
    refresh();
  }

  async function setPassword() {
    setProfileMsg(null);
    const r = await fetch('/api/customer/set-password', {
      method: 'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ password: pws })
    });
    const d = await r.json();
    if (!r.ok) { setProfileMsg(d?.error || 'Не удалось установить пароль'); return; }
    setPws(''); setProfileMsg('Пароль установлен');
    refresh();
  }

  function reorder(o: Order) {
    for (const it of o.items) {
      addItem({ productId: it.id, name: it.productName, unit: it.unit, priceRub: it.priceRub, quantity: it.quantity });
    }
  }

  return (
    <>
      <Head><title>Личный кабинет — Four Kings</title></Head>

      <div className="max-w-5xl mx-auto p-4 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Личный кабинет</h1>
          {customer && (
            <form method="post" action="/api/customer/logout">
              <button className="underline text-sm" type="submit">Выйти</button>
            </form>
          )}
        </div>

        {!customer && (
          <div className="text-sm">
            У вас есть аккаунт? <a className="underline" href="/login">Войти</a> или <a className="underline" href="/register">Зарегистрироваться</a>.
          </div>
        )}

        {customer && (
          <div className="card p-4">
            <div className="text-xl font-semibold mb-3">Мои данные</div>
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-sm text-gray-600">Имя</label>
                <input className="input input-bordered w-full" value={name} onChange={e=>setName(e.target.value)} />
              </div>
              <div>
                <label className="text-sm text-gray-600">Email</label>
                <input className="input input-bordered w-full" value={email} onChange={e=>setEmail(e.target.value)} />
              </div>
              <div>
                <label className="text-sm text-gray-600">Телефон</label>
                <input className="input input-bordered w-full" value={phone} onChange={e=>setPhone(e.target.value)} />
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <button className="btn btn-primary" onClick={saveProfile}>Сохранить</button>
              {profileMsg && <div className="text-sm text-gray-700 self-center">{profileMsg}</div>}
            </div>

            {customer?.mustSetPassword && (
              <div className="mt-6">
                <div className="text-sm text-gray-700 mb-2">Аккаунт создан автоматически. Задайте пароль, чтобы входить в профиль:</div>
                <div className="flex gap-2 items-end">
                  <input type="password" className="input input-bordered" placeholder="Новый пароль (мин. 6)" value={pws} onChange={e=>setPws(e.target.value)} />
                  <button className="btn btn-outline" onClick={setPassword}>Установить пароль</button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Блок Telegram — теперь сам прячется, если подключено */}
        <AccountTgBlock />

        <div className="card p-4">
          <div className="text-xl font-semibold mb-3">Мои заказы</div>
          <div className="grid md:grid-cols-[1fr_auto_auto] gap-3 items-end">
            <div>
              <label className="text-sm text-gray-600">Телефон или email</label>
              <input
                className="input input-bordered w-full"
                placeholder="+7 900 000 00 00 или email@example.ru"
                value={contact}
                onChange={e=>setContact(e.target.value)}
                disabled={!!customer && !!(customer.email || customer.phone)}
              />
            </div>
            <button className="btn btn-outline" onClick={()=>{ setContact(''); if (typeof window !== 'undefined') localStorage.removeItem('fk-contact'); setOrders(null); }} disabled={!!customer}>
              Очистить
            </button>
            <button className="btn btn-primary" onClick={()=>load()} disabled={loading}>
              {loading?'Загрузка…':'Показать'}
            </button>
          </div>
          {err && <div className="mt-2 text-red-600 text-sm">{err}</div>}
        </div>

        {orders && (
          <div className="space-y-4">
            {!orders.length && <div className="text-gray-600">Заказы не найдены.</div>}
            {orders.map(o => (
              <div key={o.id} className="card p-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="font-semibold">Заказ #{o.id.slice(0,8)}</div>
                  <div className="text-sm text-gray-600">{new Date(o.createdAt).toLocaleString()}</div>
                </div>
                <div className="text-sm mt-1">
                  Статус: <b>{o.status === 'awaiting_payment' ? 'Ожидает оплаты' : o.status === 'paid' ? 'Оплачен' : o.status === 'completed' ? 'Завершён' : o.status}</b>
                </div>

                <div className="mt-2 text-sm space-y-1">
                  {o.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between">
                      <div>• {it.productName}</div>
                      <div>{it.unit === 'kg' ? `${(it.quantity/1000).toFixed(2)} кг` : `${it.quantity} шт`} × {it.priceRub} ₽ = <b>{it.lineTotalRub} ₽</b></div>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="font-semibold">Итого: {o.totalRub} ₽</div>
                  <div className="flex gap-2">
                    {o.status === 'awaiting_payment' && o.paymentLink && (
                      <a className="btn btn-primary" href={o.paymentLink} target="_blank" rel="noreferrer">Оплатить</a>
                    )}
                    <Link className="btn btn-outline" href="/">В каталог</Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
