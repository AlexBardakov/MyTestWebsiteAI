// lib/useCustomer.ts
import { useEffect, useState } from 'react';

export type Customer = {
  id: string; name: string; email?: string | null; phone?: string | null;
  addresses?: any[]; mustSetPassword?: boolean;
};

export function useCustomer() {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    try {
      const r = await fetch('/api/customer/me');
      const d = await r.json();
      setCustomer(d?.customer || null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);
  return { customer, loading, refresh };
}
