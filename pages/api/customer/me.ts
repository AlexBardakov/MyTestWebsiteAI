// pages/api/customer/me.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { getCustomerFromReq } from '../../../lib/customerAuth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const customer = await getCustomerFromReq(req);
  if (!customer) return res.status(200).json({ customer: null });
  const { id, name, email, phone, addresses, mustSetPassword } = customer as any;
  res.status(200).json({ customer: { id, name, email, phone, addresses, mustSetPassword } });
}
