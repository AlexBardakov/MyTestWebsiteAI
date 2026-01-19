// pages/api/admin/orders/export.csv.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin, getAdminPrincipal } from '../../../../lib/isAdmin';
import { toCSV } from '../../../../lib/csv';
import { audit } from '../../../../lib/adminAudit';

function parseDate(s?: string) {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const status = String(req.query.status || '').trim().toLowerCase();
  const q = String(req.query.q || '').trim();
  const from = parseDate(String(req.query.from || ''));
  const to = parseDate(String(req.query.to || ''));

  const where: any = {};
  if (status) where.status = status;
  if (from || to) where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  if (q) {
    where.OR = [
      { id: { contains: q } },
      { customerName:  { contains: q, mode: 'insensitive' } },
      { customerEmail: { contains: q, mode: 'insensitive' } },
      { customerPhone: { contains: q, mode: 'insensitive' } },
      { comment:       { contains: q, mode: 'insensitive' } },
    ];
  }

  const orders = await prisma.order.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: { items: true },
    take: 5000, // лимит на экспорт
  });

  const rows = orders.map(o => ({
    id: o.id,
    createdAt: o.createdAt.toISOString(),
    status: o.status,
    customerName: o.customerName || '',
    customerPhone: o.customerPhone || '',
    customerEmail: (o as any).customerEmail || '',
    totalRub: o.totalRub ?? 0,
    deliveryRub: o.deliveryRub ?? 0,
    deliveryMethod: (o as any).deliveryMethod || '',
    deliveryAddress: (o as any).deliveryAddress || '',
    itemsCount: o.items.length,
    itemsSumRub: o.items.reduce((s, it) => s + (it.totalRub ?? (it.priceRub ?? 0) * (it.qty as any ?? 0)), 0),
    comment: o.comment || '',
  }));

  const csv = toCSV(rows);

  const dateStr = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="orders_${dateStr}.csv"`);

  const admin = await getAdminPrincipal(req, res);
  await audit(admin!.id, 'order.export_csv', 'order', null, { status, q, from, to, count: rows.length }, {
    ip: req.socket?.remoteAddress ?? null,
    ua: (req.headers['user-agent'] as string) || null,
  });

  return res.status(200).send(csv);
}
