// pages/about.tsx
import Head from 'next/head';
import dynamic from 'next/dynamic';
import Link from 'next/link';

// Используем тот же компонент, что и на checkout,
// он сам читает настройки из ENV (ключ/constructor id и т.п.)
const ConstructorMap = dynamic(() => import('../components/YandexConstructorMap'), { ssr: false });

export default function AboutPage() {
  // JSON-LD с актуальными контактами и расписанием
  const orgLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Four Kings',
    url: 'https://fourkings.ru',
    logo: 'https://fourkings.ru/og-default.svg',
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: '+7-995-965-50-51',
        contactType: 'customer service',
        areaServed: 'RU',
        availableLanguage: ['ru'],
      },
      {
        '@type': 'ContactPoint',
        telephone: '+7-960-970-70-18',
        contactType: 'production',
        areaServed: 'RU',
        availableLanguage: ['ru'],
      },
    ],
    address: [
      {
        '@type': 'PostalAddress',
        addressCountry: 'RU',
        addressLocality: 'Томск',
        streetAddress: 'пр. Комсомольский, 48',
      },
      {
        '@type': 'PostalAddress',
        addressCountry: 'RU',
        addressLocality: 'Томск',
        streetAddress: 'ул. Мокрушина, 9с15',
      },
    ],
    openingHoursSpecification: [
      // Магазин
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: [
          'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
        ],
        opens: '10:00',
        closes: '20:00',
      },
      // Производство (вт–пт 10–21, сб 12–20)
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        opens: '10:00',
        closes: '21:00',
      },
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Saturday'],
        opens: '12:00',
        closes: '20:00',
      },
    ],
  };

  return (
    <>
      <Head>
        <title>О магазине и контакты — Four Kings</title>
        <meta
          name="description"
          content="Контакты, адреса и график работы сырной лавки Four Kings: магазин на Комсомольском 48 и производство на Мокрушина 9с15. Самовывоз и доставка."
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd) }} />
      </Head>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <header>
          <h1 className="text-3xl font-bold">О магазине и контакты</h1>
          <div className="h-1 w-16 rounded-full bg-amber-400 mt-2" />
        </header>

        <section className="grid md:grid-cols-2 gap-6">
          {/* Контакты */}
          <div className="rounded-2xl border border-amber-100 bg-white/70 backdrop-blur p-4 space-y-2">
            <h2 className="text-xl font-semibold">Контакты</h2>
            <ul className="space-y-1 text-gray-700">
              <li>
                Комсомольский 48:{' '}
                <a className="underline" href="tel:+79959655051">+7 995 965-50-51</a>
              </li>
              <li>
                Производство:{' '}
                <a className="underline" href="tel:+79609707018">+7 960 970-70-18</a>
              </li>
              <li>
                Email:{' '}
                <a className="underline" href="mailto:tehnologia07@mail.ru">tehnologia07@mail.ru</a>
              </li>
              <li>Адрес производства: Томск, ул. Мокрушина 9с15</li>
              <li>Адрес торговой точки: Томск, пр. Комсомольский 48 (с Лебедева)</li>
            </ul>

            <div className="text-sm text-gray-600 pt-2">
              Вопрос по заказу? Проверьте статус на странице{' '}
              <Link className="underline" href="/order-track">«Статус заказа»</Link>.
            </div>
          </div>

          {/* График работы */}
          <div className="rounded-2xl border border-amber-100 bg-white/70 backdrop-blur p-4 space-y-3">
            <h2 className="text-xl font-semibold">График работы</h2>
            <div className="space-y-2 text-gray-800">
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
            <div className="text-xs text-gray-500">
              Актуальные часы всегда продублированы в подвале сайта.
            </div>
          </div>
        </section>

        {/* Карта: тот же компонент, что и на checkout — ключ/ID берутся из ENV */}
        <section className="rounded-2xl border border-amber-100 bg-white/70 backdrop-blur p-4">
          <h2 className="text-xl font-semibold mb-3">Мы на карте</h2>
          <div className="grid gap-4">
            <div className="h-64 md:h-80 rounded-xl overflow-hidden border">
              <ConstructorMap height={320} />
            </div>
            <div className="text-xs text-gray-500">
              Если карта не загрузилась — проверьте переменные окружения для Яндекс.Карт (как в checkout), либо
              откройте адрес в навигаторе.
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-amber-100 bg-white/70 backdrop-blur p-4">
          <h2 className="text-xl font-semibold mb-2">О нас</h2>
          <p className="text-gray-800">
            Мы производим сыры с 2015 года — от мягких до выдержанных — и счастливы дарить вам
            настоящий вкус сыра. Заказывайте онлайн с самовывозом или доставкой по Томску.
          </p>
        </section>
      </main>
    </>
  );
}
