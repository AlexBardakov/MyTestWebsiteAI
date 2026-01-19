// pages/api/events/[id]/check.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';

function normalizePhone(input: string): string {
  const digits = (input || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.length === 11 && digits.startsWith('8')) return '+7' + digits.slice(1);
  if (digits.length === 11 && digits.startsWith('7')) return '+7' + digits.slice(1);
  if (digits.length === 10) return '+7' + digits;
  if (digits.startsWith('7') && digits.length > 1) return '+7' + digits.slice(1);
  return '+' + digits;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { id } = req.query as { id: string };
    if (!id) return res.status(400).json({ error: 'event id is required' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const phoneRaw = String(body.phone || '');
    const norm = normalizePhone(phoneRaw);
    if (!norm) return res.status(400).json({ error: 'phone is required' });

    // берём активные для учёта статусы: pending + paid
    const rows = await prisma.eventBooking.findMany({
      where: { eventId: id, status: { in: ['pending', 'paid'] } },
      select: { phone: true, qty: true },
    });

    const total = rows.reduce((acc, r) => {
      const rp = normalizePhone(r.phone || '');
      return acc + (rp && rp === norm ? (r.qty || 0) : 0);
    }, 0);

    return res.status(200).json({ ok: true, total });
  } catch (e: any) {
    console.error('events check phone error:', e);
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
