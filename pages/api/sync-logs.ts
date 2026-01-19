// pages/api/sync-logs.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function getHostFromEnv() {
  const base =
    process.env.SITE_BASE_URL ||
    process.env.SITE_BASE ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');
  try {
    return new URL(base).host;
  } catch {
    return '';
  }
}

// Нормализуем запись лога для клиента (а также пытаемся извлечь source из префикса).
function normalizeRow(i: any) {
  const rawMessage: string = i?.message ?? '';
  let source: string | null = null;
  let message = rawMessage;
  const m = rawMessage.match(/^\[(script|ручной)\]\s*(.*)$/i);
  if (m) {
    source = m[1].toLowerCase();
    message = m[2] || '';
  }
  return {
    id: String(i.id),
    status: String(i.status || 'OK'),
    message,
    createdAt: (i.createdAt ?? new Date()).toString(),
    source,
  };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const repo: any = (prisma as any).syncLog || (prisma as any).SyncLog;
  if (!repo) {
    return res.status(500).json({ error: 'SyncLog model not found in Prisma client' });
  }

  if (req.method === 'GET') {
    try {
      const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 30));
      const rows = await repo.findMany({
        orderBy: { createdAt: 'desc' },
        take: limit,
      });
      return res.status(200).json(rows.map(normalizeRow));
    } catch (e: any) {
      return res.status(500).json({ error: e?.message || 'Failed to load logs' });
    }
  }

  if (req.method === 'POST') {
    try {
      // 1) Авторизация: токен (любой из двух имён) ИЛИ same-origin (для админки в браузере).
      const headerToken =
        (req.headers['x-sync-token'] as string) ||
        String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');

      const tokens = [process.env.SYNC_LOGS_TOKEN, process.env.SYNC_LOG_TOKEN].filter(Boolean) as string[];
      const hasValidToken = tokens.length > 0 ? tokens.includes(headerToken) : true;

      let sameOrigin = false;
      try {
        const referer = String(req.headers.referer || '');
        const siteHost = getHostFromEnv();
        sameOrigin = !!(referer && siteHost && new URL(referer).host === siteHost);
      } catch {}

      if (!hasValidToken && !sameOrigin) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      // 2) Данные
      const body = (req.body || {}) as { status?: string; message?: string | null; source?: string | null };
      const status = String(body.status ?? 'OK');
      let message = body.message ?? null;
      const source = body.source ? String(body.source).toLowerCase() : null;

      if (source && message) message = `[${source}] ${message}`;

      // 3) Записываем строго существующие поля модели
      const created = await repo.create({
        data: {
          status,
          message,
          // createdAt поставится default(now())
        },
      });

      return res.status(200).json({ ok: true, id: created.id, item: normalizeRow(created) });
    } catch (e: any) {
      return res.status(500).json({ error: e?.message || 'Failed to write log' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
}
