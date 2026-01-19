// lib/customerAuth.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from './prisma';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { serialize } from 'cookie';

const COOKIE_NAME = 'ck';
const JWT_SECRET = process.env.CUSTOMER_JWT_SECRET || 'dev-secret-not-secure';
const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 180; // 180 дней

type JwtPayload = { sub: string; iat?: number; exp?: number };

export async function getCustomerFromReq(req: NextApiRequest) {
  try {
    const raw = req.cookies?.[COOKIE_NAME];
    if (!raw) return null;
    const decoded = jwt.verify(raw, JWT_SECRET) as JwtPayload;
    if (!decoded?.sub) return null;
    const me = await prisma.customer.findUnique({
      where: { id: decoded.sub },
      select: { id: true, name: true, email: true, phone: true, role: true, passwordHash: true },
    });
    return me || null;
  } catch {
    return null;
  }
}

export function setCustomerCookie(res: NextApiResponse, customerId: string) {
  const token = jwt.sign({ sub: customerId }, JWT_SECRET, { expiresIn: COOKIE_MAX_AGE_SEC });
  const cookie = serialize(COOKIE_NAME, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE_SEC,
  });
  res.setHeader('Set-Cookie', cookie);
}

export function clearCustomerCookie(res: NextApiResponse) {
  const cookie = serialize(COOKIE_NAME, '', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 0,
  });
  res.setHeader('Set-Cookie', cookie);
}

export async function verifyPassword(plain: string, hash?: string | null) {
  if (!hash) return false;
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

export async function findCustomerByEmail(email: string) {
  // email в схеме nullable и unique — учитываем это
  return prisma.customer.findFirst({
    where: { email: email.toLowerCase() },
    select: { id: true, name: true, email: true, role: true, passwordHash: true },
  });
}

export const setCustomerSession = setCustomerCookie;