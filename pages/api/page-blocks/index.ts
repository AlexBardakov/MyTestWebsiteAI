// pages/api/page-blocks/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const page = (req.query.page as string) || 'about';

  if (req.method === 'GET') {
    const items = await prisma.pageBlock.findMany({
      where: { page },
      orderBy: { displayOrder: 'asc' },
    });
    return res.status(200).json(items);
  }

  if (req.method === 'POST') {
    if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

    const { kind, data } = req.body || {};
    if (!kind) return res.status(400).json({ error: 'kind is required' });

    const last = await prisma.pageBlock.findFirst({
      where: { page },
      orderBy: { displayOrder: 'desc' },
      select: { displayOrder: true },
    });
    const nextOrder = (last?.displayOrder || 0) + 10;

    const created = await prisma.pageBlock.create({
      data: { page, kind, data: data ?? {}, displayOrder: nextOrder },
    });
    return res.status(201).json(created);
  }

  res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).json({ error: 'Method not allowed' });
}
