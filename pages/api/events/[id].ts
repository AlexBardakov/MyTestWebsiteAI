// pages/api/events/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

function parseIntSafe(v: any, def = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : def;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const { id } = req.query as { id: string };
    if (!id) return res.status(400).json({ error: 'id is required' });

    const admin = await isAdmin(req, res);
    if (!admin) return res.status(401).json({ error: 'Unauthorized' });

    if (req.method === 'PATCH') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

      const data: any = {};
      if ('title' in body) data.title = String(body.title);
      if ('place' in body) data.place = String(body.place);
      if ('startsAt' in body) {
        const d = new Date(body.startsAt);
        if (isNaN(d.getTime())) return res.status(400).json({ error: 'Invalid startsAt' });
        data.startsAt = d;
      }
      if ('durationMin' in body) data.durationMin = body.durationMin != null ? parseIntSafe(body.durationMin) : null;
      if ('priceRub' in body) data.priceRub = parseIntSafe(body.priceRub);
      if ('description' in body) data.description = String(body.description || '');
      if ('photoUrl' in body) data.photoUrl = body.photoUrl ? String(body.photoUrl) : null;
      if ('isActive' in body) data.isActive = !!body.isActive;
      if ('seatsTotal' in body) data.seatsTotal = parseIntSafe(body.seatsTotal);
      if ('seatsLeft' in body) data.seatsLeft = parseIntSafe(body.seatsLeft);

      // если уменьшили seatsTotal — seatsLeft не должен превышать новое значение
      if (data.seatsTotal != null && data.seatsLeft == null) {
        const before = await prisma.event.findUnique({ where: { id }, select: { seatsLeft: true } });
        if (before) data.seatsLeft = Math.min(before.seatsLeft, data.seatsTotal);
      } else if (data.seatsTotal != null && data.seatsLeft != null) {
        data.seatsLeft = Math.min(data.seatsLeft, data.seatsTotal);
      }

      const event = await prisma.event.update({ where: { id }, data });
      return res.status(200).json({ ok: true, event });
    }

    if (req.method === 'DELETE') {
      await prisma.event.delete({ where: { id } });
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'PATCH, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e: any) {
    console.error('events/[id] error:', e);
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
