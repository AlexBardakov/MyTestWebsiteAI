// components/OrderSuccess.tsx
import Link from 'next/link';
import React, { useEffect, useRef } from 'react';

export default function OrderSuccess({
  orderId,
  onClose,
}: {
  orderId: string | number;
  onClose: () => void;
}) {
  const esc = useRef<(e: KeyboardEvent) => void>();
  useEffect(() => {
    esc.current = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc.current!);
    return () => esc.current && document.removeEventListener('keydown', esc.current!);
  }, [onClose]);

  const num = String(orderId);

  async function copy() {
    try {
      await navigator.clipboard.writeText(num);
      alert('Номер заказа скопирован');
    } catch {
      // no-op
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center" onMouseDown={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div
        className="relative z-10 w-[min(560px,92vw)] rounded-2xl bg-white border shadow-xl p-6"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="text-2xl font-semibold mb-2">Заказ оформлен!</div>
        <div className="text-gray-700">
          Ваш номер заказа: <span className="font-mono font-semibold">{num}</span>
        </div>
        <div className="text-gray-600 mt-1">
          Пожалуйста, сохраните этот номер. По нему вы сможете проверить статус заказа.
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          <button className="btn" onClick={copy}>Скопировать номер</button>
          <Link className="btn-outline" href={`/order-track?order=${encodeURIComponent(num)}`}>
            Проверить статус
          </Link>
          <button className="ml-auto btn" onClick={onClose}>Готово</button>
        </div>
      </div>
    </div>
  );
}
