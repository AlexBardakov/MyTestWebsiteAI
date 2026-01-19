// pages/api/events/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

function parseIntSafe(v: any, def = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : def;
}

async function cleanupExpiredBookings() {
  // все pendings с истёкшим временем — просрочить и обнулить ссылку
  const now = new Date();
  await prisma.eventBooking.updateMany({
    where: { status: 'pending', paymentExpiresAt: { lt: now } },
    data: { status: 'expired', paymentLink: null },
  });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === 'GET') {
      // "ленивый крон": чистим просроченные перед показом списка
      await cleanupExpiredBookings();

      const admin = await isAdmin(req, res);
      const includeAll = admin && (req.query.includeAll === '1' || req.query.includeAll === 'true');
      const events = await prisma.event.findMany({
        where: includeAll ? {} : { isActive: true },
        orderBy: [{ startsAt: 'asc' }],
      });
      return res.status(200).json({ ok: true, events });
    }

    if (req.method === 'POST') {
      const admin = await isAdmin(req, res);
      if (!admin) return res.status(401).json({ error: 'Unauthorized' });

      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const {
        title, place, startsAt, durationMin, priceRub, description,
        photoUrl, seatsTotal, isActive,
      } = body;

      if (!title || !place || !startsAt || priceRub == null || seatsTotal == null) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const startsAtDate = new Date(startsAt);
      if (isNaN(startsAtDate.getTime())) return res.status(400).json({ error: 'Invalid startsAt' });

      const event = await prisma.event.create({
        data: {
          title: String(title),
          place: String(place),
          startsAt: startsAtDate,
          durationMin: durationMin != null ? parseIntSafe(durationMin) : null,
          priceRub: parseIntSafe(priceRub),
          description: String(description || ''),
          photoUrl: photoUrl ? String(photoUrl) : null,
          seatsTotal: parseIntSafe(seatsTotal),
          seatsLeft: parseIntSafe(seatsTotal),
          isActive: isActive === false ? false : true,
        },
      });

      return res.status(200).json({ ok: true, event });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e: any) {
    console.error('events/index error:', e);
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
