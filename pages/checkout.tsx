// pages/checkout.tsx
import Head from 'next/head';
import { useCart } from '../components/CartProvider';
import { useEffect, useMemo, useState } from 'react';
import { useCustomer } from '../lib/useCustomer';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import Link from 'next/link';

function normPhone(s:string){ return String(s||'').replace(/[^\d]+/g,''); }

// Яндекс карта через Конструктор (без ключей)
const ConstructorMap = dynamic(() => import('../components/YandexConstructorMap'), { ssr: false });

export default function CheckoutPage() {
  const { items, totalRub, clear } = useCart();
  const { customer } = useCustomer();
  const router = useRouter();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [comment, setComment] = useState('');

  // Доставка
  const [deliveryMethod, setDeliveryMethod] = useState<'pickup'|'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string|null>(null);

  // Новое: согласие с офертой и политикой
  const [agree, setAgree] = useState(false);

  useEffect(() => {
    if (customer) {
      setName(customer.name || '');
      setPhone(customer.phone || '');
      setEmail(customer.email || '');
    } else {
      // гость — email не трогаем (можно оставить пустым)
      setEmail('');
    }
  }, [customer?.id]);

  const canSubmit = useMemo(() => {
    if (!items.length) return false;
    if (!normPhone(phone)) return false;
    if (deliveryMethod === 'delivery' && !deliveryAddress.trim()) return false;
    if (!agree) return false;
    return true;
  }, [items.length, phone, deliveryMethod, deliveryAddress, agree]);

  async function placeOrder() {
    setErr(null);
    if (!canSubmit) return;

    setSubmitting(true);
    try {
      const r = await fetch('/api/checkout/place-order', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({
          name, phone, email: customer ? email : null, // гость — email не обязателен
          comment,
          deliveryMethod,
          deliveryAddress: deliveryMethod === 'delivery' ? deliveryAddress : '',
          items: items.map(i => ({ productId: i.productId, quantity: i.quantity })),
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error || 'Не удалось оформить заказ');

      clear();
      router.push('/thank-you?order=' + encodeURIComponent(d.orderId));
    } catch (e:any) {
      setErr(e?.message || 'Ошибка оформления');
    } finally {
      setSubmitting(false);
    }
  }

  const emailDisabled = !customer;

  return (
    <>
      <Head><title>Оформление заказа — Four Kings</title></Head>
      <div className="max-w-5xl mx-auto p-4 grid md:grid-cols-2 gap-6">
        <div className="card p-4">
          <div className="text-xl font-semibold mb-3">Контакты</div>
          <div className="grid gap-3">
            <input className="border rounded px-3 py-2" placeholder="Имя" value={name} onChange={e=>setName(e.target.value)} />
            <input className="border rounded px-3 py-2" placeholder="Телефон (обязательно)" value={phone} onChange={e=>setPhone(e.target.value)} />
            <input
              className={`border rounded px-3 py-2 ${emailDisabled ? 'bg-gray-100 cursor-not-allowed' : ''}`}
              placeholder={emailDisabled ? 'Email (доступно после входа)' : 'Email (необязательно)'}
              value={emailDisabled ? '' : email}
              onChange={e=>!emailDisabled && setEmail(e.target.value)}
              disabled={emailDisabled}
              readOnly={emailDisabled}
              title={emailDisabled ? 'Войдите в аккаунт, чтобы указать email' : ''}
            />
            <textarea className="border rounded px-3 py-2" placeholder="Комментарий к заказу" value={comment} onChange={e=>setComment(e.target.value)} />
          </div>

          <div className="mt-5">
            <div className="text-xl font-semibold mb-2">Получение</div>
            <div className="flex flex-col gap-2">
              <label className="inline-flex items-center gap-2">
                <input type="radio" name="deliveryMethod" value="pickup" checked={deliveryMethod==='pickup'} onChange={()=>setDeliveryMethod('pickup')} />
                Самовывоз
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="radio" name="deliveryMethod" value="delivery" checked={deliveryMethod==='delivery'} onChange={()=>setDeliveryMethod('delivery')} />
                Доставка курьером
              </label>
            </div>

            {deliveryMethod === 'delivery' && (
              <div className="mt-3">
                <label className="text-sm text-gray-600">Адрес доставки (обязательно)</label>
                <textarea
                  className="border rounded px-3 py-2 w-full"
                  placeholder="Город, улица, дом, подъезд/квартира, комментарий"
                  value={deliveryAddress}
                  onChange={e=>setDeliveryAddress(e.target.value)}
                  required
                />
                <div className="mt-3">
                  <ConstructorMap height={260} />
                </div>
              </div>
            )}
          </div>

          {/* Новое: чекбокс согласия */}
          <label className="mt-4 flex items-start gap-3 text-sm leading-5">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={agree}
              onChange={(e)=>setAgree(e.target.checked)}
              required
              aria-required="true"
            />
            <span className="text-gray-700">
              Оформляя заказ, вы подтверждаете согласие с{' '}
              <Link href="/oferta" target="_blank" className="underline hover:text-amber-700">Публичной офертой</Link>
              {' '}и{' '}
              <Link href="/privacy" target="_blank" className="underline hover:text-amber-700">Политикой конфиденциальности</Link>.
            </span>
          </label>

          {err && <div className="mt-3 text-red-600 text-sm">{err}</div>}
          <button className="mt-4 btn btn-primary disabled:opacity-50" onClick={placeOrder} disabled={!canSubmit || submitting}>
            {submitting ? 'Отправляем…' : 'Оформить заказ'}
          </button>

          {!customer && (
            <div className="mt-3 text-xs text-gray-500">
              Вы можете оформить заказ без регистрации (телефон обязателен). Email доступен после входа.
            </div>
          )}
        </div>

        <div className="card p-4">
          <div className="text-xl font-semibold mb-3">Корзина</div>
          {!items.length && <div className="text-gray-600">Корзина пуста.</div>}
          <div className="space-y-2">
            {items.map((i, idx) => (
              <div key={idx} className="flex justify-between text-sm">
                <div className="line-clamp-1">{i.name}</div>
                <div>
                  {i.unit === 'kg' ? `${(i.quantity/1000).toFixed(2)} кг` : `${i.quantity} шт`} × {i.priceRub} ₽
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 text-right font-semibold">Итого сейчас: {Math.round(totalRub)} ₽</div>
          <div className="text-xs text-gray-500 mt-1">
            Итоговая стоимость доставки будет добавлена администратором после подтверждения заказа.
          </div>
        </div>
      </div>
    </>
  );
}
