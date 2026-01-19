// pages/api/orders/by-contact.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';

function normalizePhone(s: string) {
  return String(s || '').replace(/[^\d]+/g, '');
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Метод не поддерживается' });

  const contact = String(req.query.contact || '').trim();
  if (!contact) return res.status(400).json({ error: 'contact обязателен' });

  // Если это email — ищем по email
  const isEmail = /@/.test(contact);
  let orders;

  if (isEmail) {
    orders = await prisma.order.findMany({
      where: { customerEmail: contact.toLowerCase() },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { items: true },
    });
  } else {
    // По телефону — чистим до цифр и ищем вхождение
    const digits = normalizePhone(contact);
    orders = await prisma.order.findMany({
      where: {
        customerPhone: { contains: digits }, // если хочешь строго endsWith — скажи, поменяем
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { items: true },
    });
  }

  // Скрытые заказы можно отфильтровать здесь, если у вас есть флаг. Сейчас возвращаем как есть.
  res.status(200).json(orders);
}
