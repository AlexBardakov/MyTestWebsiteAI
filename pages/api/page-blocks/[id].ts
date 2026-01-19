// pages/api/page-blocks/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const id = String(req.query.id || '');

  if (req.method === 'GET') {
    const item = await prisma.pageBlock.findUnique({ where: { id } });
    if (!item) return res.status(404).json({ error: 'Not found' });
    return res.status(200).json(item);
  }

  if (req.method === 'PATCH' || req.method === 'PUT') {
    if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });
    const { kind, data, displayOrder } = req.body || {};

    const updated = await prisma.pageBlock.update({
      where: { id },
      data: {
        ...(kind ? { kind } : {}),
        ...(typeof displayOrder === 'number' ? { displayOrder } : {}),
        ...(data !== undefined ? { data } : {}),
      },
    });
    return res.status(200).json(updated);
  }

  if (req.method === 'DELETE') {
    if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });
    await prisma.pageBlock.delete({ where: { id } });
    return res.status(204).end();
  }

  res.setHeader('Allow', ['GET', 'PATCH', 'PUT', 'DELETE']);
  return res.status(405).json({ error: 'Method not allowed' });
}
