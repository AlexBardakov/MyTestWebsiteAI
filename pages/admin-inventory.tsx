// pages/admin-inventory.tsx
export { getServerSideProps } from '../lib/withAdmin';

import { useEffect, useRef, useState } from 'react';

type SyncLog = {
  id: string;
  status: 'OK' | 'ERROR' | string;
  message?: string | null;
  createdAt: string;
  source?: string | null;
};

type Notice = { type: 'success' | 'error'; text: string };

export default function AdminInventory() {
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [uploading, setUploading] = useState(false);
  const [report, setReport] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);
  const prevSyncingRef = useRef<boolean>(false);
  const noticeTimerRef = useRef<NodeJS.Timeout | null>(null);

  // --- helpers ---
  const formatDT = (iso: string) => new Date(iso).toLocaleString();

  const normalizeOk = (s: string) => {
    const v = String(s || '').trim().toUpperCase();
    return v === 'OK' || v === 'SUCCESS';
  };

  const getSourceInfo = (src?: string | null) => {
    const s = (src || '').toLowerCase();
    if (s === 'script')
      return { label: 'скрипт', cls: 'bg-indigo-100 text-indigo-700 border-indigo-200' };
    if (s === 'manual')
      return { label: 'ручной', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    return { label: 'api', cls: 'bg-gray-100 text-gray-700 border-gray-200' };
  };
  function mergeUniqueLogs(current: SyncLog[], incoming: SyncLog[]) {
  const seen = new Set<string>();
  const keyOf = (x: SyncLog) =>
    `${x.id || ''}::${x.createdAt || ''}::${(x.message || '').slice(0,50)}::${x.status || ''}`;
  const out: SyncLog[] = [];
  for (const it of [...incoming, ...current]) {
    const k = keyOf(it);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(it);
  }
  // свежие сверху и жёсткий лимит 30
  out.sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return out.slice(0, 30);
}

  async function fetchLogs(limit = 30): Promise<SyncLog[]> {
  try {
    const url = `/api/sync-logs?limit=${limit}&ts=${Date.now()}`;
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return [];
    const data = await r.json();
    const arr: SyncLog[] = Array.isArray(data) ? data : [];
    return arr
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  } catch {
    return [];
  }
}

  async function loadLogs() {
    setLogs(await fetchLogs(30));
  }

  async function checkSyncStatus() {
  try {
    const r = await fetch(`/api/admin/inventory/sync-sigma?ts=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const data = await r.json();
    setSyncing(!!data?.running);
  } catch {}
}


  // --- effects ---
  useEffect(() => {
    loadLogs();
    checkSyncStatus();
  }, []);

  useEffect(() => {
    if (syncing) {
      pollRef.current && clearInterval(pollRef.current);
      pollRef.current = setInterval(async () => {
        await checkSyncStatus();
        await loadLogs();
      }, 3000);
      return () => {
        pollRef.current && clearInterval(pollRef.current);
        pollRef.current = null;
      };
    } else {
      pollRef.current && clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [syncing]);

  // тост по завершении автосинха — берём последний лог
  useEffect(() => {
  (async () => {
    const wasRunning = prevSyncingRef.current;
    prevSyncingRef.current = syncing;

    if (wasRunning && !syncing) {
      // скрипт только что завершился — подхватываем последние 3 записи
      const recent = await fetchLogs(3);
      if (recent.length) {
        setLogs(prev => mergeUniqueLogs(prev, recent));
        const last = recent[0];
        const when = new Date(last.createdAt).toLocaleString();
        if (String(last.status).toUpperCase() === 'OK') {
          setNotice({ type: 'success', text: `Обновление ${when}: Успешно` });
        } else {
          const reason = (last.message || '').trim() || String(last.status);
          setNotice({ type: 'error', text: `Обновление ${when}: Ошибка — ${reason}` });
        }
      }
      // короткий догоняющий реполл (на случай файловой задержки)
      setTimeout(loadLogs, 700);
      setTimeout(loadLogs, 1500);
    }
  })();
}, [syncing]);

  // авто-скрытие тоста
  useEffect(() => {
    if (notice) {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = setTimeout(() => setNotice(null), 6000);
      return () => {
        if (noticeTimerRef.current) {
          clearTimeout(noticeTimerRef.current);
          noticeTimerRef.current = null;
        }
      };
    }
  }, [notice]);

  // --- actions ---
 async function postLog(status: 'OK' | 'ERROR', message: string, source: string) {
  try {
    const r = await fetch('/api/sync-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, message, source }),
    });
    const data = await r.json().catch(() => ({} as any));

    // API может вернуть {item}, {id, ...} или сразу объект записи.
    const maybeItem = data?.item ?? data;
    const item = maybeItem?.id ? maybeItem : null;

    if (r.ok && item) {
      setLogs(prev => mergeUniqueLogs(prev, [item]));
    } else {
      // даже если не вернули объект — догоним через fetch
      setTimeout(loadLogs, 400);
      setTimeout(loadLogs, 1200);
    }
  } catch {
    // молча — не мешаем основному UX
  }
}


  async function onUpload() {
    const f = fileRef.current?.files?.[0];
    if (!f) return;
    try {
      setSyncError(null);
      setUploading(true);
      const fd = new FormData();
      fd.append('file', f);
      const r = await fetch('/api/products/import-remainders', {
        method: 'POST',
        body: fd,
      });
      const text = await r.text();
      let data: any = null;
      try { data = JSON.parse(text); } catch { data = { message: text }; }

      if (!r.ok) {
        const errMsg = data?.error || data?.message || `Импорт завершился с ошибкой (${r.status})`;
        await postLog('ERROR', errMsg, 'manual');
        setNotice({ type: 'error', text: errMsg });
        throw new Error(errMsg);
      }

      setReport(data);
      // Человекочитаемая сводка
      let msg = data?.message || 'Импорт вручную завершён';
      const parts: string[] = [];
      if (data?.updated != null) parts.push(`обновлено: ${data.updated}`);
      if (data?.failed != null)  parts.push(`ошибок: ${data.failed}`);
      if (parts.length) msg += ` (${parts.join(', ')})`;

      await postLog('OK', msg, 'manual');
      setNotice({ type: 'success', text: 'Импорт завершён успешно' });
      await loadLogs();
    } catch (e: any) {
      if (!notice) alert(e?.message || 'Ошибка импорта');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function runSigmaSync() {
    try {
      setSyncError(null);
      const r = await fetch('/api/admin/inventory/sync-sigma', { method: 'POST' });
      if (r.status === 409) {
        setSyncing(true);
        setSyncError('Синхронизация уже выполняется.');
        return;
      }
      if (!r.ok) {
        const t = await r.text();
        setSyncError(`Не удалось запустить синхронизацию: ${t}`);
        return;
      }
      setSyncing(true);
      await loadLogs();
    } catch (e: any) {
      setSyncError(e?.message || 'Не удалось запустить синхронизацию');
    }
  }

  // --- render ---
  return (
    <div className="max-w-5xl mx-auto p-4">
      {/* Toast / Notice */}
      {notice && (
        <div
          className={`mb-4 flex items-start justify-between gap-4 rounded border px-3 py-2 text-sm ${
            notice.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <div>{notice.text}</div>
          <button
            aria-label="Закрыть"
            className="opacity-70 hover:opacity-100"
            onClick={() => setNotice(null)}
          >
            ×
          </button>
        </div>
      )}

      <h1 className="text-2xl font-bold mb-4">Импорт остатков (Sigma → сайт)</h1>

      {/* Блок авто-синхронизации из Sigma */}
      <div className="border rounded p-4 mb-4">
        <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div>
            <div className="font-semibold">Автоматически из Sigma Cloud</div>
            <div className="text-sm text-gray-600">
              Скрипт войдёт в Sigma, выгрузит XLSX и загрузит его сюда, как при ручном импорте.
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <button
            className={`px-4 py-2 rounded transition ${
              syncing
                ? 'bg-gray-300 text-gray-700'
                : 'bg-black text-white hover:opacity-90'
            }`}
            onClick={runSigmaSync}
            disabled={syncing || uploading}
            title="Запустить автоматическую синхронизацию"
          >
            {syncing ? 'Идёт обновление…' : 'Забрать из Sigma'}
          </button>
        </div>

        {syncError && (
          <div className="mt-2 rounded border border-red-200 bg-red-50 text-red-700 px-3 py-2 text-sm">
            {syncError}
          </div>
        )}

        {syncing && (
          <div className="mt-3 rounded border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2 text-sm">
            Идёт обновление, подождите…
          </div>
        )}
      </div>

      {/* Ручной импорт XLSX */}
      <div className="border rounded p-4 flex flex-col md:flex-row gap-3 md:items-center">
        <input
          ref={fileRef}
          accept=".xlsx,.xls"
          type="file"
          className="border rounded px-3 py-2 flex-1"
        />
        <button
          className={`px-4 py-2 rounded transition ${
            uploading || syncing
              ? 'bg-gray-300 text-gray-700'
              : 'bg-gold text-black hover:bg-black hover:text-gold'
          }`}
          onClick={onUpload}
          disabled={uploading || syncing}
        >
          {uploading ? 'Импортируем…' : 'Загрузить XLSX'}
        </button>
      </div>

      {report && (
        <div className="mt-4 border rounded p-3">
          <div className="font-semibold mb-1">
            {report.message || 'Отчёт импорта'}
          </div>
          <div className="text-sm text-gray-700">
            Обновлено: {report.updated ?? 0} • Пропущено: {report.failed ?? 0}
          </div>
          {Array.isArray(report.details) && report.details.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm underline">
                Показать детали пропусков
              </summary>
              <pre className="text-xs whitespace-pre-wrap mt-2">
                {JSON.stringify(report.details, null, 2)}
              </pre>
            </details>
          )}
        </div>
      )}

      <h2 className="text-lg font-semibold mt-6 mb-2">Последние операции</h2>
      <div className="grid gap-2">
        {logs.length > 0 ? (
          logs.map((l) => {
            const ok = normalizeOk(l.status);
            const when = formatDT(l.createdAt);
            const line = ok
              ? `Обновление: ${when} — Успешно`
              : `Обновление: ${when} — Ошибка: ${
                  (l.message || '').trim() || l.status || 'Неизвестная ошибка'
                }`;
            const src = getSourceInfo(l.source);
            return (
              <div
                key={l.id}
                className={`border rounded p-3 text-sm flex items-start justify-between gap-3 ${
                  ok
                    ? 'border-green-200 bg-green-50 text-green-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                <div className="whitespace-pre-wrap">{line}</div>
                <span className={`shrink-0 rounded border px-2 py-0.5 text-xs ${src.cls}`}>
                  {src.label}
                </span>
              </div>
            );
          })
        ) : (
          <div className="text-sm text-gray-600">Записей пока нет.</div>
        )}
      </div>
      <div className="mt-2 text-xs text-gray-500">
        Показаны последние 30 записей.
      </div>
    </div>
  );
}
