// pages/api/categories.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === 'GET') {
      const items = await prisma.category.findMany({ orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }] });
      return res.status(200).json(items);
    }

    if (req.method === 'POST') {
      const { name, isActive = true } = req.body || {};
      if (!name) return res.status(400).json({ error: 'name обязателен' });
      const maxOrder = await prisma.category.aggregate({ _max: { displayOrder: true } });
      const item = await prisma.category.create({
        data: { name: String(name), isActive: Boolean(isActive), displayOrder: (maxOrder._max.displayOrder ?? 0) + 1 },
      });
      return res.status(200).json(item);
    }

    if (req.method === 'PUT') {
      const id = String(req.query.id || '');
      if (!id) return res.status(400).json({ error: 'id обязателен' });
      const patch: any = {};
      const { name, isActive, displayOrder } = req.body || {};
      if (typeof name === 'string') patch.name = name;
      if (typeof isActive === 'boolean') patch.isActive = isActive;
      if (typeof displayOrder === 'number') patch.displayOrder = Math.max(0, Math.round(displayOrder));
      const item = await prisma.category.update({ where: { id }, data: patch });
      return res.status(200).json(item);
    }

    if (req.method === 'DELETE') {
      const id = String(req.query.id || '');
      if (!id) return res.status(400).json({ error: 'id обязателен' });
      await prisma.category.delete({ where: { id } });
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Метод не поддерживается' });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
