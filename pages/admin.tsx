// pages/admin.tsx
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import AdminCategories from '../components/AdminCategories';
import AdminProducts, { Product } from '../components/AdminProducts';
import type { GetServerSideProps } from 'next';
import { getCustomerFromReq } from '../lib/customerAuth';

type User = {
  id: string;
  email: string | null;
  name?: string | null;
  role: 'ADMIN' | 'MANAGER' | 'CUSTOMER' | string;
};

type Category = {
  id: string;
  name: string;
  isActive: boolean;
  displayOrder: number;
};

// SSR-гард: пускаем ADMIN и MANAGER (и тех, кто в ADMIN_EMAILS)
export const getServerSideProps: GetServerSideProps = async (ctx) => {
  const me = await getCustomerFromReq(ctx.req as any);

  const inAdminEmails = (email?: string | null) => {
    if (!email) return false;
    const list = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return list.includes(email.toLowerCase());
  };

  if (!me || !(me.role === 'ADMIN' || me.role === 'MANAGER' || inAdminEmails(me.email || undefined))) {
    const next = encodeURIComponent(ctx.resolvedUrl || '/admin');
    return { redirect: { destination: `/login?next=${next}`, permanent: false } };
  }

  return {
    props: {
      user: {
        id: me.id,
        email: me.email ?? null,
        name: me.name ?? null,
        role: me.role,
      } as User,
    },
  };
};

export default function Admin({ user }: { user: User }) {
  const [tab, setTab] = useState<'categories' | 'products'>('products');
  const [categories, setCategories] = useState<Category[]>([]);
  const [catsLoading, setCatsLoading] = useState(true);

  async function loadCategories() {
    setCatsLoading(true);
    try {
      const r = await fetch('/api/categories');
      const data = await r.json();
      setCategories(Array.isArray(data) ? data : []);
    } finally {
      setCatsLoading(false);
    }
  }
  useEffect(() => {
    loadCategories().catch(() => {});
  }, []);

  // Category CRUD
  const addCategory = async (payload: Partial<Category>) => {
    const r = await fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error || 'Ошибка создания категории');
    await loadCategories();
  };
  const editCategory = async (id: string, patch: Partial<Category>) => {
    const r = await fetch('/api/categories?id=' + encodeURIComponent(id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error || 'Ошибка обновления');
    await loadCategories();
  };
  const deleteCategory = async (id: string) => {
    if (!confirm('Удалить категорию? Товары останутся без категории.')) return;
    const r = await fetch('/api/categories?id=' + encodeURIComponent(id), { method: 'DELETE' });
    if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error || 'Ошибка удаления');
    await loadCategories();
  };

  // Products hooks for AdminProducts
  const fetchProducts = async (): Promise<Product[]> => {
    const r = await fetch('/api/products');
    const data = await r.json();
    return Array.isArray(data) ? data : [];
  };
  const createProduct = async (body: Partial<Product>) => {
    if (!body.categoryId) throw new Error('Сначала создайте хотя бы одну категорию — товар должен быть к ней привязан.');
    const r = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      throw new Error(data?.error || 'Ошибка создания товара');
    }
  };
  const updateProduct = async (id: string, patch: Partial<Product>) => {
    const r = await fetch('/api/products?id=' + encodeURIComponent(id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error || 'Ошибка обновления товара');
  };
  const deleteProduct = async (id: string) => {
    if (!confirm('Удалить товар?')) return;
    const r = await fetch('/api/products?id=' + encodeURIComponent(id), { method: 'DELETE' });
    if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error || 'Ошибка удаления');
  };

  return (
    <div className="max-w-7xl mx-auto p-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 mb-4">
        <h1 className="text-2xl font-bold">Админка</h1>
        <div className="flex items-center gap-3 text-sm text-gray-700">
          <Link href="/admin-inventory" className="underline hover:text-gold">
            Остатки (Sigma) →
          </Link>
	  <Link href="/admin-product-groups" className="underline hover:text-gold">
    	    Рекомендационные группы →
  	  </Link>
	  <Link href="/admin-orders" className="underline hover:text-gold">
            Заказы →
          </Link>
          <span>{user.email ?? '—'} • {user.role}</span>
          <form method="post" action="/api/customer/logout?next=/">
            <button className="underline" type="submit">Выйти</button>
          </form>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button
          className={`px-4 py-2 rounded ${tab === 'categories' ? 'bg-gold text-black' : 'border'}`}
          onClick={() => setTab('categories')}
        >
          Категории
        </button>
        <button
          className={`px-4 py-2 rounded ${tab === 'products' ? 'bg-gold text-black' : 'border'}`}
          onClick={() => setTab('products')}
        >
          Товары
        </button>
      </div>

      {tab === 'categories' ? (
        catsLoading ? (
          <div>Загрузка категорий…</div>
        ) : (
          <AdminCategories
            categories={categories}
            onAdd={addCategory}
            onEdit={editCategory}
            onDelete={deleteCategory}
          />
        )
      ) : (
        <AdminProducts
          categories={categories}
          fetchProducts={fetchProducts}
          createProduct={createProduct}
          updateProduct={updateProduct}
          deleteProduct={deleteProduct}
        />
      )}
    </div>
  );
}
