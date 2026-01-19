import Link from 'next/link';
import { useCart } from '../components/CartProvider';

export default function CartPage() {
  const { items, setQuantity, removeItem, clear, totalRub } = useCart();

  return (
    <div className="max-w-5xl mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4">Корзина</h1>

      {!items.length ? (
        <div className="text-gray-600">
          Корзина пуста. <Link className="underline hover:text-gold" href="/catalog">Перейти в каталог →</Link>
        </div>
      ) : (
        <div className="grid gap-3">
          {items.map(it => (
            <div key={it.productId} className="border rounded p-3 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold">{it.name}</div>
                <div className="text-sm text-gray-600">{it.priceRub} ₽ / {it.unit === 'kg' ? 'кг' : 'шт'}</div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  className="border rounded px-2 py-1 w-24"
                  min={0}
                  step={it.unit === 'kg' ? 50 : 1}
                  value={it.quantity}
                  onChange={(e) => setQuantity(it.productId, Math.max(0, Math.round(Number(e.target.value || 0))))}
                />
                <button className="border rounded px-3 py-2" onClick={() => removeItem(it.productId)}>Удалить</button>
              </div>
            </div>
          ))}

          <div className="flex items-center justify-between mt-2">
            <div className="text-lg font-bold">Итого: {Math.round(totalRub)} ₽</div>
            <div className="flex flex-col items-end gap-1">
              <div className="flex gap-2">
                <button className="border rounded px-3 py-2" onClick={clear}>Очистить</button>
                <Link className="btn btn-primary" href="/checkout">Оформить заказ →</Link>
              </div>
              {/* Ненавязчивое уведомление со ссылками */}
              <div className="text-xs text-gray-500">
                На следующем шаге вы подтвердите согласие с{' '}
                <Link href="/oferta" target="_blank" className="underline hover:text-amber-700">Публичной офертой</Link>
                {' '}и{' '}
                <Link href="/privacy" target="_blank" className="underline hover:text-amber-700">Политикой конфиденциальности</Link>.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
