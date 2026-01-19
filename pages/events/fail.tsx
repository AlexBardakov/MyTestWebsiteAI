// pages/events/fail.tsx
import { useRouter } from 'next/router';
import Link from 'next/link';

export default function EventFail() {
  const router = useRouter();
  const id = typeof router.query.booking === 'string' ? router.query.booking : null;

  return (
    <div className="max-w-xl mx-auto p-6 text-center">
      <h1 className="text-2xl font-bold mb-2">Оплата не завершена</h1>
      <p className="text-gray-700">К сожалению, платёж не был подтверждён. Вы можете попробовать ещё раз.</p>
      {id && (
        <p className="text-sm text-gray-600 mt-2">
          Номер брони: <span className="font-mono">{id}</span>
        </p>
      )}
      <div className="mt-4">
        <Link className="btn btn-primary" href="/events">
          К событиям
        </Link>
      </div>
    </div>
  );
}
