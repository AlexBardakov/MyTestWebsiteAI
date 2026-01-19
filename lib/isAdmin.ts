// lib/isAdmin.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { getCustomerFromReq } from './customerAuth';

function isEmailInAdminEnv(email?: string | null) {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

export async function getAdminPrincipal(req: NextApiRequest, _res: NextApiResponse) {
  const me = await getCustomerFromReq(req);
  if (!me) return null;

  if (me.role === 'ADMIN') return me;
  if (isEmailInAdminEnv(me.email)) return me;

  return null;
}

export async function isAdmin(req: NextApiRequest, res: NextApiResponse) {
  return !!(await getAdminPrincipal(req, res));
}
