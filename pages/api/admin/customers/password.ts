// pages/api/admin/customers/password.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import bcrypt from 'bcryptjs';
import prisma from '../../../../lib/prisma';
import { isAdmin } from '../../../../lib/isAdmin';

function genPassword(len = 10) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { customerId, newPassword, generate } = req.body || {};
  if (!customerId) return res.status(400).json({ error: 'customerId is required' });

  const plain = generate ? genPassword(10) : String(newPassword || '');
  if (!plain || plain.length < 6) return res.status(400).json({ error: 'Пароль должен быть ≥ 6 символов' });

  const hash = await bcrypt.hash(plain, 10);
  await prisma.customer.update({
    where: { id: String(customerId) },
    data: { passwordHash: hash, mustSetPassword: false },
  });

  return res.status(200).json({ ok: true, ...(generate ? { password: plain } : {}) });
}
