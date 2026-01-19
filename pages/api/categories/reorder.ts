// pages/api/categories/reorder.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Метод не поддерживается' });
  }

  const body = req.body || {};
  let ids: string[] | null = null;

  if (Array.isArray(body.ids)) {
    ids = body.ids as string[];
  } else if (Array.isArray(body.items)) {
    ids = (body.items as any[]).map((it) => it?.id).filter(Boolean);
  }

  if (!ids || !ids.length) {
    return res.status(400).json({ error: 'Передайте ids: string[] в порядке сверху-вниз' });
  }

  try {
    await prisma.$transaction(
      ids.map((id, idx) =>
        prisma.category.update({
          where: { id },
          data: { displayOrder: (idx + 1) * 10 },
        }),
      ),
    );

    const categories = await prisma.category.findMany({
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });

    return res.status(200).json({ ok: true, categories });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
