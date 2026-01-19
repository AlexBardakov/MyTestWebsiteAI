// pages/api/events/[id]/bookings.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query as { id: string };

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // показываем только активные статусы, с которыми мы работаем сейчас
    const bookings = await prisma.eventBooking.findMany({
      where: { eventId: id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        phone: true,
        qty: true,
        amountRub: true,
        status: true,        // 'pending' (ожидает) | 'paid' (подтверждена)
        createdAt: true,
      },
    });

    return res.status(200).json({ ok: true, bookings });
  } catch (e: any) {
    console.error('[events/:id/bookings] error', e?.message || e);
    return res.status(500).json({ error: 'server_error' });
  }
}
