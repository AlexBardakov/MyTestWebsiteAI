export { getServerSideProps } from '../lib/withAdmin';

import Head from "next/head";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type UserRow = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  role: "CUSTOMER" | "MANAGER" | "ADMIN";
  discountPercent: number;
  createdAt: string;
  totalSpentRub: number;
  suggestedDiscount: number;
  lastActiveAt?: string;
};


async function safeJson(r: Response) {
  const txt = await r.text();
  try { return { ok: r.ok, data: JSON.parse(txt) }; }
  catch { return { ok: r.ok, data: { error: txt || (r.ok ? "OK" : "Internal Server Error") } }; }
}

export default function AdminUsersPage() {
  const [list, setList] = useState<UserRow[] | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState<"" | "CUSTOMER" | "MANAGER" | "ADMIN">("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>("");

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newRole, setNewRole] = useState<"CUSTOMER" | "MANAGER" | "ADMIN">("CUSTOMER");
  const [newDiscount, setNewDiscount] = useState<number>(0);

  async function load() {
    setBusy(true); setErr("");
    try {
      const url = new URL(location.origin + "/api/admin/users");
      if (q.trim()) url.searchParams.set("query", q.trim());
      if (role) url.searchParams.set("role", role);
      const r = await fetch(url.toString());
      const { ok, data } = await safeJson(r);
      if (!ok) throw new Error(data?.error || "Ошибка загрузки");
      setList(data);
    } catch (e: any) {
      setErr(e.message); setList([]);
    } finally { setBusy(false); }
  }
  useEffect(() => { load(); }, []);

  async function saveRow(u: UserRow, patch: Partial<UserRow>) {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/admin/users/" + u.id, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: patch.role ?? u.role,
          discountPercent: patch.discountPercent ?? u.discountPercent,
          name: patch.name ?? u.name,
          email: patch.email ?? u.email,
          phone: patch.phone ?? u.phone,
        }),
      });
      const { ok, data } = await safeJson(r);
      if (!ok) throw new Error(data?.error || "Ошибка сохранения");
      await load();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  async function createUser() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName || undefined,
          email: newEmail || undefined,
          phone: newPhone || undefined,
          role: newRole,
          discountPercent: newDiscount,
        }),
      });
      const { ok, data } = await safeJson(r);
      if (!ok) throw new Error(data?.error || "Не удалось создать пользователя");
      setNewName(""); setNewEmail(""); setNewPhone(""); setNewRole("CUSTOMER"); setNewDiscount(0);
      await load();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  async function delUser(u: UserRow) {
    if (!confirm(`Удалить пользователя "${u.name || u.email || u.phone || u.id}"?`)) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/admin/users/" + u.id, { method: "DELETE" });
      const { ok, data } = await safeJson(r);
      if (!ok) throw new Error(data?.error || "Не удалось удалить");
      await load();
    } catch (e:any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  async function resetLink(u: UserRow) {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/admin/users/reset-password-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id, expiresInMinutes: 60 * 24 }), // 24 часа
      });
      const { ok, data } = await safeJson(r);
      if (!ok) throw new Error(data?.error || "Не удалось создать ссылку");
      await navigator.clipboard?.writeText(data.url);
      alert("Ссылка для сброса пароля скопирована в буфер обмена:\n" + data.url);
    } catch (e:any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  const totalUsers = list?.length || 0;
  const sumSpent = useMemo(()=> (list||[]).reduce((a,u)=>a+(u.totalSpentRub||0),0), [list]);

  return (
    <>
      <Head><title>Пользователи и роли — Админ</title></Head>
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h1 className="text-2xl font-bold">Пользователи и роли</h1>
          <Link href="/admin-orders" className="underline">← к заказам</Link>
        </div>

        {err && <div className="rounded-xl bg-red-50 text-red-700 p-3 text-sm">{err}</div>}

        <div className="card p-4 grid md:grid-cols-[1fr_auto_auto] gap-3 items-end">
          <div>
            <label className="text-sm text-gray-600">Поиск (имя, e-mail, телефон)</label>
            <input className="border rounded px-3 py-2 w-full" value={q} onChange={e=>setQ(e.target.value)} placeholder="Иван, user@email, +7..." />
          </div>
          <div>
            <label className="text-sm text-gray-600">Роль</label>
            <select className="border rounded px-3 py-2 w-full" value={role} onChange={e=>setRole(e.target.value as any)}>
              <option value="">Все</option>
              <option value="CUSTOMER">CUSTOMER</option>
              <option value="MANAGER">MANAGER</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-outline" onClick={()=>{ setQ(""); setRole(""); }}>Сброс</button>
            <button className="btn btn-primary" onClick={load} disabled={busy}>{busy ? "Загрузка…" : "Показать"}</button>
          </div>
        </div>

        <div className="card p-4">
          <div className="text-lg font-semibold mb-3">Создать пользователя</div>
          <div className="grid md:grid-cols-5 gap-3">
            <input className="border rounded px-3 py-2" placeholder="Имя" value={newName} onChange={e=>setNewName(e.target.value)} />
            <input className="border rounded px-3 py-2" placeholder="E-mail" value={newEmail} onChange={e=>setNewEmail(e.target.value)} />
            <input className="border rounded px-3 py-2" placeholder="Телефон" value={newPhone} onChange={e=>setNewPhone(e.target.value)} />
            <select className="border rounded px-3 py-2" value={newRole} onChange={e=>setNewRole(e.target.value as any)}>
              <option value="CUSTOMER">CUSTOMER</option>
              <option value="MANAGER">MANAGER</option>
              <option value="ADMIN">ADMIN</option>
            </select>
            <div className="flex gap-2">
              <input type="number" min={0} max={100} className="border rounded px-3 py-2 w-24" placeholder="% скидки" value={newDiscount} onChange={e=>setNewDiscount(Math.max(0, Math.min(100, Number(e.target.value || 0))))} />
              <button className="btn btn-primary" onClick={createUser} disabled={busy}>Создать</button>
            </div>
          </div>
          <div className="text-xs text-gray-600 mt-2">Пароль не задаётся — пользователь задаст его сам по ссылке сброса пароля (создайте её в таблице ниже).</div>
        </div>

        <div className="text-sm text-gray-600">
          Найдено: <b>{totalUsers}</b> • Совокупно оплачено: <b>{sumSpent} ₽</b>
        </div>

        <div className="overflow-auto card p-0">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">Пользователь</th>
                <th className="text-left px-3 py-2">Контакты</th>
                <th className="text-left px-3 py-2">Активность</th>
                <th className="text-right px-3 py-2">Оплачено</th>
                <th className="text-left px-3 py-2">Роль</th>
                <th className="text-left px-3 py-2">% скидки</th>
                <th className="px-3 py-2">Действия</th>
              </tr>
            </thead>
            <tbody>
              {(list||[]).map(u => (
                <tr key={u.id} className="border-t">
                  <td className="px-3 py-2">
                    <div className="font-medium">{u.name || "Без имени"}</div>
                    <div className="text-xs text-gray-500">{new Date(u.createdAt).toLocaleString()}</div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-xs">{u.email || "—"}</div>
                    <div className="text-xs">{u.phone || "—"}</div>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {u.lastActiveAt ? new Date(u.lastActiveAt).toLocaleString() : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="font-semibold">{u.totalSpentRub} ₽</div>
                    {u.suggestedDiscount>0 && <div className="text-xs text-gray-500">Рекоменд.: {u.suggestedDiscount}%</div>}
                  </td>
                  <td className="px-3 py-2">
                    <select className="border rounded px-2 py-1" value={u.role} onChange={e=>saveRow(u, { role: e.target.value as any })}>
                      <option value="CUSTOMER">CUSTOMER</option>
                      <option value="MANAGER">MANAGER</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <input type="number" min={0} max={100} className="border rounded px-2 py-1 w-20" value={u.discountPercent}
                      onChange={e=>saveRow(u, { discountPercent: Math.max(0, Math.min(100, Number(e.target.value || 0))) })} />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-3">
                      <Link className="underline" href={`/admin-orders?customer=${u.id}`}>Заказы</Link>
                      <button className="underline" onClick={()=>resetLink(u)}>Сбросить пароль</button>
                      <button className="underline text-red-600" onClick={()=>delUser(u)}>Удалить</button>
                    </div>
                  </td>
                </tr>
              ))}
              {(list||[]).length === 0 && (
                <tr><td className="px-3 py-6 text-center text-gray-500" colSpan={7}>Пользователи не найдены</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="text-xs text-gray-500">
          «Последняя активность» — по дате последнего заказа пользователя. Сброс пароля создаёт одноразовую ссылку (24 часа), которую можно отправить пользователю (в т.ч. через бота).
        </div>
      </div>
    </>
  );
}
