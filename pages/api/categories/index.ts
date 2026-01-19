// pages/api/categories/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const items = await prisma.category.findMany({
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        isActive: true,
        displayOrder: true,
        isMold: true,
      },
    });
    return res.status(200).json(items);
  }

  // дальше — только админ
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  if (req.method === 'POST') {
    const { name, isActive, displayOrder, isMold } = req.body || {};
    const trimmedName = String(name || '').trim();
    if (!trimmedName) {
      return res.status(400).json({ error: 'name is required' });
    }

    const displayOrderNum =
      displayOrder !== undefined && displayOrder !== null
        ? Number(displayOrder) || 0
        : 0;

    const created = await prisma.category.create({
      data: {
        name: trimmedName,
        isActive: isActive === undefined ? true : !!isActive,
        isMold: !!isMold,
        displayOrder: displayOrderNum,
      },
      select: {
        id: true,
        name: true,
        isActive: true,
        displayOrder: true,
        isMold: true,
      },
    });

    return res.status(201).json(created);
  }

  if (req.method === 'PUT') {
    const id = String(req.query.id || '');
    if (!id) return res.status(400).json({ error: 'id is required' });

    const { name, isActive, displayOrder, isMold } = req.body || {};

    const data: any = {};
    if (name !== undefined) {
      const trimmedName = String(name || '').trim();
      data.name = trimmedName || null;
    }
    if (isActive !== undefined) data.isActive = !!isActive;
    if (isMold !== undefined) data.isMold = !!isMold;
    if (displayOrder !== undefined && displayOrder !== null) {
      data.displayOrder = Number(displayOrder) || 0;
    }

    try {
      const updated = await prisma.category.update({
        where: { id },
        data,
        select: {
          id: true,
          name: true,
          isActive: true,
          displayOrder: true,
          isMold: true,
        },
      });

      return res.status(200).json(updated);
    } catch (e: any) {
      return res
        .status(500)
        .json({ error: e?.message || 'Unable to update category' });
    }
  }

  if (req.method === 'DELETE') {
    const id = String(req.query.id || '');
    if (!id) return res.status(400).json({ error: 'id is required' });

    await prisma.category.delete({ where: { id } });
    return res.status(204).end();
  }

  res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
  return res.status(405).json({ error: 'Method not allowed' });
}
