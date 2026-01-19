// pages/api/telegram/create-link-token.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { getCustomerFromReq } from '../../../lib/customerAuth';
import { createTgLinkToken } from '../../../lib/telegram';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const me = await getCustomerFromReq(req);
  if (!me) return res.status(401).json({ error: 'Unauthorized' });

  const token = await createTgLinkToken(me.id);
  return res.status(200).json({ token });
}
