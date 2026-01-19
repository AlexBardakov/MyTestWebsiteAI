// pages/events/success.tsx
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function EventSuccess() {
  const router = useRouter();
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('...');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = typeof router.query.booking === 'string' ? router.query.booking : null;
    if (id) setBookingId(id);
  }, [router.query.booking]);

  useEffect(() => {
    let timer: any;
    async function poll() {
      if (!bookingId) return;
      try {
        // если у тебя другой эндпоинт для чтения брони — поправь путь
        const r = await fetch(`/api/events/bookings/${bookingId}`);
        const j = await r.json();
        if (r.ok) {
          setStatus(j?.booking?.status || 'unknown');
          if (j?.booking?.status === 'paid') {
            setLoading(false);
            return;
          }
        }
      } catch {}
      timer = setTimeout(poll, 2000);
    }
    poll();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [bookingId]);

  return (
    <div className="max-w-xl mx-auto p-6 text-center">
      <h1 className="text-2xl font-bold mb-2">Оплата успешно завершена</h1>
      <p className="text-gray-700">Спасибо! Мы получили вашу оплату, бронь активирована.</p>
      {bookingId && (
        <p className="text-sm text-gray-600 mt-2">
          Номер брони: <span className="font-mono">{bookingId}</span>
        </p>
      )}
      <div className="mt-4">
        <Link className="btn btn-primary" href="/events">
          Вернуться к событиям
        </Link>
      </div>
      <div className="mt-2 text-xs text-gray-500">
        Статус: {status}
        {loading ? ' (обновляем...)' : ''}
      </div>
    </div>
  );
}
