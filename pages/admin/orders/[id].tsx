// pages/admin/orders/[id].tsx
export { getServerSideProps } from '../../../lib/withAdmin';

import Head from 'next/head';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import AdminDiscountBanner from '../../../components/AdminDiscountBanner';

type Item = {
  id: string;
  productId: string;
  productName: string;
  unit: 'kg' | 'pcs' | string;
  priceRub: number;     // за кг (весовые) или за шт (МОЖНО с копейками)
  quantity: number;     // граммы (весовые) или штуки
  lineTotalRub: number; // итог по строке (с копейками)
  _basePriceRub?: number;
  _discMode?: 'percent' | 'rub';
  _discValue?: number;
};

type Customer = {
  id: string;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  discountPercent?: number | null;
};

type Order = {
  id: string;
  createdAt: string;
  status: 'new' | 'picking' | 'awaiting_payment' | 'paid' | 'completed' | 'cancelled' | 'payment_failed';
  totalRub: number;
  deliveryRub: number;
  deliveryMethod: 'pickup' | 'delivery';
  deliveryAddress?: string | null;
  paymentLink?: string | null;
  comment?: string | null;
  customer?: Customer | null;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  items: Item[];
};

type Product = { id: string; name: string; unit: 'kg' | 'pcs' | string; priceRub: number; remainder: number };

const ConstructorMap = dynamic(() => import('../../../components/YandexConstructorMap'), { ssr: false, loading: () => null });

function isWeightUnit(u?: string | null) {
  const s = String(u || '').trim().toLowerCase();
  return s === 'kg' || s === 'кг' || s === 'g' || s === 'гр' || s === 'гр.' || s === 'gram' || s === 'grams';
}

/** ===== Работа с деньгами (рубли.копейки) ===== */
function r2(n: number) {
  return Math.round((Number(n) || 0) * 100) / 100;
}
function moneyStr(n: number) {
  return r2(n).toFixed(2);
}
function toMoney(v: any) {
  // поддержим ввод через запятую
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? r2(n) : 0;
}
function toInt(v: any) {
  return Math.max(0, Math.floor(Number(v || 0)));
}

export default function AdminOrderDetail() {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  // поля «шапки»
  const [status, setStatus] = useState<Order['status']>('new');
  const [paymentLink, setPaymentLink] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryRub, setDeliveryRub] = useState(0); // МОЖНО с копейками
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [comment, setComment] = useState('');

  // товары каталога + добавление
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [pQuery, setPQuery] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  const [newQty, setNewQty] = useState<number>(100); // по умолчанию 100 грамм

  // черновик позиций
  const [draftItems, setDraftItems] = useState<Item[] | null>(null);

  // скидки
  const [discountMode, setDiscountMode] = useState<'percent' | 'rub'>('percent');
  const [discountValue, setDiscountValue] = useState<number>(0);

  // статусы UI
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveOk, setSaveOk] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const pollRef = useRef<NodeJS.Timeout | null>(null);
  
  const isDirtyRef = useRef(false);
