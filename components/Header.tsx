// components/Header.tsx
import Link from 'next/link';
import { useRouter } from 'next/router';
import React, { useEffect, useState } from 'react';
import { useCart } from './CartProvider';
import { useCustomer } from '../lib/useCustomer';
import { createPortal } from 'react-dom';

export default function Header() {
  const router = useRouter();
  const { items, totalRub } = useCart();
  const { customer, loading } = useCustomer();

  const [adminRole, setAdminRole] = useState<string | null>(null);
  const [newOrders, setNewOrders] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  // отметить, что компонент смонтирован (для портала)
  useEffect(() => {
    setMounted(true);
  }, []);

  // роль админа
  useEffect(() => {
    let ignore = false;

    (async () => {
      try {
        const r = await fetch('/api/admin/me', { cache: 'no-store' });
        if (!r.ok) {
          if (!ignore) setAdminRole(null);
          return;
        }
        const j = await r.json();
        if (!ignore) setAdminRole(j?.role || null);
      } catch {
        if (!ignore) setAdminRole(null);
      }
    })();

    return () => {
      ignore = true;
    };
  }, []);

  // индикатор новых заказов (для админки)
  useEffect(() => {
    if (adminRole !== 'ADMIN') {
      setNewOrders(0);
      return;
    }

    let stop = false;

    async function pull() {
      if (stop) return;
      try {
        const r = await fetch('/api/admin/orders/new-count', { cache: 'no-store' });
        if (!r.ok) {
          if (!stop) setNewOrders(0);
          return;
        }
        const j = await r.json().catch(() => ({} as any));
        const n = Number((j as any).count ?? (j as any).orders ?? (j as any).new ?? 0);
        if (!stop) setNewOrders(Number.isFinite(n) ? n : 0);
      } catch {
        if (!stop) setNewOrders(0);
      }
    }

    pull();
    const t = setInterval(pull, 30_000);

    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [adminRole]);

  // закрывать мобильное меню при навигации/логине-логауте
  useEffect(() => {
    setMenuOpen(false);
  }, [router.asPath, customer?.id]);

  // блокировка прокрутки страницы, когда открыто меню
  useEffect(() => {
    if (!mounted) return;
    const body = document.body;
    if (menuOpen) {
      body.style.overflow = 'hidden';
    } else {
      body.style.overflow = '';
    }
    return () => {
      body.style.overflow = '';
    };
  }, [menuOpen, mounted]);

  const isActive = (href: string) => {
    if (href === '/') return router.pathname === '/';
    return router.pathname === href || router.pathname.startsWith(href + '/');
  };

  const canSeeAdmin = adminRole === 'ADMIN';

  const cartCount = items.length;
  const CartBadge = () =>
    cartCount ? (
      <span className="absolute -top-1.5 -right-2 inline-flex min-w-[18px] justify-center rounded-full bg-black px-1.5 py-[1px] text-[11px] leading-none text-white">
        {cartCount}
      </span>
    ) : null;

  const AdminDot = () =>
    newOrders > 0 ? (
      <span
        className="ml-1 inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-red-500 px-[4px] text-[10px] leading-none text-white"
        title={`${newOrders} новых`}
        aria-label={`${newOrders} новых заказов`}
      >
        {newOrders > 9 ? '9+' : newOrders}
      </span>
    ) : null;

  return (
    <>
      <header className="border-b bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/70 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 md:py-3 flex items-center justify-between gap-3">
          {/* Лого + события (слева) */}
          <div className="flex items-center gap-3">
            <Link href="/" className="text-lg sm:text-xl font-bold tracking-wide">
              FOUR KINGS
            </Link>

            {/* Кнопка событий — спокойная и рядом с логотипом */}
            <Link
              href="/events"
              aria-label="Перейти к событиям"
              className="hidden sm:inline-flex items-center rounded-full border border-amber-200 bg-amber-50/80 px-3 py-1 text-xs md:text-sm font-medium text-amber-800 hover:bg-amber-100 transition"
            >
              События
            </Link>
          </div>

          {/* NAV — Desktop (справа) */}
          <nav className="hidden md:flex items-center gap-5">
            <Link
              href="/catalog"
              className={`inline-flex items-center gap-1.5 ${isActive('/catalog') ? 'text-gold font-semibold' : 'hover:text-gold'}`}
            >
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-amber-200 bg-amber-50/80">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
                  <rect x="4" y="4" width="6" height="6" rx="1" fill="currentColor" />
                  <rect x="14" y="4" width="6" height="6" rx="1" fill="currentColor" />
                  <rect x="4" y="14" width="6" height="6" rx="1" fill="currentColor" />
                  <rect x="14" y="14" width="6" height="6" rx="1" fill="currentColor" />
                </svg>
              </span>
              <span>Каталог</span>
            </Link>

            <Link
              href="/recipes"
              className={`inline-flex items-center gap-1.5 ${isActive('/recipes') ? 'text-gold font-semibold' : 'hover:text-gold'}`}
            >
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-amber-200 bg-amber-50/80">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
                  <path
                    d="M6 4h5a2 2 0 0 1 2 2v12a3 3 0 0 0-3-3H6a2 2 0 0 0-2 2V6a2 2 0 0 1 2-2z"
                    fill="currentColor"
                  />
                  <path
                    d="M18 4h-5a2 2 0 0 0-2 2v12a3 3 0 0 1 3-3h4a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"
                    fill="currentColor"
                  />
                </svg>
              </span>
              <span>Рецепты</span>
            </Link>

            <Link
              href="/cheese-plate"
              className={`inline-flex items-center gap-1.5 ${isActive('/cheese-plate') ? 'text-gold font-semibold' : 'hover:text-gold'}`}
            >
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-amber-200 bg-amber-50/80">
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
                  <path
                    d="M12 8c4.6 0 8.5 1.9 8.5 4.5S16.6 17 12 17 3.5 15.1 3.5 12.5 7.4 8 12 8z"
                    fill="currentColor"
                  />
                  <path
                    d="M6 16.5c1.8 1 3.8 1.5 6 1.5s4.2-.5 6-1.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span>Сырная тарелка</span>
            </Link>

            <Link
              href="/account"
              className={`${isActive('/account') ? 'text-gold font-semibold' : 'hover:text-gold'}`}
            >
              Мои заказы
            </Link>

            {canSeeAdmin && (
              <Link
                href="/admin"
                className={`${isActive('/admin') ? 'text-gold font-semibold' : 'hover:text-gold'} relative inline-flex items-center`}
              >
                Админка
                <AdminDot />
              </Link>
            )}

            <Link
              href="/cart"
              className={`${isActive('/cart') ? 'text-gold font-semibold' : 'hover:text-gold'} relative inline-flex items-center`}
            >
              Корзина
              <CartBadge />
            </Link>

            <div className="hidden lg:block text-sm text-gray-700 ml-2">
              {items.length ? `~ ${Math.round(totalRub)} ₽` : ''}
            </div>

            {!loading && (
              customer ? (
                <div className="flex items-center gap-3 ml-3">
                  <span className="text-sm text-gray-700">
                    Привет, {customer.name?.split(' ')[0] || 'гость'}!
                  </span>
                  <form method="post" action={`/api/customer/logout?next=${encodeURIComponent(router.asPath)}`}>
                    <button className="underline text-sm" type="submit">
                      Выйти
                    </button>
                  </form>
                </div>
              ) : (
                <div className="flex items-center gap-3 ml-3">
                  <Link href="/login" className="underline text-sm">
                    Вход
                  </Link>
                  <Link href="/register" className="underline text-sm">
                    Регистрация
                  </Link>
                </div>
              )
            )}
          </nav>

          {/* Actions — Mobile (корзина + бургер) */}
          <div className="flex md:hidden items-center gap-1.5">
            {/* События как компактная кнопка рядом с логотипом на очень узких экранах */}
            <Link
              href="/events"
              aria-label="Перейти к событиям"
              className="inline-flex sm:hidden items-center rounded-full border border-amber-200 bg-amber-50/80 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 transition mr-1"
            >
              События
            </Link>

            <Link
              href="/cart"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border hover:bg-gray-50 active:scale-[0.98]"
              aria-label="Корзина"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 text-gray-800" aria-hidden="true">
                <path
                  d="M6 6h15l-1.5 9h-12L6 6zm0 0L5 3H2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="9" cy="20" r="1" fill="currentColor" />
                <circle cx="18" cy="20" r="1" fill="currentColor" />
              </svg>
              <CartBadge />
            </Link>

            <button
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border hover:bg-gray-50 active:scale-[0.98]"
              onClick={() => setMenuOpen(true)}
              aria-label="Открыть меню"
              aria-expanded={menuOpen}
            >
              <svg viewBox="0 0 24 24" className="w-6 h-6 text-gray-800" aria-hidden="true">
                <path
                  d="M4 7h16M4 12h16M4 17h16"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE PANEL через портал OUTSIDE header, чтобы ничего не обрезалось */}
      {mounted && menuOpen && createPortal(
        <div className="md:hidden fixed inset-0 z-[100]" role="dialog" aria-modal="true" onMouseDown={() => setMenuOpen(false)}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-[1px]" />
          <div
            className="absolute right-0 top-0 h-full w-[min(92vw,380px)] bg-white shadow-xl border-l flex flex-col"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-3 border-b">
              <Link
                href="/"
                className="text-lg font-bold tracking-wide"
                onClick={() => setMenuOpen(false)}
              >
                FOUR KINGS
              </Link>
              <button
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border hover:bg-gray-50"
                onClick={() => setMenuOpen(false)}
                aria-label="Закрыть меню"
              >
                <svg viewBox="0 0 24 24" className="w-6 h-6 text-gray-800" aria-hidden="true">
                  <path
                    d="M6 6l12 12M18 6L6 18"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="p-3 flex-1 overflow-y-auto">
              {/* Кнопка событий на мобиле — более спокойная */}
              <div className="mb-3">
                <Link
                  href="/events"
                  onClick={() => setMenuOpen(false)}
                  className="block text-center rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100 transition"
                >
                  События
                </Link>
              </div>

              <ul className="space-y-1">
                <li>
                  <Link
                    href="/catalog"
                    onClick={() => setMenuOpen(false)}
                    className={`block rounded-lg px-3 py-2 ${isActive('/catalog') ? 'bg-amber-50 text-amber-900 font-medium' : 'hover:bg-gray-50'}`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-700">
                        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                          <rect x="4" y="4" width="6" height="6" rx="1" fill="currentColor" />
                          <rect x="14" y="4" width="6" height="6" rx="1" fill="currentColor" />
                          <rect x="4" y="14" width="6" height="6" rx="1" fill="currentColor" />
                          <rect x="14" y="14" width="6" height="6" rx="1" fill="currentColor" />
                        </svg>
                      </span>
                      <span>Каталог</span>
                    </span>
                  </Link>
                </li>

                <li>
                  <Link
                    href="/recipes"
                    onClick={() => setMenuOpen(false)}
                    className={`block rounded-lg px-3 py-2 ${isActive('/recipes') ? 'bg-amber-50 text-amber-900 font-medium' : 'hover:bg-gray-50'}`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-700">
                        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                          <path
                            d="M6 4h5a2 2 0 0 1 2 2v12a3 3 0 0 0-3-3H6a2 2 0 0 0-2 2V6a2 2 0 0 1 2-2z"
                            fill="currentColor"
                          />
                          <path
                            d="M18 4h-5a2 2 0 0 0-2 2v12a3 3 0 0 1 3-3h4a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"
                            fill="currentColor"
                          />
                        </svg>
                      </span>
                      <span>Рецепты</span>
                    </span>
                  </Link>
                </li>

                <li>
                  <Link
                    href="/cheese-plate"
                    onClick={() => setMenuOpen(false)}
                    className={`block rounded-lg px-3 py-2 ${isActive('/cheese-plate') ? 'bg-amber-50 text-amber-900 font-medium' : 'hover:bg-gray-50'}`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-700">
                        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                          <path
                            d="M12 8c4.6 0 8.5 1.9 8.5 4.5S16.6 17 12 17 3.5 15.1 3.5 12.5 7.4 8 12 8z"
                            fill="currentColor"
                          />
                          <path
                            d="M6 16.5c1.8 1 3.8 1.5 6 1.5s4.2-.5 6-1.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      </span>
                      <span>Сырная тарелка</span>
                    </span>
                  </Link>
                </li>

                <li>
                  <Link
                    href="/account"
                    onClick={() => setMenuOpen(false)}
                    className={`block rounded-lg px-3 py-2 ${isActive('/account') ? 'bg-amber-50 text-amber-900 font-medium' : 'hover:bg-gray-50'}`}
                  >
                    Мои заказы
                  </Link>
                </li>

                {canSeeAdmin && (
                  <li>
                    <Link
                      href="/admin"
                      onClick={() => setMenuOpen(false)}
                      className={`block rounded-lg px-3 py-2 ${isActive('/admin') ? 'bg-amber-50 text-amber-900 font-medium' : 'hover:bg-gray-50'} relative`}
                    >
                      Админка
                      <span className="absolute right-3 top-1/2 -translate-y-1/2">
                        <AdminDot />
                      </span>
                    </Link>
                  </li>
                )}

                <li className="pt-2">
                  <Link
                    href="/cart"
                    onClick={() => setMenuOpen(false)}
                    className={`block rounded-lg px-3 py-2 ${isActive('/cart') ? 'bg-amber-50 text-amber-900 font-medium' : 'hover:bg-gray-50'} relative`}
                  >
                    Корзина
                    {cartCount ? (
                      <span className="ml-2 inline-flex min-w-[20px] justify-center rounded-full bg-black px-2 py-[2px] text-[11px] leading-none text-white">
                        {cartCount}
                      </span>
                    ) : null}
                  </Link>
                </li>
              </ul>

              <div className="mt-4 border-t pt-3">
                {!loading && (
                  customer ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm text-gray-700">
                        Привет, {customer.name?.split(' ')[0] || 'гость'}!
                      </div>
                      <form method="post" action={`/api/customer/logout?next=${encodeURIComponent(router.asPath)}`}>
                        <button className="underline text-sm" type="submit">
                          Выйти
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <Link href="/login" className="underline text-sm" onClick={() => setMenuOpen(false)}>
                        Вход
                      </Link>
                      <Link href="/register" className="underline text-sm" onClick={() => setMenuOpen(false)}>
                        Регистрация
                      </Link>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
