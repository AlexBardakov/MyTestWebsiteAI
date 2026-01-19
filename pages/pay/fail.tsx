import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";

type Order = { id: string; status: string; totalRub: number; createdAt: string; paymentLink?: string | null };

export default function PayFailPage() {
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const oid = String(router.query.orderId || router.query.invoiceId || "");

  useEffect(() => {
    (async () => {
      if (!oid) return;
      try {
        const r = await fetch(`/api/orders/by-id?id=${encodeURIComponent(oid)}`);
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error || "Ошибка загрузки");
        setOrder(j);
        setErr(null);
      } catch (e: any) {
        setErr(e.message || "Ошибка");
      }
    })();
  }, [oid]);

  return (
    <>
      <Head><title>Оплата — не удалось</title></Head>
      <div className="max-w-2xl mx-auto p-6 space-y-4">
        <h1 className="text-2xl font-bold">Оплата не была подтверждена</h1>
        <div className="text-gray-700">
          Ничего страшного — вы можете попробовать ещё раз. Если списание всё-таки прошло, статус в профиле обновится автоматически после подтверждения платёжной системой.
        </div>

        {err && <div className="text-red-600 text-sm">{err}</div>}

        {order && (
          <div className="card p-4 space-y-2">
            <div><b>Заказ:</b> #{order.id.slice(0,8)}</div>
            <div><b>Сумма:</b> {order.totalRub} ₽</div>
            <div><b>Текущий статус:</b> {order.status}</div>
            {order.paymentLink && (
              <a className="btn btn-primary mt-2" href={order.paymentLink} target="_blank" rel="noreferrer">Перейти к оплате</a>
            )}
          </div>
        )}

        <div className="flex gap-3">
          <Link href="/account" className="btn btn-outline">Мои заказы</Link>
          <Link href="/" className="btn btn-outline">В каталог</Link>
        </div>
      </div>
    </>
  );
}
