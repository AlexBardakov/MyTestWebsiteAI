// pages/api/orders/lookup.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';

function normalizePhone(s: string) {
  return String(s || '').replace(/[^\d]+/g, '');
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Метод не поддерживается' });

  const { id, phone } = req.body || {};
  const phoneNorm = normalizePhone(String(phone || ''));
  const idStr = String(id || '').trim();

  if (!idStr || !phoneNorm) {
    return res.status(400).json({ error: 'Нужно указать id и phone' });
  }

  // ищем по полному id либо по префиксу (первые 8 символов)
  let order = await prisma.order.findUnique({
    where: { id: idStr },
    include: { items: true },
  });

  if (!order && idStr.length <= 12) {
    const list = await prisma.order.findMany({
      where: {},
      orderBy: { createdAt: 'desc' },
      include: { items: true },
      take: 200, // ограничим поиск
    });
    order = list.find(o => o.id.startsWith(idStr)) || null;
  }

  if (!order) return res.status(404).json({ error: 'Заказ не найден' });

  // простая проверка по телефону (совпадение по цифрам)
  const stored = normalizePhone(order.customerPhone || '');
  if (!stored || !stored.endsWith(phoneNorm) && stored !== phoneNorm) {
    return res.status(403).json({ error: 'Телефон не совпадает' });
  }

  return res.status(200).json(order);
}
