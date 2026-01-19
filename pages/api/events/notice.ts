// pages/api/events/notice.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === 'GET') {
      const notice = await prisma.eventsNotice.findUnique({ where: { id: 'global' } });
      return res.status(200).json({ ok: true, content: notice?.content || '' });
    }

    if (req.method === 'PUT') {
      const admin = await isAdmin(req, res);
      if (!admin) return res.status(401).json({ error: 'Unauthorized' });

      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const content = String(body.content || '');

      const notice = await prisma.eventsNotice.upsert({
        where: { id: 'global' },
        update: { content },
        create: { id: 'global', content },
      });

      return res.status(200).json({ ok: true, content: notice.content });
    }

    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e: any) {
    console.error('events/notice error:', e);
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