function markDirty() { isDirtyRef.current = true; }
function clearDirty() { isDirtyRef.current = false; }

  const itemsServer: Item[] = order?.items ?? [];
  const itemsDraft: Item[] = draftItems ?? itemsServer;

  const accountDiscountPercent = order?.customer?.discountPercent ?? 0;

  /** применяем цену и количество → бетонные итоги строки в копейках */
  function applyLineTotals(it: Item, newPrice: number, newQty: number) {
    const p = r2(Number(newPrice || 0)); // цена за кг/шт (копейки допустимы)
    const q = toInt(newQty);             // граммы/шт (целые)
    const line = isWeightUnit(it.unit) ? r2(p * (q / 1000)) : r2(p * q);
    return { priceRub: p, quantity: q, lineTotalRub: line };
  }

  function normalizeServerItem(it: Item): Item {
    // пересчитываем lineTotalRub для весовых сразу (гр → кг)
    const applied = applyLineTotals(it, it.priceRub, it.quantity);
    return {
      ...it,
      ...applied,
      _basePriceRub: it._basePriceRub ?? it.priceRub,
      _discMode: it._discMode ?? 'percent',
      _discValue: it._discValue ?? 0,
    };
  }

  /** ===== Итоги по чеку (копейки) ===== */
  const itemsSumDraft = useMemo(
    () => r2(itemsDraft.reduce((a, i) => a + (i.lineTotalRub || 0), 0)),
    [itemsDraft]
  );

  const accountDiscountRub = useMemo(() => {
    const p = Math.max(0, Math.min(100, Number(accountDiscountPercent || 0)));
    return r2(itemsSumDraft * (p / 100));
  }, [itemsSumDraft, accountDiscountPercent]);

  const adminDiscountRub = useMemo(() => {
    if (discountMode === 'percent') {
      const p = Math.max(0, Math.min(100, Number(discountValue || 0)));
      return r2(itemsSumDraft * (p / 100));
    }
    const rub = toMoney(discountValue);
    return Math.min(rub, itemsSumDraft);
  }, [discountMode, discountValue, itemsSumDraft]);

  const itemsAfterAllDiscounts = Math.max(0, r2(itemsSumDraft - accountDiscountRub - adminDiscountRub));
  const previewTotal = r2(itemsAfterAllDiscounts + toMoney(deliveryRub));

  const filteredProducts = useMemo(() => {
    const q = pQuery.trim().toLowerCase();
    if (!q) return allProducts;
    return allProducts.filter((p) => (p.name || '').toLowerCase().includes(q));
  }, [allProducts, pQuery]);

  async function load(orderId: string) {
    setLoading(true);
    setErr(null);
    setSaveOk(null);
    try {
      const r = await fetch('/api/admin/orders/' + orderId);
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error || 'Ошибка загрузки');

      setOrder(d);
      setStatus(d.status);
      setPaymentLink(d.paymentLink || '');
      setDeliveryMethod(d.deliveryMethod || 'pickup');
      setDeliveryAddress(d.deliveryAddress || '');
      setDeliveryRub(toMoney(d.deliveryRub || 0));
      setCustomerName(d.customerName || d.customer?.name || '');
      setCustomerPhone(d.customerPhone || d.customer?.phone || '');
      setCustomerEmail(d.customerEmail || d.customer?.email || '');
      setComment(d.comment || '');

      setDraftItems((d.items || []).map((i: Item) => normalizeServerItem(i)));

      setDiscountMode('percent');
      setDiscountValue(0);
    } catch (e: any) {
      setErr(e?.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  function updateDraftRow(itemId: string, patch: Partial<Item>) {
    setDraftItems((prev) => {
      if (!prev) return prev;
      return prev.map((it) => {
        if (it.id !== itemId) return it;
        const next = { ...it };

        if (patch.priceRub !== undefined) {
          const p = toMoney(patch.priceRub);
          next._basePriceRub = p;
          next._discValue = 0;
        }

        const applied = applyLineTotals(
          next,
          patch.priceRub !== undefined ? toMoney(patch.priceRub) : next.priceRub,
          patch.quantity !== undefined ? toInt(patch.quantity) : next.quantity,
        );
        return { ...next, ...applied };
      });
    });
  }

  function setItemDiscount(itemId: string, mode: 'percent' | 'rub', value: number) {
    setDraftItems((prev) => {
      if (!prev) return prev;
      return prev.map((it) => {
        if (it.id !== itemId) return it;
        const base = r2(it._basePriceRub ?? it.priceRub);
        const v = mode === 'percent' ? toInt(value) : toMoney(value);
        let targetPrice = base;

        if (mode === 'percent') {
          const p = Math.max(0, Math.min(100, v));
          targetPrice = r2(base * (100 - p) / 100);
        } else {
          targetPrice = Math.max(0, r2(base - v));
        }

        const applied = applyLineTotals(it, targetPrice, it.quantity);
        return { ...it, _discMode: mode, _discValue: v, ...applied };
      });
    });
  }

  function clearItemDiscount(itemId: string) {
    setDraftItems((prev) => {
      if (!prev) return prev;
      return prev.map((it) => {
        if (it.id !== itemId) return it;
        const base = r2(it._basePriceRub ?? it.priceRub);
        const applied = applyLineTotals(it, base, it.quantity);
        return { ...it, _discValue: 0, _discMode: 'percent', ...applied };
      });
    });
  }

  /** ЕДИНАЯ КНОПКА: сохраняем «шапку» → позиции → фиксируем totalRub на сервере */
  async function saveAll() {
    if (!order) return;
    if (saveBusy) return;
    setSaveBusy(true);
    setErr(null);
    setSaveOk(null);

    try {
      // 1) сохранить «шапку» (включая deliveryRub + totalRub)
      const patchBody = {
        status,
        paymentLink,
        deliveryMethod,
        deliveryAddress,
        deliveryRub: toMoney(deliveryRub),
        customerName,
        customerPhone,
        customerEmail,
        comment,
        totalRub: previewTotal, // ← фиксируем сумму заказа (если API округляет — ок, на оплату мы шлём копейки)
      };
      const rMain = await fetch('/api/admin/orders/' + order.id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patchBody),
      });
      const dMain = await rMain.json();
      if (!rMain.ok) throw new Error(dMain?.error || 'Ошибка сохранения заказа');

      // 2) подготовить позиции к сохранению с учётом СКИДКИ на чек
      let toSave = (draftItems || []).map((i) => ({ ...i }));

      const sum = toSave.reduce((a, it) => a + (it.lineTotalRub || 0), 0);
      if (sum > 0) {
        if (discountMode === 'percent' && discountValue > 0) {
          const p = Math.max(0, Math.min(100, Number(discountValue || 0)));
          const factor = (100 - p) / 100;
          toSave = toSave.map((it) => {
            const newPrice = Math.max(0, r2(it.priceRub * factor));
            const t = applyLineTotals(it, newPrice, it.quantity);
            return { ...it, ...t };
          });
        } else if (discountMode === 'rub' && discountValue > 0) {
          const rub = Math.min(toMoney(discountValue), sum);
          const factor = (sum - rub) / sum;
          toSave = toSave.map((it) => {
            const newPrice = Math.max(0, r2(it.priceRub * factor));
            const t = applyLineTotals(it, newPrice, it.quantity);
            return { ...it, ...t };
          });
        }
      }

      // 3) отправить только изменения по строкам (PUT /api/admin/orders/items)
      const serverById = new Map(itemsServer.map((i) => [i.id, i]));
      const patches: Promise<any>[] = [];
      for (const d of toSave) {
        const orig = serverById.get(d.id);
        if (!orig) continue;
        const qChanged = d.quantity !== orig.quantity;
        const pChanged = r2(d.priceRub) !== r2(orig.priceRub);
        if (!qChanged && !pChanged) continue;
        patches.push(
          fetch('/api/admin/orders/items', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: order.id,
              itemId: d.id,
              quantity: qChanged ? d.quantity : undefined,
              priceRub: pChanged ? r2(d.priceRub) : undefined,
            }),
          }).then((r) => r.json()),
        );
      }
      if (patches.length) await Promise.all(patches);

      // 4) перезагрузить заказ — и сразу НОРМАЛИЗОВАТЬ весовые строки
      const r = await fetch('/api/admin/orders/' + order.id);
      const d = await r.json();
      if (r.ok) {
        setOrder(d);
        setStatus(d.status);
        setPaymentLink(d.paymentLink || '');
        setDeliveryMethod(d.deliveryMethod || 'pickup');
        setDeliveryAddress(d.deliveryAddress || '');
        setDeliveryRub(toMoney(d.deliveryRub || 0));
        setCustomerName(d.customerName || d.customer?.name || '');
        setCustomerPhone(d.customerPhone || d.customer?.phone || '');
        setCustomerEmail(d.customerEmail || d.customer?.email || '');
        setComment(d.comment || '');
        setDraftItems((d.items || []).map((i: Item) => normalizeServerItem(i)));
        setDiscountValue(0);
      }

      setSaveOk('Заказ сохранён');
      setTimeout(() => setSaveOk(null), 2000);
    } catch (e: any) {
      setErr(e?.message || 'Не удалось сохранить заказ');
    } finally {
      setSaveBusy(false);
      // подстраховка: пингнем напоминания (не сломает, если нет)
      fetch('/api/telegram/process-reminders').catch(() => {});
      fetch('/api/admin/orders/new-count').catch(() => {});
      fetch('/api/admin/new-count').catch(() => {});
    }
  }

  async function addItem(productId: string) {
    if (!order) return;
    if (!productId) return;
    const qty = toInt(newQty);
    if (!qty) return;

    setErr(null);
    const r = await fetch('/api/admin/orders/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: order.id, productId, quantity: qty }),
    });
    const d = await r.json();
    if (!r.ok) {
      setErr(d?.error || 'Не удалось добавить позицию');
      return;
    }
    setOrder(d);
    setDraftItems((d.items || []).map((i: Item) => normalizeServerItem(i)));
    setSelected(null);
    setPQuery('');
    setNewQty(100);
    setSaveOk('Позиция добавлена');
    setTimeout(() => setSaveOk(null), 1200);
  }

  async function removeItem(itemId: string) {
    if (!order) return;
    const r = await fetch('/api/admin/orders/items', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: order.id, itemId }),
    });
    const d = await r.json();
    if (!r.ok) {
      setErr(d?.error || 'Не удалось удалить позицию');
      return;
    }
    setOrder(d);
    setDraftItems((d.items || []).map((i: Item) => normalizeServerItem(i)));
    setSaveOk('Позиция удалена');
    setTimeout(() => setSaveOk(null), 1200);
  }

  /** Сформировать ссылку — передаём ФИНАЛЬНУЮ сумму из админки */
  async function createPaymentLink() {
  if (!order) return;
  setErr(null);
  try {
    const r = await fetch(`/api/payments/cloudpayments/create-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: order.id,
        source: 'admin',                                  // даёт новый InvoiceId
        amountRub: Number((Math.round(previewTotal*100)/100).toFixed(2)), // финал + доставка, с копейками
      }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error || 'Не удалось создать ссылку');

    const url = j.url || j.paymentLink || '';
    setPaymentLink(url);
    if (status === 'new') setStatus('awaiting_payment');

    // 🔒 Попробуем сразу зафиксировать ссылку и статус на сервере, чтобы не было гонок
    try {
      await fetch(`/api/admin/orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // передаём только то, что сервер точно примет
          paymentLink: url,
          status: status === 'new' ? 'awaiting_payment' : status,
        }),
      });
    } catch {}

    setSaveOk('Ссылка на оплату создана');
    setTimeout(() => setSaveOk(null), 1500);
  } catch (e: any) {
    setErr(e?.message || 'Ошибка создания ссылки');
  }
}

  function copyLink() {
    if (!paymentLink) return;
    navigator.clipboard?.writeText(paymentLink);
    setSaveOk('Ссылка скопирована');
    setTimeout(() => setSaveOk(null), 1000);
  }

  // первичная загрузка
  useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.pathname.split('/').pop() || '';
    if (id) load(id);
  }, []);

  // каталог продуктов
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/products');
        const d = await r.json();
        setAllProducts(Array.isArray(d) ? d : []);
      } catch {
        setAllProducts([]);
      }
    })();
  }, []);

  // плавный опрос статуса, когда ожидает оплаты
  // 🔁 Обновление статуса «вживую» после создания ссылки/оплаты
