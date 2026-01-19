// pages/register.tsx
import Head from 'next/head';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string|null>(null);
  const [loading, setLoading] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const router = useRouter();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!agreePrivacy) {
      setErr('Для продолжения подтвердите согласие с Политикой конфиденциальности.');
      return;
    }
    setLoading(true);
    try {
      const r = await fetch('/api/customer/register', {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ name, email, phone, password }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error || 'Ошибка регистрации');
      router.push('/account');
    } catch (e:any) {
      setErr(e?.message || 'Ошибка регистрации');
    } finally { setLoading(false); }
  }

  return (
    <>
      <Head><title>Регистрация — Four Kings</title></Head>
      <div className="max-w-md mx-auto p-4">
        <h1 className="text-3xl font-bold mb-3">Регистрация</h1>
        <form onSubmit={onSubmit} className="card p-4 grid gap-3">
          <input className="border rounded px-3 py-2" placeholder="Имя" value={name} onChange={e=>setName(e.target.value)} />
          <input className="border rounded px-3 py-2" placeholder="Email (необязательно)" value={email} onChange={e=>setEmail(e.target.value)} />
          <input className="border rounded px-3 py-2" placeholder="Телефон (необязательно)" value={phone} onChange={e=>setPhone(e.target.value)} />
          <input className="border rounded px-3 py-2" type="password" placeholder="Пароль (мин. 6 символов)" value={password} onChange={e=>setPassword(e.target.value)} />

          {/* Новое: согласие с Политикой конфиденциальности */}
          <label className="mt-1 flex items-start gap-3 text-sm leading-5">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={agreePrivacy}
              onChange={(e)=>setAgreePrivacy(e.target.checked)}
              required
              aria-required="true"
            />
            <span className="text-gray-700">
              Регистрируясь на сайте, вы подтверждаете согласие с{' '}
              <Link href="/privacy" target="_blank" className="underline hover:text-amber-700">
                Политикой конфиденциальности
              </Link>.
            </span>
          </label>

          {err && <div className="text-sm text-red-600">{err}</div>}
          <button className="btn btn-primary disabled:opacity-50" disabled={loading || !agreePrivacy} type="submit">
            {loading?'Создаём…':'Зарегистрироваться'}
          </button>
        </form>
        <div className="text-sm mt-3">
          Уже есть аккаунт? <a className="underline" href="/login">Войти</a>
        </div>
      </div>
    </>
  );
}
