// pages/api/events/bookings/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query as { id: string };

  if (req.method !== 'PATCH') {
    res.setHeader('Allow', 'PATCH');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const action = String(body.action || '').toLowerCase(); // 'confirm' | 'cancel'
    if (!['confirm', 'cancel'].includes(action)) {
      return res.status(400).json({ error: 'action_required' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.eventBooking.findUnique({
        where: { id },
        include: { event: true },
      });
      if (!booking) throw new Error('booking_not_found');

      if (action === 'confirm') {
        if (booking.status === 'paid') {
          // уже подтверждена
          return { ok: true, status: 'paid' };
        }
        // атомарно уменьшаем места, если их достаточно
        const dec = await tx.event.updateMany({
          where: { id: booking.eventId, seatsLeft: { gte: booking.qty } },
          data: { seatsLeft: { decrement: booking.qty } },
        });
        if (dec.count !== 1) throw new Error('not_enough_seats');

        await tx.eventBooking.update({
          where: { id: booking.id },
          data: { status: 'paid', paidAt: new Date() as any }, // paid == "подтверждена"
        });

        return { ok: true, status: 'paid' };
      }

      // action === 'cancel'
      if (booking.status === 'paid') {
        // возвращаем места
        await tx.event.update({
          where: { id: booking.eventId },
          data: { seatsLeft: { increment: booking.qty } },
        });
      }

      // аннулированную бронь просто удаляем
      await tx.eventBooking.delete({ where: { id: booking.id } });
      return { ok: true, status: 'deleted' };
    });

    return res.status(200).json(result);
  } catch (e: any) {
    const msg = String(e?.message || e || '');
    if (msg === 'booking_not_found') return res.status(404).json({ error: msg });
    if (msg === 'not_enough_seats') return res.status(409).json({ error: msg });
    console.error('[events/bookings/:id] error', msg);
    return res.status(500).json({ error: 'server_error' });
  }
}
