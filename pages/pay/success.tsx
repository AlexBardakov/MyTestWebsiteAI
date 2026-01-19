import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";

type Order = { id: string; status: string; totalRub: number; createdAt: string; paymentLink?: string | null };

export default function PaySuccessPage() {
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const oid = String(router.query.orderId || router.query.invoiceId || "");

  async function load() {
    if (!oid) return;
    try {
      const r = await fetch(`/api/orders/by-id?id=${encodeURIComponent(oid)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error || "Ошибка загрузки");
      setOrder(j);
      setErr(null);
    } catch (e: any) {
      setErr(e.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (oid) load(); }, [oid]);

  // Пуллим, пока не станет paid/completed (вебхук может прийти не сразу)
  useEffect(() => {
    if (!order) return;
    if (order.status === "paid" || order.status === "completed") {
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }
    pollRef.current && clearInterval(pollRef.current);
    pollRef.current = setInterval(load, 6000);
    return () => { pollRef.current && clearInterval(pollRef.current); };
  }, [order?.status]);

  return (
    <>
      <Head><title>Оплата — успешно</title></Head>
      <div className="max-w-2xl mx-auto p-6 space-y-4">
        <h1 className="text-2xl font-bold">Спасибо! Если оплата прошла — мы уже собираем ваш заказ.</h1>

        {loading && <div>Проверяем статус…</div>}
        {err && <div className="text-red-600 text-sm">{err}</div>}

        {order && (
          <div className="card p-4 space-y-2">
            <div><b>Заказ:</b> #{order.id.slice(0,8)}</div>
            <div><b>Сумма:</b> {order.totalRub} ₽</div>
            <div><b>Статус:</b> {order.status === "paid" ? "Оплачен" :
                                  order.status === "completed" ? "Завершён" :
                                  order.status === "awaiting_payment" ? "Ожидает оплаты" : order.status}</div>

            {order.status !== "paid" && order.status !== "completed" && order.paymentLink && (
              <div className="mt-2">
                Похоже, оплата ещё не зафиксирована. Можно <a className="underline" href={order.paymentLink} target="_blank" rel="noreferrer">повторить переход к оплате</a>.
              </div>
            )}
          </div>
        )}

        <div className="flex gap-3">
          <Link href="/account" className="btn btn-primary">В личный кабинет</Link>
          <Link href="/" className="btn btn-outline">В каталог</Link>
        </div>
      </div>
    </>
  );
}
