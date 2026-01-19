// pages/api/admin/new-count.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const count = await prisma.order.count({ where: { status: 'new' } });
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).json({ count });
  } catch (e) {
    console.error('admin/new-count error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}