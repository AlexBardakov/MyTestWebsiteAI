// pages/admin-orders.tsx

export { getServerSideProps } from '../lib/withAdmin';

import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useState } from 'react';

type Order = {
  id: string;
  createdAt: string;
  status: string;
  totalRub: number;
  customerName?: string|null;
  customerPhone?: string|null;
  customerEmail?: string|null;
  deliveryMethod?: 'pickup' | 'delivery';
};

export default function AdminOrdersPage() {
  const [items, setItems] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (status && status !== 'all') params.set('status', status);
    if (q) params.set('q', q);
    const r = await fetch('/api/admin/orders?' + params.toString());
    const d = await r.json();
    setItems(d.items || d || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  return (
    <>
      <Head><title>Заказы — Админ</title></Head>
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">Заказы</h1>
          <select className="border rounded px-2 py-1" value={status} onChange={e=>setStatus(e.target.value)}>
            <option value="all">Все статусы</option>
            <option value="new">Новый</option>
            <option value="picking">В сборке</option>
            <option value="awaiting_payment">Ожидает оплаты</option>
            <option value="paid">Оплачен</option>
            <option value="completed">Завершён</option>
            <option value="cancelled">Отменён</option>
          </select>
          <input
            className="border rounded px-3 py-1"
            placeholder="Поиск (тел/почта/имя/ID)"
            value={q}
            onChange={e=>setQ(e.target.value)}
          />
          <button className="btn btn-outline" onClick={load}>Применить</button>
        </div>

        <div className="card">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">ID</th>
                <th className="text-left px-3 py-2">Дата</th>
                <th className="text-left px-3 py-2">Клиент</th>
                <th className="text-left px-3 py-2">Контакт</th>
                <th className="text-left px-3 py-2">Получение</th>
                <th className="text-left px-3 py-2">Сумма</th>
                <th className="text-left px-3 py-2">Статус</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="px-3 py-3" colSpan={8}>Загрузка…</td></tr>
              ) : items.length ? items.map(o => (
                <tr key={o.id} className="border-t">
                  <td className="px-3 py-2 font-mono">{o.id.slice(0,8)}</td>
                  <td className="px-3 py-2">{new Date(o.createdAt).toLocaleString()}</td>
                  <td className="px-3 py-2">{o.customerName || '-'}</td>
                  <td className="px-3 py-2">{o.customerPhone || o.customerEmail || '-'}</td>
                  <td className="px-3 py-2">{o.deliveryMethod === 'delivery' ? 'Доставка' : 'Самовывоз'}</td>
                  <td className="px-3 py-2 font-semibold">{o.totalRub} ₽</td>
                  <td className="px-3 py-2">{o.status}</td>
                  <td className="px-3 py-2">
                    <Link className="underline" href={`/admin/orders/${o.id}`}>Открыть</Link>
                  </td>
                </tr>
              )) : (
                <tr><td className="px-3 py-3" colSpan={8}>Ничего не найдено</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
