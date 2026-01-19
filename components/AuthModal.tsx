import { useState, FormEvent } from "react";
import { signIn } from "next-auth/react";

type Tab = "login" | "register" | "reset";

type AuthModalProps = {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: Tab;
};

export default function AuthModal({ isOpen, onClose, defaultTab = "login" }: AuthModalProps) {
  const [tab, setTab] = useState<Tab>(defaultTab);

  // общие поля
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");

  // доп. поля для регистрации/сброса
  const [name, setName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");

  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  if (!isOpen) return null;

  async function onSubmitLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await signIn("credentials", {
        redirect: false,
        email,
        password,
      });
      if (res?.error) {
        setError("Неверный логин или пароль");
      } else {
        onClose();
      }
    } catch (err) {
      setError("Ошибка входа");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmitRegister(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      // эндпоинт назван типично; если у тебя другой — оставь этот интерфейс, просто поменяй URL
      const r = await fetch("/api/customer/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, password }),
      });
      const j = await r.json();
      if (!r.ok) {
        setError(j?.error || "Не удалось зарегистрироваться");
      } else {
        // сразу логиним
        const res = await signIn("credentials", { redirect: false, email, password });
        if (res?.error) {
          setError("Аккаунт создан, но вход не выполнен. Попробуйте войти.");
          setTab("login");
        } else {
          onClose();
        }
      }
    } catch {
      setError("Ошибка регистрации");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmitReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await fetch("/api/customer/reset-password-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const j = await r.json();
      if (!r.ok) {
        setError(j?.error || "Не удалось отправить письмо для сброса");
      } else {
        setError("Если такой e-mail существует, мы отправили ссылку для сброса пароля.");
      }
    } catch {
      setError("Ошибка отправки письма");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {tab === "login" && "Вход"}
            {tab === "register" && "Регистрация"}
            {tab === "reset" && "Сброс пароля"}
          </h2>
          <button className="btn btn-outline" onClick={onClose} type="button">
            ✕
          </button>
        </div>

        <div className="mb-4 flex gap-2">
          <button
            className={`btn ${tab === "login" ? "btn-primary" : "btn-outline"}`}
            onClick={() => setTab("login")}
            type="button"
          >
            Войти
          </button>
          <button
            className={`btn ${tab === "register" ? "btn-primary" : "btn-outline"}`}
            onClick={() => setTab("register")}
            type="button"
          >
            Регистрация
          </button>
          <button
            className={`btn ${tab === "reset" ? "btn-primary" : "btn-outline"}`}
            onClick={() => setTab("reset")}
            type="button"
          >
            Сброс
          </button>
        </div>

        {error && <div className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

        {tab === "login" && (
          <form onSubmit={onSubmitLogin} className="space-y-3">
            <div>
              <label className="text-sm text-gray-600">E-mail</label>
              <input
                className="input input-bordered w-full"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.currentTarget.value)}
                required
              />
            </div>
            <div>
              <label className="text-sm text-gray-600">Пароль</label>
              <input
                className="input input-bordered w-full"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                required
              />
            </div>
            <button className="btn btn-primary w-full" disabled={busy} type="submit">
              {busy ? "Входим…" : "Войти"}
            </button>
          </form>
        )}

        {tab === "register" && (
          <form onSubmit={onSubmitRegister} className="space-y-3">
            <div>
              <label className="text-sm text-gray-600">Имя</label>
              <input
                className="input input-bordered w-full"
                value={name}
                onChange={(e) => setName(e.currentTarget.value)}
                required
              />
            </div>
            <div>
              <label className="text-sm text-gray-600">E-mail</label>
              <input
                className="input input-bordered w-full"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.currentTarget.value)}
                required
              />
            </div>
            <div>
              <label className="text-sm text-gray-600">Телефон</label>
              <input
                className="input input-bordered w-full"
                value={phone}
                onChange={(e) => setPhone(e.currentTarget.value)}
              />
            </div>
            <div>
              <label className="text-sm text-gray-600">Пароль</label>
              <input
                className="input input-bordered w-full"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                required
              />
            </div>
            <button className="btn btn-primary w-full" disabled={busy} type="submit">
              {busy ? "Создаём…" : "Зарегистрироваться"}
            </button>
          </form>
        )}

        {tab === "reset" && (
          <form onSubmit={onSubmitReset} className="space-y-3">
            <div>
              <label className="text-sm text-gray-600">E-mail</label>
              <input
                className="input input-bordered w-full"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.currentTarget.value)}
                required
              />
            </div>
            <button className="btn btn-primary w-full" disabled={busy} type="submit">
              {busy ? "Отправляем…" : "Отправить ссылку для сброса"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
