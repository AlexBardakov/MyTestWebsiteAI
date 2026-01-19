// pages/api/customer/register.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import bcrypt from 'bcryptjs';
import { setCustomerCookie } from '../../../lib/customerAuth';

function normEmail(v?: string | null) {
  if (!v) return null;
  const x = String(v).trim().toLowerCase();
  return x || null;
}

// Простейшая нормализация телефона (оставляем только цифры, плюс впереди)
function normPhone(v?: string | null) {
  if (!v) return null;
  let d = String(v).replace(/[^\d+]/g, '');
  // если без + и начинается с 8 → к виду +7...
  if (!d.startsWith('+') && d.startsWith('8') && d.length >= 10) {
    d = '+7' + d.slice(1);
  }
  if (!d.startsWith('+')) d = '+' + d.replace(/\D/g, '');
  return d || null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { name, email, phone, password } = req.body || {};
    const e = normEmail(email);
    const p = normPhone(phone);
    const pass = String(password || '').trim();

    if (!e && !p) return res.status(400).json({ error: 'Укажите email или телефон' });
    if (!pass || pass.length < 6) return res.status(400).json({ error: 'Пароль должен быть не короче 6 символов' });

    // Проверка существования по email/phone
    if (e) {
      const exists = await prisma.customer.findFirst({ where: { email: e }, select: { id: true } });
      if (exists) return res.status(409).json({ error: 'Пользователь с таким email уже существует' });
    }
    if (p) {
      const exists = await prisma.customer.findFirst({ where: { phone: p }, select: { id: true } });
      if (exists) return res.status(409).json({ error: 'Пользователь с таким телефоном уже существует' });
    }

    const passwordHash = await bcrypt.hash(pass, 10);

    const created = await prisma.customer.create({
      data: {
        name: (String(name || '').trim() || null),
        email: e,
        phone: p,
        passwordHash,
        role: 'CUSTOMER',
      },
      select: { id: true, name: true, email: true, phone: true, role: true },
    });

    // авто-логин — ставим cookie
    setCustomerCookie(res, created.id);

    return res.status(201).json({ ok: true, user: created });
  } catch (err: any) {
    console.error('register error', err);
    // ловим unique-ошибки призмы (на всякий случай)
    if (err?.code === 'P2002') {
      const target = Array.isArray(err?.meta?.target) ? err.meta.target.join(',') : 'уникальное поле';
      return res.status(409).json({ error: `Нарушено ограничение уникальности (${target})` });
    }
    return res.status(500).json({ error: 'Server error' });
  }
}
