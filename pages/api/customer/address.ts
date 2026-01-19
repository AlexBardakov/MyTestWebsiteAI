// pages/api/customer/address.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { getCustomerFromReq } from '../../../lib/customerAuth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const me = await getCustomerFromReq(req);
  if (!me) return res.status(401).json({ error: 'Не авторизован' });

  if (req.method === 'GET') {
    const list = await prisma.address.findMany({ where: { customerId: me.id }, orderBy: { createdAt: 'desc' } });
    return res.status(200).json(list);
  }

  if (req.method === 'POST') {
    const { label, city, street, house, entrance, apartment, comment } = req.body || {};
    const a = await prisma.address.create({
      data: { customerId: me.id, label, city, street, house, entrance, apartment, comment },
    });
    return res.status(200).json(a);
  }

  if (req.method === 'PUT') {
    const { id, ...data } = req.body || {};
    if (!id) return res.status(400).json({ error: 'id обязателен' });
    const a = await prisma.address.update({ where: { id }, data });
    return res.status(200).json(a);
  }

  if (req.method === 'DELETE') {
    const { id } = req.body || {};
    if (!id) return res.status(400).json({ error: 'id обязателен' });
    await prisma.address.delete({ where: { id } });
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'Метод не поддерживается' });
}
