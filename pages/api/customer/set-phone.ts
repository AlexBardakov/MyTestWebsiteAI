// pages/api/customer/set-phone.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { getCustomerFromReq } from '../../../lib/customerAuth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const me = await getCustomerFromReq(req);
  if (!me) return res.status(401).json({ error: 'Unauthorized' });

  const { phone } = (req.body || {});
  await prisma.customer.update({ where: { id: me.id }, data: { phone: String(phone || '').trim() || null } });
  return res.status(200).json({ ok: true });
}
