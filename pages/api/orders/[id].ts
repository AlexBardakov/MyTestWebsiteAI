import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma'; // ЕДИНЫЙ клиент!

// Валидные значения строго из схемы:
const ALLOWED = ['new','picking','awaiting_payment','paid','completed','cancelled'] as const;
type OrderStatus = typeof ALLOWED[number];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query as { id: string };

  if (req.method === 'PATCH') {
    try {
      const { status } = req.body as { status: string };
      const next = String(status || '').toLowerCase() as OrderStatus;
      if (!ALLOWED.includes(next)) return res.status(400).json({ error: 'Bad status' });

      const order = await prisma.order.update({
        where: { id },
        data: { status: next },
        include: { items: true },
      });
      return res.status(200).json(order);
    } catch (e: any) {
      console.error(e);
      return res.status(500).json({ error: e?.message || 'Server error' });
    }
  }

  if (req.method === 'GET') {
    try {
      const order = await prisma.order.findUnique({
        where: { id },
        include: { items: true },
      });
      if (!order) return res.status(404).json({ error: 'Not found' });
      return res.status(200).json(order);
    } catch (e:any) {
      console.error(e);
      return res.status(500).json({ error: e?.message || 'Server error' });
    }
  }

  res.setHeader('Allow', ['GET','PATCH']);
  return res.status(405).json({ error: 'Method not allowed' });
}
