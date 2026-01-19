import React, { useEffect, useMemo, useState } from "react";

type Props = {
  customerId?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  itemsSubtotalRub: number; // сумма позиций без доставки
};

type LookupResp = {
  user: { id:string; name:string|null; email:string|null; phone:string|null; discountPercent:number };
  totalSpentRub: number;
  recommendedDiscountPercent: number;
  effectiveDiscountPercent: number;
};

export default function AdminDiscountBanner({ customerId, customerEmail, customerPhone, itemsSubtotalRub }: Props) {
  const [data, setData] = useState<LookupResp | null>(null);
  const [err, setErr] = useState<string>("");
  const [applied, setApplied] = useState<boolean>(false);

  const canCalc = Number(itemsSubtotalRub) > 0;

  useEffect(() => {
    let ignore = false;
    async function load() {
      setErr("");
      setData(null);
      try {
        const params = new URLSearchParams();
        if (customerId) params.set("id", String(customerId));
        else if (customerEmail) params.set("email", String(customerEmail));
        else if (customerPhone) params.set("phone", String(customerPhone));
        else return;

        const r = await fetch(`/api/admin/users/lookup?` + params.toString());
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error || "Ошибка загрузки");
        if (!ignore) setData(j);
      } catch (e:any) { if (!ignore) setErr(e.message || "Ошибка"); }
    }
    load();
    return () => { ignore = true; };
  }, [customerId, customerEmail, customerPhone]);

  const discountPercent = data?.effectiveDiscountPercent || 0;
  const discountRub = useMemo(() => {
    if (!canCalc || !discountPercent) return 0;
    return Math.round(itemsSubtotalRub * (discountPercent/100));
  }, [itemsSubtotalRub, discountPercent, canCalc]);

  if (err || !canCalc || !discountPercent) return null;

  const copyAmount = async () => {
    try { await navigator.clipboard?.writeText(String(discountRub)); alert("Сумма скидки скопирована: " + discountRub + " ₽"); }
    catch { /* ignore */ }
  };

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 mb-4">
      <div className="text-sm">
        <b>Подсказка:</b> у покупателя персональная скидка <b>{discountPercent}%</b>
        {data?.recommendedDiscountPercent && data.user?.discountPercent===0 && (
          <span className="text-gray-600"> (рекомендация по обороту)</span>
        )}
        {typeof data?.totalSpentRub === "number" && (
          <span className="text-gray-600"> • оплатил(а) всего: {data.totalSpentRub} ₽</span>
        )}
      </div>
      <div className="mt-1 text-sm">
        От суммы позиций <b>{itemsSubtotalRub} ₽</b> это <b>{discountRub} ₽</b>.
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={copyAmount}>Скопировать сумму скидки</button>
        <button
          className={`btn ${applied ? 'btn-outline' : ''}`}
          onClick={() => setApplied(v=>!v)}
          title="Маркер только для визуальной фиксации — финальную цену всё равно подтверждает администратор"
        >
          {applied ? "Считать скидку применённой" : "Отметить как применённую"}
        </button>
        <div className="text-xs text-gray-600">
          Далее примените скидку вручную — скорректируйте цену позиций или добавьте отрицательную корректировку/доставку.
        </div>
      </div>
    </div>
  );
}
