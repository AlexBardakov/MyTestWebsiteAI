// pages/api/customer/logout.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { clearCustomerCookie } from '../../../lib/customerAuth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  clearCustomerCookie(res);

  // Куда редиректить после POST /logout:
  const next = (req.query.next as string) || req.headers.referer || '/';

  // Браузерная форма (navigation) корректно пойдёт по 303
  res.setHeader('Location', next);
  return res.status(303).end();
}
