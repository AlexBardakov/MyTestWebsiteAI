// pages/api/customer/ensure.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { setCustomerCookie } from '../../../lib/customerAuth';

function normEmail(v?: string | null) {
  if (!v) return null;
  const x = String(v).trim().toLowerCase();
  return x || null;
}

function normPhone(v?: string | null) {
  if (!v) return null;
  let d = String(v).replace(/[^\d+]/g, '');
  if (!d.startsWith('+') && d.startsWith('8') && d.length >= 10) {
    d = '+7' + d.slice(1);
  }
  if (!d.startsWith('+')) d = '+' + d.replace(/\D/g, '');
  return d || null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { name, email, phone } = req.body || {};
    const e = normEmail(email);
    const p = normPhone(phone);

    if (!e && !p) return res.status(400).json({ error: 'Укажите email или телефон' });

    // 1) Пытаемся найти по email/phone (приоритет email)
    let user =
      (e && (await prisma.customer.findFirst({ where: { email: e }, select: { id: true, name: true, email: true, phone: true, role: true } }))) ||
      (p && (await prisma.customer.findFirst({ where: { phone: p }, select: { id: true, name: true, email: true, phone: true, role: true } }))) ||
      null;

    // 2) Если не нашли — создаём
    if (!user) {
      user = await prisma.customer.create({
        data: {
          name: (String(name || '').trim() || null),
          email: e,
          phone: p,
          role: 'CUSTOMER',
        },
        select: { id: true, name: true, email: true, phone: true, role: true },
      });
    } else {
      // 3) Если нашли и есть новое имя — мягко обновим name (не ломает опыт)
      const nextName = (String(name || '').trim() || null);
      if (nextName && nextName !== user.name) {
        user = await prisma.customer.update({
          where: { id: user.id },
          data: { name: nextName },
          select: { id: true, name: true, email: true, phone: true, role: true },
        });
      }
    }

    // 4) Ставим cookie «ck»
    setCustomerCookie(res, user.id);

    return res.status(200).json({ ok: true, user });
  } catch (err: any) {
    console.error('ensure error', err);
    // Защита от уникальных коллизий при гонках
    if (err?.code === 'P2002') {
      return res.status(409).json({ error: 'Такой пользователь уже зарегистрирован, попробуйте войти' });
    }
    return res.status(500).json({ error: 'Server error' });
  }
}
