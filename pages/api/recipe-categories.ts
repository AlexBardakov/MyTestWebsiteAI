// pages/api/recipe-categories.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../lib/prisma';
import { isAdmin } from '../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const items = await prisma.recipeCategory.findMany({
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      });
      return res.status(200).json(items);
    } catch (e: any) {
      console.error(e);
      return res
        .status(500)
        .json({ ok: false, error: e?.message || 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      if (!(await isAdmin(req, res))) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const { name } = req.body || {};
      if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'name is required' });
      }

      const max = await prisma.recipeCategory.aggregate({
        _max: { displayOrder: true },
      });

      const displayOrder = (max._max.displayOrder ?? 0) + 10;

      const created = await prisma.recipeCategory.create({
        data: {
          name: name.trim(),
          displayOrder,
          isActive: true,
        },
      });

      return res.status(201).json(created);
    } catch (e: any) {
      console.error(e);
      return res
        .status(500)
        .json({ ok: false, error: e?.message || 'Internal server error' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      if (!(await isAdmin(req, res))) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const id = String(req.query.id || '');
      if (!id) {
        return res.status(400).json({ error: 'id is required' });
      }

      await prisma.recipeCategory.delete({ where: { id } });

      return res.status(200).json({ ok: true });
    } catch (e: any) {
      console.error(e);
      return res
        .status(500)
        .json({ ok: false, error: e?.message || 'Internal server error' });
    }
  }

  res.setHeader('Allow', ['GET', 'POST', 'DELETE']);
  return res.status(405).json({ error: 'Method not allowed' });
}
