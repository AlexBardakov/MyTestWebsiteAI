// pages/_app.tsx
import type { AppProps } from 'next/app';
import Head from 'next/head';
import { useEffect } from 'react';
import '../styles/globals.css';

import Header from '../components/Header';
import Footer from '../components/Footer';
import { CartProvider } from '../components/CartProvider';

type AppPropsWithAny = AppProps & { Component: any };

export default function MyApp({ Component, pageProps }: AppPropsWithAny) {
  const { ...rest } = (pageProps as any) || {};
  const noLayout = Component?.noLayout === true;

  // Глобальный индикатор "есть новые заказы" через data-атрибут у <body>
  useEffect(() => {
    let timer: any;

    async function refreshFlag() {
      try {
        const r = await fetch('/api/admin/orders/new-count', { method: 'GET' });
        if (!r.ok) throw new Error(String(r.status));
        const d = await r.json();
        if (typeof window !== 'undefined' && document?.body) {
          document.body.dataset.hasNewOrders = d?.count > 0 ? '1' : '0';
        }
      } catch {
        if (typeof window !== 'undefined' && document?.body) {
          document.body.dataset.hasNewOrders = '0';
        }
      }
      try { await fetch('/api/telegram/process-reminders', { method: 'GET' }); } catch {}
    }

    // начальная загрузка + интервал 30с
    refreshFlag();
    timer = setInterval(refreshFlag, 30000);

    // по возвращению вкладки — мгновенное обновление
    const onVis = () => { if (document.visibilityState === 'visible') refreshFlag(); };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Страницы без общего layout (например, sitemap.xml)
  if (noLayout) {
    return <Component {...rest} />;
  }

  // Обычные страницы — с Header/Footer и корзиной
  return (
    <CartProvider>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      {/* Глобальный стиль бейджей (красные точки). Без изменения существующих компонентов. */}
      <style jsx global>{`
        /* Бейдж возле ссылки "Админка" в шапке */
        header a[href="/admin"] {
          position: relative;
        }
        body[data-has-new-orders="1"] header a[href="/admin"]::after {
          content: '';
          position: absolute;
          top: -4px;
          right: -6px;
          width: 9px;
          height: 9px;
          border-radius: 9999px;
          background: #ef4444; /* красный */
          box-shadow: 0 0 0 2px white; /* тонкий кант, если фон светлый */
        }

        /* Бейдж возле ссылки "Заказы" внутри админки */
        a[href="/admin-orders"] {
          position: relative;
        }
        body[data-has-new-orders="1"] a[href="/admin-orders"]::after {
          content: '';
          position: absolute;
          top: -4px;
          right: -10px;
          width: 9px;
          height: 9px;
          border-radius: 9999px;
          background: #ef4444;
          box-shadow: 0 0 0 2px white;
        }
      `}</style>

      <Header />
      <Component {...rest} />
      <Footer />
    </CartProvider>
  );
}
