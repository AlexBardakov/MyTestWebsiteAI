import { useEffect, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";

export default function SetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = useState<string>("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [msg, setMsg] = useState<string>("");

  useEffect(() => {
    const t = String(router.query.token || "");
    if (t) setToken(t);
  }, [router.query.token]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (p1 !== p2) { setMsg("Пароли не совпадают"); return; }
    const r = await fetch("/api/customer/set-password-with-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password: p1 }),
    });
    const j = await r.json();
    if (!r.ok) { setMsg(j?.error || "Не удалось установить пароль"); return; }
    setMsg("Пароль установлен! Теперь можно войти.");
    setTimeout(() => { router.push("/login"); }, 1200);
  }

  return (
    <>
      <Head><title>Установка пароля</title></Head>
      <div className="max-w-md mx-auto p-6">
        <h1 className="text-2xl font-bold mb-4">Установка пароля</h1>
        {!token ? (
          <div className="text-sm text-gray-600">Неверная или устаревшая ссылка.</div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3">
            <div>
              <label className="text-sm text-gray-600">Новый пароль</label>
              <input type="password" className="input input-bordered w-full" value={p1} onChange={e=>setP1(e.target.value)} required minLength={6} />
            </div>
            <div>
              <label className="text-sm text-gray-600">Повторите пароль</label>
              <input type="password" className="input input-bordered w-full" value={p2} onChange={e=>setP2(e.target.value)} required minLength={6} />
            </div>
            <button className="btn btn-primary w-full" type="submit">Сохранить</button>
            {msg && <div className="text-sm mt-2">{msg}</div>}
          </form>
        )}
      </div>
    </>
  );
}
