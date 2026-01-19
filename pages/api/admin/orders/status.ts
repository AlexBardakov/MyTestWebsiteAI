// pages/api/admin/orders/status.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin } from '../../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'HEAD') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  // 🔴 анти-кэш хедеры
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  const id = String(req.query.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Missing id' });

  const o = await prisma.order.findUnique({
    where: { id },
    select: { id: true, status: true, paymentLink: true, totalRub: true, deliveryRub: true, updatedAt: true },
  });
  if (!o) return res.status(404).json({ error: 'Not found' });

  return res.status(200).json(o);
}
