// pages/api/admin/orders/new-count.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Админка дергает этот эндпойнт GET-ом (иногда HEAD), разрешим оба.
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const count = await prisma.order.count({ where: { status: 'new' } });

    // На HEAD ничего не возвращаем — только статус 200.
    if (req.method === 'HEAD') return res.status(200).end();

    return res.status(200).json({ count });
  } catch (e) {
    console.error('orders/new-count error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
