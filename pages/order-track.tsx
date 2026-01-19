// pages/order-track.tsx
import { FormEvent, useEffect, useRef, useState } from 'react';

type OrderItem = {
  id: string;
  productName: string;
  unit: 'kg'|'pcs';
  priceRub: number;
  quantity: number;
  lineTotalRub: number;
};

type Order = {
  id: string;
  createdAt: string;
  status: string; // 'Новый' | 'ожидает оплаты' | 'Оплачено' | ...
  totalRub: number;
  customerName: string;
  deliveryMethod: 'PICKUP'|'DELIVERY';
  address?: string | null;
  comment?: string | null;
  items: OrderItem[];
  // возможные поля, где может лежать уже созданная платежная ссылка:
  paymentUrl?: string | null;
  paymentLink?: string | null;
  payUrl?: string | null;
  payment?: { url?: string | null; confirmationUrl?: string | null; confirmation_url?: string | null } | null;
};

export default function OrderTrack() {
  const [orderId, setOrderId] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);

  // --- оплата / создание ссылки ---
  const [payLoading, setPayLoading] = useState(false);
  const [polling, setPolling] = useState(false);
  const pollTimer = useRef<NodeJS.Timeout | null>(null);
  const pollTicks = useRef(0);

  function isAwaitingPayment(status: string | undefined) {
    const s = (status || '').trim().toUpperCase().replace('Ё','Е');
    return [
      'AWAITING_PAYMENT',
      'WAITING_PAYMENT',
      'ОЖИДАЕТ ОПЛАТЫ',
      'ОЖИДАНИЕ ОПЛАТЫ',
      'ОЖИДАЕТ ОПЛАТУ',
      'ЖДЕМ ОПЛАТУ',
    ].includes(s);
  }
  function isPaid(status: string | undefined) {
    const s = (status || '').trim().toUpperCase().replace('Ё','Е');
    return ['PAID', 'ОПЛАЧЕНО', 'ОПЛАЧЕН'].includes(s);
  }

  async function lookup(id?: string, tel?: string) {
    const theId = (id ?? orderId).trim();
    const thePhone = (tel ?? phone).trim();
    if (!theId || !thePhone) {
      setError('Введите номер заказа и телефон');
      return null;
    }
    try {
      setLoading(true);
      setError(null);
      const r = await fetch('/api/orders/lookup', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ id: theId, phone: thePhone }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || 'Не найдено');
      setOrder(data as Order);
      return data as Order;
    } catch (e: any) {
      setError(e?.message || 'Ошибка');
      setOrder(null);
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await lookup();
  }

  function stopPolling() {
    if (pollTimer.current) clearInterval(pollTimer.current);
    pollTimer.current = null;
    pollTicks.current = 0;
    setPolling(false);
  }

  useEffect(() => () => stopPolling(), []);

  /* --------------------------- работа с pay-ссылкой -------------------------- */

  function extractPayUrl(o?: Order | null): string | null {
    if (!o) return null;
    const cand = [
      o.paymentUrl,
      o.paymentLink,
      o.payUrl,
      o.payment?.url,
      o.payment?.confirmationUrl,
      o.payment?.confirmation_url,
    ].filter(Boolean) as string[];
    const url = cand.find((u) => /^https?:\/\//i.test(u));
    return url || null;
  }

  // Попытка получить уже созданную ссылку БЕЗ генерации новой
  async function fetchExistingPayLink(id: string): Promise<string | null> {
    const getEndpoints = [
      `/api/orders/${id}/pay`,       // GET — отдать уже созданную ссылку, 404 если нет
      `/api/orders/${id}/payment`,   // GET — данные о платеже, внутри будет url
      `/api/payments/by-order?id=${encodeURIComponent(id)}`, // GET — ваш кастомный вариант
    ];
    for (const url of getEndpoints) {
      try {
        const r = await fetch(url, { method: 'GET' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) continue;
        const payUrl = j?.url || j?.payUrl || j?.paymentUrl || j?.confirmation_url || j?.confirmationUrl;
        if (typeof payUrl === 'string' && /^https?:\/\//i.test(payUrl)) return payUrl;
      } catch {/* try next */}
    }
    return null;
  }

  // Создание новой ссылки — используем только если не было найдено существующей
  async function createPayLink(id: string): Promise<string> {
    const postEndpoints = [
      `/api/orders/${id}/pay`,
      `/api/orders/pay-link`,
      `/api/payments/create-link`,
      `/api/payments/initiate`,
    ];
    for (const url of postEndpoints) {
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type':'application/json' },
          body: JSON.stringify({ id, phone }), // доп. валидация по телефону
        });
        const j = await r.json().catch(() => ({}));
        const payUrl = j?.url || j?.payUrl || j?.confirmation_url || j?.confirmationUrl;
        if (r.ok && typeof payUrl === 'string' && /^https?:\/\//i.test(payUrl)) {
          return payUrl;
        }
      } catch {/* try next */}
    }
    throw new Error('Не удалось получить ссылку на оплату');
  }

  async function startPayment() {
    if (!order) return;
    setPayLoading(true);
    try {
      // 1) если админ уже сделал — используем её
      let url = extractPayUrl(order);

      // 2) если в объекте нет — пробуем получить существующую по GET
      if (!url) {
        url = await fetchExistingPayLink(order.id);
      }

      // 3) если нет и на сервере — создаём
      if (!url) {
        url = await createPayLink(order.id);
      }

      // сохраним в состоянии, чтобы при повторном нажатии не генерировать новую
      setOrder((prev) => (prev ? { ...prev, paymentUrl: url } : prev));

      // открываем оплату
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      if (!w) {
        location.href = url; // на случай блокировки попапа
        return;
      }

      // запускаем автообновление статуса
      setPolling(true);
      pollTicks.current = 0;
      if (pollTimer.current) clearInterval(pollTimer.current);
      pollTimer.current = setInterval(async () => {
        pollTicks.current += 1;
        const updated = await lookup(order.id, phone);
        if (updated && isPaid(updated.status)) {
          stopPolling();
        }
        if (pollTicks.current >= 24) stopPolling(); // максимум ~2 минуты
      }, 5000);
    } catch (e: any) {
      setError(e?.message || 'Ошибка оплаты');
    } finally {
      setPayLoading(false);
    }
  }

  /* ----------------------------------- UI ----------------------------------- */

  return (
    <div className="max-w-3xl mx-auto p-4">
      <h1 className="text-2xl font-bold mb-3">Статус заказа</h1>

      <form onSubmit={onSubmit} className="border rounded p-3 grid gap-3">
        <input
          className="border rounded px-3 py-2"
          placeholder="Номер заказа (UUID или первые 8 символов)"
          value={orderId}
          onChange={e=>setOrderId(e.target.value)}
        />
        <input
          className="border rounded px-3 py-2"
          placeholder="Телефон (как при оформлении)"
          value={phone}
          onChange={e=>setPhone(e.target.value)}
        />
        <button className="btn btn-primary w-full md:w-auto" disabled={loading} type="submit">
          {loading ? 'Ищем…' : 'Показать статус'}
        </button>
        {error && <div className="text-red-600 text-sm">{error}</div>}
      </form>

      {order && (
        <div className="mt-4 border rounded p-3 space-y-2">
          <div className="font-semibold">
            Заказ #{order.id.slice(0,8)} • {new Date(order.createdAt).toLocaleString()}
          </div>
          <div className="text-sm text-gray-700">
            Статус: <b>{order.status}</b>
            {polling && <span className="ml-2 text-gray-500">(обновляем…)</span>}
          </div>
          <div className="text-sm text-gray-700">Клиент: {order.customerName}</div>
          <div className="text-sm text-gray-700">
            {order.deliveryMethod === 'DELIVERY' ? `Доставка: ${order.address || '-'}` : 'Самовывоз'}
          </div>

          <div className="mt-2 text-sm">
            {(order.items || []).map(it => (
              <div key={it.id} className="flex justify-between">
                <div>• {it.productName}</div>
                <div>
                  {it.unit === 'kg' ? `${(it.quantity/1000).toFixed(2)} кг` : `${it.quantity} шт`} × {it.priceRub} ₽ = <b>{it.lineTotalRub} ₽</b>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-2 font-semibold">Итого: {order.totalRub} ₽</div>
          {order.comment && <div className="mt-1 text-gray-700">Комментарий: {order.comment}</div>}

          {/* Блок оплаты для гостей при статусе "ожидает оплаты" */}
          {isAwaitingPayment(order.status) && (
            <div className="mt-3 p-3 rounded-lg border bg-yellow-50/60">
              <div className="text-sm text-yellow-900">
                Заказ ожидает оплаты. Если Вы уже оплатили заказ, но статус заказа не сменился, то Вы можете нажать на кнопку проверки статуса оплаты вручную.
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  className="btn"
                  onClick={startPayment}
                  disabled={payLoading || loading}
                >
                  {payLoading ? 'Готовим оплату…' : 'Оплатить'}
                </button>
                <button
                  className="btn"
                  onClick={() => lookup(order.id, phone)}
                  disabled={loading}
                  title="Проверить статус вручную"
                >
                  Проверить оплату
                </button>
                {polling && (
                  <button className="btn-outline" onClick={stopPolling}>
                    Остановить автообновление
                  </button>
                )}
              </div>
              <div className="text-xs text-yellow-800 mt-1">
                Если вы не зарегистрированы — сохраните номер заказа. По нему можно проверять статус в любой момент.
              </div>
            </div>
          )}

          {/* Готовность */}
          {isPaid(order.status) && (
            <div className="mt-3 p-3 rounded-lg border bg-green-50">
              <div className="text-sm text-green-800 font-medium">Оплата получена. Спасибо!</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
