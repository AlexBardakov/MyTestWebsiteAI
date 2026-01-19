// pages/api/admin/orders/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin } from '../../../../lib/isAdmin';

// --- курсорная пагинация ---
type Cursor = { createdAt: string; id: string };
function encodeCursor(c: Cursor) {
  return Buffer.from(JSON.stringify(c), 'utf8').toString('base64url');
}
function decodeCursor(s?: string | string[] | null): Cursor | null {
  if (!s || Array.isArray(s)) return null;
  try {
    const obj = JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
    if (obj && typeof obj.createdAt === 'string' && typeof obj.id === 'string') return obj;
  } catch {}
  return null;
}

function makeNextCursor<T extends { createdAt: Date; id: string }>(items: T[]) {
  if (!items.length) return null;
  const last = items[items.length - 1];
  return encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Разрешаем служебные методы, чтобы браузеры/прокси не натыкались на 405
  if (req.method === 'HEAD') return res.status(204).end();
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, HEAD, OPTIONS');
    return res.status(204).end();
  }

  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  const q = String((req.query.q || '')).trim();
  const status = String(req.query.status || 'all').trim().toLowerCase();
  const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 200);

  const where: any = {};
  if (status && status !== 'all') {
    where.status = status;
  }
  if (q) {
    const idEq = q.length >= 6 ? { id: { contains: q } } : undefined;
    where.OR = [
      idEq,
      { customerName:  { contains: q, mode: 'insensitive' } },
      { customerEmail: { contains: q, mode: 'insensitive' } },
      { customerPhone: { contains: q, mode: 'insensitive' } },
      { comment:       { contains: q, mode: 'insensitive' } },
    ].filter(Boolean);
  }

  // Курсорная выдача
  const cursor = decodeCursor(req.query.cursor);
  const items = await prisma.order.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    ...(cursor ? { cursor: { createdAt: new Date(cursor.createdAt), id: cursor.id }, skip: 1 } : {}),
    select: {
      id: true, createdAt: true, status: true, totalRub: true,
      customerName: true, customerPhone: true, customerEmail: true,
      deliveryMethod: true,
    },
    take: limit,
  });

  const nextCursor = makeNextCursor(items);

  // Обратная совместимость (если фронт ещё шлёт skip/take)
  if (!cursor && (req.query.skip || req.query.take)) {
    const take = Math.min(Math.max(Number(req.query.take || 50), 1), 200);
    const skip = Math.max(Number(req.query.skip || 0), 0);
    const [legacyItems, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, createdAt: true, status: true, totalRub: true,
          customerName: true, customerPhone: true, customerEmail: true,
          deliveryMethod: true,
        },
        take,
        skip,
      }),
      prisma.order.count({ where }),
    ]);

    return res.status(200).json({ items: legacyItems, total });
  }

  return res.status(200).json({ items, nextCursor });
}