useEffect(() => {
  if (!order) return;

  let active = true;
  let timer: any;

  async function pollOnce() {
    if (!active) return;
    try {
      const r = await fetch(`/api/admin/orders/status?id=${order.id}&t=${Date.now()}`, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (r.ok) {
        const j = await r.json();
        if (!active) return;

        // Мягко обновляем только то, что нужно на экране
        if (j?.status && j.status !== status) setStatus(j.status);
        if (j?.paymentLink !== undefined) setPaymentLink(j.paymentLink || '');

        // Как только статус перестал быть "awaiting_payment":
        if (j?.status && j.status !== 'awaiting_payment') {
          // Если пользователь ничего не редактировал — можно мягко перезагрузить весь заказ
          if (!isDirtyRef.current) {
            await load(order.id); // перетащит свежие серверные данные
          } else {
            // Иначе не трогаем черновик, просто сообщим визуально
            setSaveOk('Оплата получена — статус обновлён');
            setTimeout(() => setSaveOk(null), 2000);
          }
          return; // останавливаем цикл, статус уже конечный
        }
      }
    } catch {
      // тихо повторим позже
    }
    // Делаем опрос почаще, чтобы быстро отобразить смену статуса
    timer = setTimeout(pollOnce, 3000);
  }

  if (status === 'awaiting_payment') {
    pollOnce();
  }

  function onFocus() {
    if (status === 'awaiting_payment') {
      if (timer) clearTimeout(timer);
      pollOnce();
    }
  }
  window.addEventListener('visibilitychange', onFocus);
  window.addEventListener('focus', onFocus);

  return () => {
    active = false;
    if (timer) clearTimeout(timer);
    window.removeEventListener('visibilitychange', onFocus);
    window.removeEventListener('focus', onFocus);
  };
}, [status, order?.id]);



  return (
    <>
      <Head><title>Заказ — admin</title></Head>
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="text-2xl font-bold">Заказ #{order?.id?.slice(0, 8) || ''}</div>
          <Link className="underline" href="/admin-orders">← к списку</Link>
        </div>

        {loading || !order ? (
          <div className="rounded-xl border p-4">Загрузка…</div>
        ) : (
          <>
            {!!err && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700">{err}</div>}
            {!!saveOk && <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-green-700">{saveOk}</div>}

            <AdminDiscountBanner
              customerId={order?.customer?.id || order?.customerId || null}
              customerEmail={order?.customer?.email || order?.customerEmail || null}
              customerPhone={order?.customer?.phone || order?.customerPhone || null}
              itemsSubtotalRub={itemsSumDraft}
            />

            <div className="rounded-2xl border p-4 grid md:grid-cols-2 gap-6 bg-white">
              <div className="space-y-3">
                <div className="text-lg font-semibold">Статус и оплата</div>
                <div className="flex flex-wrap gap-3 items-center">
                  <select className="border rounded px-2 py-1" value={status} onChange={(e) => setStatus(e.target.value as Order['status'])}>
                    <option value="new">Новый</option>
                    <option value="picking">В сборке</option>
                    <option value="awaiting_payment">Ожидает оплаты</option>
                    <option value="paid">Оплачен</option>
                    <option value="completed">Завершён</option>
                    <option value="cancelled">Отменён</option>
                    <option value="payment_failed">Платёж не прошёл</option>
                  </select>
                  <button className="px-3 py-1.5 rounded-lg border hover:bg-gray-50" onClick={createPaymentLink} disabled={status === 'paid' || status === 'completed'}>
                    Сформировать ссылку
                  </button>
                </div>

                <div className="flex gap-2 items-center">
                  <input className="border rounded px-2 py-1 w-full" placeholder="Ссылка на оплату" value={paymentLink} onChange={(e) => setPaymentLink(e.target.value)} />
                  <a className={`px-3 py-1.5 rounded-lg border ${!paymentLink ? 'pointer-events-none opacity-50' : 'hover:bg-gray-50'}`} href={paymentLink || '#'} target="_blank" rel="noreferrer">
                    Открыть
                  </a>
                  <button className="px-3 py-1.5 rounded-lg border hover:bg-gray-50" onClick={copyLink} disabled={!paymentLink}>
                    Копировать
                  </button>
                </div>

                <div className="mt-2 rounded-xl border p-3 text-sm bg-gray-50">
                  <div className="flex justify-between"><span>Товары</span><span>{moneyStr(itemsSumDraft)} ₽</span></div>
                  <div className="flex justify-between"><span>Скидка аккаунта ({accountDiscountPercent ?? 0}%)</span><span>-{moneyStr(accountDiscountRub)} ₽</span></div>
                  <div className="flex justify-between">
                    <span>Скидка администратора ({discountMode === 'percent' ? `${Math.max(0, Math.min(100, toInt(discountValue || 0)))}%` : 'руб'})</span>
                    <span>-{moneyStr(adminDiscountRub)} ₽</span>
                  </div>
                  <div className="flex justify-between"><span>Итого за товары</span><span>{moneyStr(itemsAfterAllDiscounts)} ₽</span></div>
                  <div className="flex justify-between"><span>Доставка</span><span>{moneyStr(deliveryRub)} ₽</span></div>
                  <div className="flex justify-between font-semibold mt-1"><span>Итого к оплате</span><span>{moneyStr(previewTotal)} ₽</span></div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-lg font-semibold">Данные клиента</div>
                <div className="grid gap-2">
                  <input className="border rounded px-2 py-1 w-full" placeholder="Имя" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                  <input className="border rounded px-2 py-1 w-full" placeholder="Телефон" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
                  <input className="border rounded px-2 py-1 w-full" placeholder="Email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
                  <textarea className="border rounded px-2 py-1 w-full" placeholder="Комментарий" value={comment} onChange={(e) => setComment(e.target.value)} />
                </div>

                <div className="mt-2">
                  <div className="text-sm text-gray-600 mb-1">Получение</div>
                  <div className="flex flex-col gap-2">
                    <label className="inline-flex items-center gap-2">
                      <input type="radio" name="dm" value="pickup" checked={deliveryMethod === 'pickup'} onChange={() => setDeliveryMethod('pickup')} />
                      Самовывоз
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input type="radio" name="dm" value="delivery" checked={deliveryMethod === 'delivery'} onChange={() => setDeliveryMethod('delivery')} />
                      Доставка курьером
                    </label>
                  </div>

                  {deliveryMethod === 'delivery' && (
                    <div className="mt-2 space-y-2">
                      <textarea className="border rounded px-2 py-1 w-full" placeholder="Адрес доставки" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} />
                      <div className="rounded-lg border"><ConstructorMap height={220} /></div>
                      <div>
                        <label className="text-sm text-gray-600">Стоимость доставки, ₽</label>
                        <input
                          type="number"
                          step="0.01"
                          className="border rounded px-2 py-1 w-40 ml-2"
                          value={deliveryRub}
                          onChange={(e) => setDeliveryRub(toMoney(e.target.value))}
                        />
                      </div>
                    </div>
                  )}

                  {/* ОДНА КНОПКА СОХРАНЕНИЯ */}
                  <button
                    className="mt-3 px-3 py-2 rounded-lg border bg-black text-white hover:opacity-90 disabled:opacity-50"
                    onClick={saveAll}
                    disabled={saveBusy}
                    title="Сохранить заказ (шапка + позиции + сумма)"
                  >
                    {saveBusy ? 'Сохранение…' : 'Сохранить заказ'}
                  </button>
                </div>
              </div>
            </div>

            {/* Позиции */}
            <div className="rounded-2xl border p-4 bg-white">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="text-xl font-semibold">Позиции</div>
                <div className="text-lg font-bold">Предварительно: {moneyStr(previewTotal)} ₽</div>
              </div>

              {/* Скидка на чек */}
              <div className="mt-3 rounded-xl border p-3 bg-gray-50">
                <div className="text-sm text-gray-600 mb-1">Скидка на весь чек (применится при сохранении)</div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center gap-2">
                    <label className="inline-flex items-center gap-1">
                      <input type="radio" name="disc" checked={discountMode === 'percent'} onChange={() => setDiscountMode('percent')} />
                      %
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <input type="radio" name="disc" checked={discountMode === 'rub'} onChange={() => setDiscountMode('rub')} />
                      ₽
                    </label>
                  </div>
                  <input
                    type="number"
                    step={discountMode === 'percent' ? 1 : 0.01}
                    className="border rounded px-2 py-1 w-28"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(discountMode === 'percent' ? toInt(e.target.value) : toMoney(e.target.value))}
                    min={0}
                    max={discountMode === 'percent' ? 100 : undefined}
                  />
                  <div className="text-xs text-gray-500">Итоговая скидка: <b>{moneyStr(adminDiscountRub)} ₽</b></div>
                </div>
              </div>

              {/* Таблица */}
              <div className="overflow-auto mt-3">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left px-3 py-2">Название</th>
                      <th className="text-right px-3 py-2">Цена</th>
                      <th className="text-right px-3 py-2">Скидка (позиция)</th>
                      <th className="text-right px-3 py-2">Кол-во</th>
                      <th className="text-right px-3 py-2">Сумма</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {itemsDraft.length ? itemsDraft.map((it) => (
                      <tr key={it.id} className="border-t align-top">
                        <td className="px-3 py-2">
                          <div className="font-medium">{it.productName}</div>
                          <div className="text-xs text-gray-500">{isWeightUnit(it.unit) ? 'весовой товар (цена за кг)' : 'штучный товар'}</div>
                        </td>

                        {/* Цена */}
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            step="0.01"
                            className="border rounded px-2 py-1 w-28 text-right"
                            value={it.priceRub}
                            onChange={(e) => {
                              const v = toMoney(e.target.value);
                              updateDraftRow(it.id, { priceRub: v });
                            }}
                          />
                          <div className="text-[11px] text-gray-500 mt-1">базовая: {moneyStr(it._basePriceRub ?? it.priceRub)} ₽</div>
                        </td>

                        {/* Скидка на позицию */}
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <select
                              className="border rounded px-1 py-1"
                              value={it._discMode || 'percent'}
                              onChange={(e) => setItemDiscount(it.id, e.target.value as 'percent' | 'rub', it._discValue || 0)}
                            >
                              <option value="percent">%</option>
                              <option value="rub">₽</option>
                            </select>
                            <input
                              type="number"
                              step={(it._discMode || 'percent') === 'percent' ? 1 : 0.01}
                              className="border rounded px-2 py-1 w-24 text-right"
                              value={it._discValue || 0}
                              onChange={(e) => {
                                const v = (it._discMode || 'percent') === 'percent' ? toInt(e.target.value) : toMoney(e.target.value);
                                setItemDiscount(it.id, (it._discMode || 'percent'), v);
                              }}
                              min={0}
                              max={(it._discMode || 'percent') === 'percent' ? 100 : undefined}
                            />
                            <button className="text-xs underline text-gray-600" onClick={() => clearItemDiscount(it.id)}>сброс</button>
                          </div>
                        </td>

                        {/* Количество */}
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            className="border rounded px-2 py-1 w-28 text-right"
                            step={isWeightUnit(it.unit) ? 50 : 1}
                            value={it.quantity}
                            onChange={(e) => {
                              const v = toInt(e.target.value);
                              updateDraftRow(it.id, { quantity: v });
                            }}
                          />
                          <div className="text-xs text-gray-500 mt-1">{isWeightUnit(it.unit) ? 'граммы' : 'шт'}</div>
                        </td>

                        <td className="px-3 py-2 text-right">{moneyStr(it.lineTotalRub)} ₽</td>

                        <td className="px-3 py-2 text-right">
                          <button className="underline text-red-600" onClick={() => removeItem(it.id)}>Удалить</button>
                        </td>
                      </tr>
                    )) : (
                      <tr><td className="px-3 py-3" colSpan={6}>Пусто</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Добавление позиции */}
              <div className="mt-6 rounded-xl border p-3 bg-gray-50">
                <div className="text-sm text-gray-700 mb-2 font-medium">Добавить позицию</div>
                <div className="grid md:grid-cols-[1fr_auto_auto] gap-3 items-end">
                  <div>
                    <label className="text-sm text-gray-600">Поиск по каталогу</label>
                    <input
                      className="border rounded px-3 py-2 w-full"
                      placeholder="Введите название"
                      value={pQuery}
                      onChange={(e) => {
                        setPQuery(e.target.value);
                        setSelected(null);
                      }}
                    />
                    {!!filteredProducts.length && (
                      <div className="border rounded mt-2 max-h-56 overflow-auto bg-white">
                        {filteredProducts.map((p) => (
                          <div
                            key={p.id}
                            className={`px-3 py-2 cursor-pointer hover:bg-gray-50 ${selected?.id === p.id ? 'bg-gray-100' : ''}`}
                            onClick={() => {
                              setSelected(p);
                              setNewQty(isWeightUnit(p.unit) ? 200 : 1);
                            }}
                          >
                            <div className="font-medium">{p.name}</div>
                            <div className="text-xs text-gray-500">
                              {isWeightUnit(p.unit) ? 'весовой (цена за кг)' : 'штучный'} • {moneyStr(p.priceRub)} ₽
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="text-sm text-gray-600">Количество</label>
                    <input
                      type="number"
                      className="border rounded px-3 py-2 w-40"
                      value={newQty}
                      onChange={(e) => setNewQty(toInt(e.target.value))}
                      step={selected && isWeightUnit(selected.unit) ? 50 : 1}
                    />
                    <div className="text-xs text-gray-500 mt-1">{selected && isWeightUnit(selected.unit) ? 'граммы' : 'шт'}</div>
                  </div>

                  <div>
                    <label className="text-sm opacity-0">.</label>
                    <div>
                      <button
                        className="px-3 py-2 rounded-lg border hover:bg-gray-50 disabled:opacity-50"
                        disabled={!selected || newQty <= 0}
                        onClick={() => selected && addItem(selected.id)}
                      >
                        Добавить позицию
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-xs text-gray-500 mt-3">Примечание: скидка на позицию применяется к базовой цене (строка «базовая»).</div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
