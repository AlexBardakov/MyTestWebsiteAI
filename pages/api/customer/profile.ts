// pages/api/customer/profile.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { getCustomerFromReq } from '../../../lib/customerAuth';

function normPhone(s: string) { return String(s || '').replace(/[^\d]+/g, ''); }
function normEmail(s: string) { const v = String(s||'').trim().toLowerCase(); return v.includes('@') ? v : null; }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const me = await getCustomerFromReq(req);
  if (!me) return res.status(401).json({ error: 'Не авторизован' });

  if (req.method === 'GET') {
    return res.status(200).json({ id: me.id, name: me.name, email: me.email, phone: me.phone, mustSetPassword: (me as any).mustSetPassword });
  }

  if (req.method === 'PUT') {
    const { name, email, phone } = req.body || {};
    const data: any = {};
    if (name) data.name = String(name).trim();
    if (email !== undefined) data.email = normEmail(email);
    if (phone !== undefined) data.phone = normPhone(phone);

    // Проверка уникальности
    if (data.email) {
      const ex = await prisma.customer.findFirst({ where: { email: data.email, NOT: { id: me.id } } });
      if (ex) return res.status(409).json({ error: 'Email уже используется' });
    }
    if (data.phone) {
      const ex = await prisma.customer.findFirst({ where: { phone: data.phone, NOT: { id: me.id } } });
      if (ex) return res.status(409).json({ error: 'Телефон уже используется' });
    }

    const upd = await prisma.customer.update({ where: { id: me.id }, data });
    return res.status(200).json({ id: upd.id, name: upd.name, email: upd.email, phone: upd.phone });
  }

  return res.status(405).json({ error: 'Метод не поддерживается' });
}
