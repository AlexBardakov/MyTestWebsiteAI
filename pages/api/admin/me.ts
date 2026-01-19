// pages/api/admin/me.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { getAdminPrincipal } from '../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await getAdminPrincipal(req, res);
  if (!admin) return res.status(200).json({ role: null });
  return res.status(200).json({ role: 'ADMIN', id: admin.id, email: admin.email, name: admin.name });
}
