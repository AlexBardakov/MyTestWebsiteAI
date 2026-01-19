// pages/login.tsx
import React, { useState } from 'react';
import { useRouter } from 'next/router';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState(''); // email ИЛИ телефон
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = await fetch('/api/customer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }), // <— ключевой момент
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j?.error || 'Ошибка входа');
      }
      const back = (router.query.next as string) || '/account';
      router.push(back);
    } catch (e: any) {
      setErr(e?.message || 'Ошибка входа');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="max-w-md mx-auto py-10 px-4">
      <h1 className="text-2xl font-semibold mb-6">Вход</h1>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-sm mb-1">Email или телефон</label>
          <input
            type="text" // было type="email", из-за чего телефон не проходил валидацию
            className="w-full border rounded-lg p-2"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="+71234567890 или you@email.com"
            inputMode="email" // подскажет клавиатуру на мобилках, но не ограничит формат
            autoComplete="username"
            required
          />
        </div>
        <div>
          <label className="block text-sm mb-1">Пароль</label>
          <input
            type="password"
            className="w-full border rounded-lg p-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            required
          />
        </div>

        {err && <p className="text-red-600 text-sm">{err}</p>}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-black text-white py-2 disabled:opacity-50"
        >
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
    </main>
  );
}
