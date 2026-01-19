// pages/api/customer/login.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import {
  clearCustomerCookie,
  findCustomerByEmail,
  setCustomerCookie,
  verifyPassword,
} from '../../../lib/customerAuth';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Простая нормализация телефона: оставляем цифры и "+", приводим 8/7XXXXXXXXXX → +7XXXXXXXXXX
function normalizePhone(raw: string) {
  const only = String(raw).replace(/[^\d+]/g, '');
  if (/^8\d{10}$/.test(only)) return `+7${only.slice(1)}`;
  if (/^7\d{10}$/.test(only)) return `+7${only.slice(1)}`;
  if (/^\+\d{6,15}$/.test(only)) return only; // уже E.164
  return only; // фолбэк
}

function isEmailLike(value: string) {
  const v = String(value).trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(v);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = req.body || {};
  const password = body.password;
  // Принимаем identifier (новый) + обратная совместимость с email/phone
  const identifierRaw = body.identifier ?? body.email ?? body.phone;

  if (!identifierRaw || !password) {
    return res.status(400).json({ error: 'Укажите логин (email или телефон) и пароль' });
  }

  const identifier = String(identifierRaw).trim();

  try {
    // NB: не усложняем тип — оставляем any, чтобы не ловить конфликт
    // между типом возврата findCustomerByEmail и prisma.customer.findFirst
    let user: any = null;

    if (isEmailLike(identifier)) {
      // Email — используем твой существующий helper
      user = await findCustomerByEmail(identifier.toLowerCase());
    } else {
      // Телефон — ищем напрямую по phone
      const phoneKey = normalizePhone(identifier);
      user = await prisma.customer.findFirst({
        where: {
          OR: [
            { phone: phoneKey },
            // запасной вариант: если в БД лежит ненормализованный ввод
            { phone: identifier },
          ],
        },
      });
    }

    if (!user || !user.passwordHash) {
      clearCustomerCookie(res);
      return res.status(401).json({ error: 'Неверные логин или пароль' });
    }

    const ok = await verifyPassword(String(password), user.passwordHash || null);
    if (!ok) {
      clearCustomerCookie(res);
      return res.status(401).json({ error: 'Неверные логин или пароль' });
    }

    setCustomerCookie(res, user.id);
    return res.status(200).json({
      ok: true,
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
}
