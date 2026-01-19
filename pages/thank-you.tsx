import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

export default function ThankYou() {
  const router = useRouter();
  const [orderId, setOrderId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Достаём номер из query (?order=12345) или из sessionStorage на всякий случай
  useEffect(() => {
    const q = router.query.order;
    if (typeof q === 'string' && q.trim()) {
      setOrderId(q);
      try { sessionStorage.setItem('lastOrderId', q); } catch {}
    } else {
      try {
        const last = sessionStorage.getItem('lastOrderId');
        if (last) setOrderId(last);
      } catch {}
    }
  }, [router.query.order]);

  async function copy() {
    if (!orderId) return;
    try {
      await navigator.clipboard.writeText(orderId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  const trackHref = orderId ? `/order-track?order=${encodeURIComponent(orderId)}` : '/order-track';

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="card p-6 max-w-md w-full text-center space-y-4">
        <div className="mx-auto w-16 h-16 rounded-full bg-green-50 border border-green-200 flex items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-9 h-9 text-green-600" aria-hidden="true">
            <path d="M20 6L9 17l-5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>

        <div className="text-2xl font-bold">Спасибо за заказ!</div>
        <div className="text-gray-700">Мы уже начали обработку вашего заказа.</div>
	<div className="mt-4 p-3 rounded-lg bg-blue-50 text-sm">
  		Удобнее всего отслеживать статус заказа — через наш Telegram-бот. 
  		Подключите бота в вашем <a className="underline" href="/account">личном кабинете</a>.
	</div>
        {orderId ? (
          <>
            <div className="bg-gray-50 rounded-xl border px-4 py-3 text-left">
              <div className="text-xs uppercase tracking-wide text-gray-500">Номер заказа</div>
              <div className="mt-1 font-mono text-lg font-semibold">{orderId}</div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button className="btn" onClick={copy}>
                {copied ? 'Скопировано' : 'Скопировать номер'}
              </button>
              <Link className="btn" href={trackHref}>
                Проверить статус
              </Link>
            </div>

            <p className="text-xs text-gray-500">
              Если вы не зарегистрированы, сохраните номер — по нему можно в любой момент проверить статус заказа
              на странице «Статус заказа».
            </p>
          </>
        ) : (
          <p className="text-sm text-gray-600">
            Номер заказа временно недоступен. Пожалуйста, проверьте, верно ли указан номер.
          </p>
        )}

        <div className="pt-2">
          <Link className="btn btn-primary inline-block" href="/catalog">
            ← Вернуться в каталог
          </Link>
        </div>
      </div>
    </div>
  );
}
