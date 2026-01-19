// pages/api/page-blocks/reorder.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  const page = (req.query.page as string) || 'about';
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'ids[] required' });

  await prisma.$transaction(
    ids.map((id: string, i: number) =>
      prisma.pageBlock.update({ where: { id: String(id) }, data: { displayOrder: (i + 1) * 10 } }),
    ),
  );

  const items = await prisma.pageBlock.findMany({
    where: { page },
    orderBy: { displayOrder: 'asc' },
  });
  return res.status(200).json(items);
}
