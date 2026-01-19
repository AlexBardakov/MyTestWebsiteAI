// pages/api/customer/set-password.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import bcrypt from 'bcryptjs';
import prisma from '../../../lib/prisma';
import { getCustomerFromReq } from '../../../lib/customerAuth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Метод не поддерживается' });
  const me = await getCustomerFromReq(req);
  if (!me) return res.status(401).json({ error: 'Не авторизован' });

  const { password } = req.body || {};
  const pw = String(password || '');
  if (pw.length < 6) return res.status(400).json({ error: 'Минимум 6 символов' });

  const hash = await bcrypt.hash(pw, 10);
  await prisma.customer.update({ where: { id: me.id }, data: { passwordHash: hash, mustSetPassword: false } });
  res.status(200).json({ ok: true });
}
