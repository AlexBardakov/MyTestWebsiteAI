// pages/api/admin/customers/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin } from '../../../../lib/isAdmin';
import { buildKeysetWhere, decodeCursor, makeNextCursor } from '../../../../lib/pagination';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  if (req.method === 'GET') {
    const q = String(req.query.q || '').trim();
    const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 200);
    const cursor = decodeCursor(String(req.query.cursor || ''));

    const where: any = {};
    if (q) {
      where.OR = [
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { name:  { contains: q, mode: 'insensitive' } },
      ];
    }
    Object.assign(where, buildKeysetWhere(cursor));

    const items = await prisma.customer.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, name: true, email: true, phone: true, role: true,
        mustSetPassword: true, telegramUserId: true, telegramChatId: true,
        telegramUsername: true, telegramLinkedAt: true, createdAt: true, updatedAt: true,
      },
      take: limit,
    });
    const nextCursor = makeNextCursor(items);

    // fallback: skip/take
    if (!cursor && (req.query.skip || req.query.take)) {
      const take = Math.min(Math.max(Number(req.query.take || 50), 1), 200);
      const skip = Math.max(Number(req.query.skip || 0), 0);

      const [legacyItems, total] = await Promise.all([
        prisma.customer.findMany({
          where: q ? { OR: [{ email: { contains: q, mode: 'insensitive' } }, { phone: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }] } : {},
          orderBy: { createdAt: 'desc' },
          select: {
            id: true, name: true, email: true, phone: true, role: true,
            mustSetPassword: true, telegramUserId: true, telegramChatId: true,
            telegramUsername: true, telegramLinkedAt: true, createdAt: true, updatedAt: true,
          },
          skip, take,
        }),
        prisma.customer.count({ where: q ? { OR: [{ email: { contains: q, mode: 'insensitive' } }, { phone: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }] } : {} }),
      ]);
      return res.status(200).json({ items: legacyItems, total, take, skip });
    }

    return res.status(200).json({ items, nextCursor, limit });
  }

  if (req.method === 'POST') {
    const { name, email, phone, role } = req.body || {};
    const created = await prisma.customer.create({
      data: {
        name: (String(name || '').trim() || null),
        email: email ? String(email).toLowerCase().trim() : null,
        phone: phone ? String(phone).trim() : null,
        role: role === 'ADMIN' ? 'ADMIN' : 'CUSTOMER',
      },
      select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
    });
    return res.status(201).json(created);
  }

  res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).json({ error: 'Method not allowed' });
}
