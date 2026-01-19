// pages/404.tsx
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="card p-6 max-w-md text-center space-y-3">
        <div className="text-2xl font-bold">Страница не найдена</div>
        <div className="text-gray-700">Воспользуйтесь каталогом или главный страницей.</div>
        <div className="flex gap-2 justify-center">
          <Link className="btn btn-primary" href="/catalog">Каталог</Link>
          <Link className="border rounded px-4 py-2" href="/">На главную</Link>
        </div>
      </div>
    </div>
  );
}
