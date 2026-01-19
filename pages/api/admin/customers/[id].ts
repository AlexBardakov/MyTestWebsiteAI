// pages/api/admin/customers/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin } from '../../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  const id = String(req.query.id || '');

  if (req.method === 'GET') {
    const customer = await prisma.customer.findUnique({
      where: { id },
      select: {
        id: true, name: true, email: true, phone: true, role: true,
        mustSetPassword: true,
        telegramUserId: true, telegramChatId: true, telegramUsername: true, telegramLinkedAt: true,
        createdAt: true, updatedAt: true,
      },
    });
    if (!customer) return res.status(404).json({ error: 'Not found' });

    const orders = await prisma.order.findMany({
      where: { customerId: id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true, status: true, totalRub: true },
      take: 100,
    });

    return res.status(200).json({ customer, orders });
  }

  if (req.method === 'PATCH' || req.method === 'PUT') {
    const { name, email, phone, mustSetPassword, unlinkTelegram } = req.body || {};

    const data: any = {};
    if (name !== undefined)  data.name  = (String(name || '').trim() || null);
    if (email !== undefined) data.email = email ? String(email).toLowerCase().trim() : null;
    if (phone !== undefined) data.phone = phone ? String(phone).trim() : null;
    if (mustSetPassword !== undefined) data.mustSetPassword = !!mustSetPassword;

    if (unlinkTelegram) {
      data.telegramUserId = null;
      data.telegramChatId = null;
      data.telegramUsername = null;
      data.telegramLinkedAt = null;
    }

    const updated = await prisma.customer.update({
      where: { id },
      data,
      select: {
        id: true, name: true, email: true, phone: true, role: true,
        mustSetPassword: true,
        telegramUserId: true, telegramChatId: true, telegramUsername: true, telegramLinkedAt: true,
        createdAt: true, updatedAt: true,
      },
    });
    return res.status(200).json(updated);
  }

  if (req.method === 'DELETE') {
    await prisma.customer.delete({ where: { id } });
    return res.status(204).end();
  }

  res.setHeader('Allow', ['GET', 'PATCH', 'PUT', 'DELETE']);
  return res.status(405).json({ error: 'Method not allowed' });
}
