// components/Footer.tsx
import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="mt-12 border-t">
      <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 md:grid-cols-5 gap-6 text-sm">
        <div className="space-y-2">
          <div className="text-lg font-bold tracking-wide">FOUR KINGS</div>
          <div className="text-gray-600">
            Мы производим сыры с 2015 года, любим своё дело и счастливы дарить вам настоящий вкус сыра.
          </div>
        </div>

        <div className="space-y-2">
          <div className="font-semibold">Навигация</div>
          <ul className="space-y-1">
            <li><Link className="hover:text-gold" href="/catalog">Каталог</Link></li>
            <li><Link className="hover:text-gold" href="/order-track">Статус заказа</Link></li>
            <li><Link className="hover:text-gold" href="/about">О магазине и контакты</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <div className="font-semibold">Контакты</div>
          <ul className="space-y-1 text-gray-700">
            <li>Комсомольский 48: <a className="underline" href="tel:+79959655051">+7 995 965-50-51</a></li>
            <li>Производство: <a className="underline" href="tel:+79609707018">+7 960 970-70-18</a></li>
            <li>Email: <a className="underline" href="mailto:tehnologia07@mail.ru">tehnologia07@mail.ru</a></li>
            <li>Адрес производства: Томск, ул. Мокрушина 9с15</li>
            <li>Адрес торговой точки: Томск, пр. Комсомольский 48 (с Лебедева)</li>
          </ul>
        </div>

        {/* НОВЫЙ столбик: График работы */}
        <div className="space-y-2">
          <div className="font-semibold">График работы</div>
          <div className="space-y-2 text-gray-700">
            <div>
              <div className="font-medium">Магазин (Комсомольский, 48)</div>
              <div>ежедневно 10:00–20:00</div>
            </div>
            <div>
              <div className="font-medium">Производство</div>
              <div>вт–пт 10:00–21:00</div>
              <div>сб 12:00–20:00</div>
              <div>вс–пн — выходной</div>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="font-semibold">Документы</div>
          <ul className="space-y-1">
            <li><Link className="hover:text-gold" href="/oferta" target="_blank">Публичная оферта</Link></li>
            <li><Link className="hover:text-gold" href="/privacy" target="_blank">Политика конфиденциальности</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t">
        <div className="max-w-7xl mx-auto px-4 py-4 text-xs text-gray-500 flex items-center justify-between">
          <div>© {new Date().getFullYear()} Four Kings</div>
          <div>ИНН 700300550808 • ОГРН 318703100093366</div>
        </div>
      </div>
    </footer>
  );
}
