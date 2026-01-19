import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type CartItem = {
  productId: string;
  name: string;
  unit: 'kg' | 'pcs';
  priceRub: number;
  quantity: number; // граммы (kg) или штуки (pcs)
};

type CartCtx = {
  items: CartItem[];
  addItem: (item: CartItem) => void;               // мердж по productId
  setQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clear: () => void;
  totalRub: number;
};

const Ctx = createContext<CartCtx | null>(null);
const LS_KEY = 'fourkings_cart_v1';

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

  // load from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {}
  }, []);

  // persist
  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(items));
    } catch {}
  }, [items]);

  function addItem(item: CartItem) {
    setItems(prev => {
      const idx = prev.findIndex(i => i.productId === item.productId);
      if (idx >= 0) {
        const next = prev.slice();
        const exists = next[idx];
        next[idx] = { ...exists, quantity: exists.quantity + item.quantity };
        return next;
      }
      return [...prev, item];
    });
  }

  function setQuantity(productId: string, quantity: number) {
    setItems(prev => prev.map(i => i.productId === productId ? { ...i, quantity } : i));
  }

  function removeItem(productId: string) {
    setItems(prev => prev.filter(i => i.productId !== productId));
  }

  function clear() {
    setItems([]);
  }

  const totalRub = useMemo(() => {
    return items.reduce((sum, it) => sum + it.priceRub * (it.unit === 'kg' ? it.quantity / 1000 : it.quantity), 0);
  }, [items]);

  const value: CartCtx = { items, addItem, setQuantity, removeItem, clear, totalRub };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
