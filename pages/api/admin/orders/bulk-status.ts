// pages/api/admin/orders/bulk-status.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin, getAdminPrincipal } from '../../../../lib/isAdmin';
import { audit } from '../../../../lib/adminAudit';

const ALLOWED: Record<string, Set<string>> = {
  new: new Set(['picking', 'awaiting_payment', 'cancelled']),
  picking: new Set(['awaiting_payment', 'completed', 'cancelled']),
  awaiting_payment: new Set(['paid', 'cancelled']),
  paid: new Set(['completed']),
  completed: new Set([]),
  cancelled: new Set([]),
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { ids, status } = req.body || {};
  const next = String(status || '').trim().toLowerCase();
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ error: 'ids is required (non-empty array)' });
  if (!next) return res.status(400).json({ error: 'status is required' });

  // Загружаем только нужные заказы
  const orders = await prisma.order.findMany({
    where: { id: { in: ids.map(String) } },
    select: { id: true, status: true },
  });
  if (!orders.length) return res.status(404).json({ error: 'Orders not found' });

  // Валидируем переходы
  const allowedToUpdate: string[] = [];
  const rejected: Array<{ id: string; from: string }> = [];
  for (const o of orders) {
    const from = String(o.status);
    if (ALLOWED[from]?.has(next)) allowedToUpdate.push(o.id);
    else rejected.push({ id: o.id, from });
  }

  // Обновляем только допустимые
  let updated = 0;
  if (allowedToUpdate.length) {
    await prisma.$transaction(async (tx) => {
      await tx.order.updateMany({
        where: { id: { in: allowedToUpdate } },
        data: { status: next as any },
      });
      updated = allowedToUpdate.length;
    });
  }

  // Аудит
  const admin = await getAdminPrincipal(req, res);
  await audit(admin!.id, 'order.bulk_status', 'order', null, { ids: allowedToUpdate, toStatus: next, rejected }, {
    ip: req.socket?.remoteAddress ?? null,
    ua: (req.headers['user-agent'] as string) || null,
  });

  return res.status(200).json({ ok: true, updated, rejected });
}
