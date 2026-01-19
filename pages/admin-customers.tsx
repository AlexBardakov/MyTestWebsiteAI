// pages/admin-customers.tsx

export { getServerSideProps } from '../lib/withAdmin';

import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useState } from 'react';

type Row = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  mustSetPassword: boolean;
  telegramUserId?: string | null;
  telegramUsername?: string | null;
  telegramLinkedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  _count: { orders: number };
};


export default function AdminCustomersPage() {
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [linked, setLinked] = useState<'any'|'yes'|'no'>('any');
  const [registered, setRegistered] = useState<'any'|'yes'|'no'>('any');

  async function load() {
    setLoading(true);
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    if (linked !== 'any') qs.set('linked', linked);
    if (registered !== 'any') qs.set('registered', registered);
    const r = await fetch('/api/admin/customers?' + qs.toString());
    const d = await r.json();
    setItems(d?.items || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  return (
    <>
      <Head><title>Админ — Покупатели</title></Head>
      <div className="max-w-7xl mx-auto p-6">
        <div className="flex items-end gap-3 flex-wrap">
          <h1 className="text-2xl font-bold">Покупатели</h1>
          <input className="border rounded px-3 py-1" placeholder="Поиск (имя/тел/email/telegram)" value={q} onChange={e=>setQ(e.target.value)} />
          <select className="border rounded px-2 py-1" value={linked} onChange={e=>setLinked(e.target.value as any)}>
            <option value="any">Telegram: все</option>
            <option value="yes">Только подключённые</option>
            <option value="no">Без Telegram</option>
          </select>
          <select className="border rounded px-2 py-1" value={registered} onChange={e=>setRegistered(e.target.value as any)}>
            <option value="any">Регистрация: все</option>
            <option value="yes">Пароль установлен</option>
            <option value="no">Нужно задать пароль</option>
          </select>
          <button className="btn btn-outline" onClick={load}>Применить</button>
        </div>

        <div className="card mt-4 p-0 overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">Имя</th>
                <th className="text-left px-3 py-2">Контакты</th>
                <th className="text-left px-3 py-2">Telegram</th>
                <th className="text-left px-3 py-2">Регистрация</th>
                <th className="text-right px-3 py-2">Заказы</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="px-3 py-3" colSpan={6}>Загрузка…</td></tr>
              ) : items.length ? items.map(c => (
                <tr key={c.id} className="border-t">
                  <td className="px-3 py-2">{c.name || '—'}</td>
                  <td className="px-3 py-2">
                    {c.phone || '—'}<br/>
                    <span className="text-gray-500">{c.email || '—'}</span>
                  </td>
                  <td className="px-3 py-2">
                    {c.telegramUserId ? (
                      <>
                        <span className="text-green-700">подключён</span>{' '}
                        {c.telegramUsername && <span className="text-gray-500">@{c.telegramUsername}</span>}
                      </>
                    ) : <span className="text-gray-500">нет</span>}
                  </td>
                  <td className="px-3 py-2">
                    {c.mustSetPassword ? <span className="text-orange-700">нужен пароль</span> : <span className="text-green-700">ок</span>}
                  </td>
                  <td className="px-3 py-2 text-right">{c._count?.orders ?? 0}</td>
                  <td className="px-3 py-2"><Link className="underline" href={`/admin/customers/${c.id}`}>Открыть</Link></td>
                </tr>
              )) : (
                <tr><td className="px-3 py-3" colSpan={6}>Ничего не найдено</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
