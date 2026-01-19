// pages/admin/customers/[id].tsx

export { getServerSideProps } from '../../../lib/withAdmin';

import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';


type Customer = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  mustSetPassword: boolean;
  telegramUserId?: string | null;
  telegramChatId?: string | null;
  telegramUsername?: string | null;
  telegramLinkedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};
type Order = { id: string; createdAt: string; status: string; totalRub: number };


export default function CustomerDetailPage() {
  const router = useRouter();
  const id = String(router.query.id || '');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  // fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [mustSetPassword, setMustSetPassword] = useState(false);

  // password ops
  const [newPassword, setNewPassword] = useState('');
  const [generated, setGenerated] = useState<string|undefined>(undefined);
  const [saveMsg, setSaveMsg] = useState<string|undefined>(undefined);

  async function load() {
    setLoading(true);
    const r = await fetch('/api/admin/customers/' + id);
    const d = await r.json();
    setCustomer(d.customer);
    setOrders(d.orders || []);
    setName(d.customer?.name || '');
    setPhone(d.customer?.phone || '');
    setEmail(d.customer?.email || '');
    setMustSetPassword(!!d.customer?.mustSetPassword);
    setLoading(false);
  }

  async function save() {
    setSaveMsg(undefined);
    const r = await fetch('/api/admin/customers/' + id, {
      method: 'PUT',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ name, phone, email, mustSetPassword }),
    });
    const d = await r.json();
    setCustomer(d);
    setSaveMsg('Сохранено');
    setTimeout(()=>setSaveMsg(undefined), 1500);
  }

  async function unlinkTelegram() {
    const r = await fetch('/api/admin/customers/' + id, {
      method: 'PUT',
      headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ unlinkTelegram: true }),
    });
    const d = await r.json();
    setCustomer(d);
  }

  async function setPasswordManual() {
    if (!newPassword || newPassword.length < 6) { alert('Минимум 6 символов'); return; }
    await fetch('/api/admin/customers/password', {
      method: 'POST', headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ customerId: id, newPassword }),
    });
    setGenerated(undefined);
    setNewPassword('');
    await load();
  }

  async function generatePassword() {
    const r = await fetch('/api/admin/customers/password', {
      method: 'POST', headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ customerId: id, generate: true }),
    });
    const d = await r.json();
    if (d?.password) setGenerated(d.password);
    await load();
  }

  useEffect(()=>{ if (id && id !== 'undefined') load(); }, [id]);

  return (
    <>
      <Head><title>Клиент — Админ</title></Head>
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Покупатель</h1>
          <Link className="underline" href="/admin-customers">← к списку</Link>
        </div>

        {loading || !customer ? (
          <div className="card p-4">Загрузка…</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            {/* Профиль */}
            <div className="card p-4 space-y-3">
              <div className="text-lg font-semibold">Профиль</div>
              <input className="border rounded px-3 py-2 w-full" placeholder="Имя" value={name} onChange={e=>setName(e.target.value)} />
              <input className="border rounded px-3 py-2 w-full" placeholder="Телефон" value={phone} onChange={e=>setPhone(e.target.value)} />
              <input className="border rounded px-3 py-2 w-full" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={mustSetPassword} onChange={e=>setMustSetPassword(e.target.checked)} />
                Требуется задать пароль (не завершена регистрация)
              </label>
              <div className="flex items-center gap-3">
                <button className="btn btn-primary" onClick={save}>Сохранить</button>
                {saveMsg && <span className="text-green-700 text-sm">{saveMsg}</span>}
              </div>
            </div>

            {/* Доступ и Telegram */}
            <div className="space-y-6">
              <div className="card p-4 space-y-3">
                <div className="text-lg font-semibold">Пароль / доступ</div>
                <div className="text-sm text-gray-600">
                  {customer.mustSetPassword ? 'Пароль не задан (нужно завершить регистрацию).' : 'Пароль установлен.'}
                </div>
                <div className="grid md:grid-cols-[1fr_auto] gap-3 items-end">
                  <div>
                    <label className="text-sm text-gray-600">Задать пароль вручную</label>
                    <input className="border rounded px-3 py-2 w-full" value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="Новый пароль (мин. 6 символов)" />
                  </div>
                  <button className="btn btn-outline" onClick={setPasswordManual}>Сохранить пароль</button>
                </div>
                <div className="flex items-center gap-3">
                  <button className="btn btn-outline" onClick={generatePassword}>Сгенерировать пароль</button>
                  {generated && <span className="text-sm">Пароль: <b className="font-mono">{generated}</b></span>}
                </div>
              </div>

              <div className="card p-4 space-y-2">
                <div className="text-lg font-semibold">Telegram</div>
                {customer.telegramUserId ? (
                  <>
                    <div className="text-sm">Статус: <span className="text-green-700">подключён</span></div>
                    <div className="text-sm">User ID: <span className="font-mono">{customer.telegramUserId}</span></div>
                    {customer.telegramUsername && <div className="text-sm">Username: @{customer.telegramUsername}</div>}
                    <button className="btn btn-outline" onClick={unlinkTelegram}>Отвязать Telegram</button>
                  </>
                ) : (
                  <div className="text-sm text-gray-600">Telegram не подключён. Подключение произойдёт автоматически при общении с нашим ботом.</div>
                )}
              </div>
            </div>

            {/* Заказы */}
            <div className="md:col-span-2 card p-4">
              <div className="text-lg font-semibold mb-2">Последние заказы</div>
              <div className="overflow-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left px-3 py-2">ID</th>
                      <th className="text-left px-3 py-2">Дата</th>
                      <th className="text-left px-3 py-2">Статус</th>
                      <th className="text-right px-3 py-2">Сумма</th>
                      <th className="px-3 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.length ? orders.map(o => (
                      <tr key={o.id} className="border-t">
                        <td className="px-3 py-2 font-mono">{o.id.slice(0,8)}</td>
                        <td className="px-3 py-2">{new Date(o.createdAt).toLocaleString()}</td>
                        <td className="px-3 py-2">{o.status}</td>
                        <td className="px-3 py-2 text-right">{o.totalRub} ₽</td>
                        <td className="px-3 py-2"><Link className="underline" href={`/admin/orders/${o.id}`}>Открыть</Link></td>
                      </tr>
                    )) : (
                      <tr><td className="px-3 py-3" colSpan={5}>Заказов пока нет</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}
      </div>
    </>
  );
}
