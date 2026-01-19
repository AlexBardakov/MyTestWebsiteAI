// pages/api/products/availability.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';

/**
 * POST /api/products/availability
 * Body: { ids: string[] }
 * Returns: [{ id, unit, remainder, priceRub, isActive }]
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids must be a non-empty array' });
    }
    const rows = await prisma.product.findMany({
      where: { id: { in: ids.map(String) } },
      select: { id: true, unit: true, remainder: true, priceRub: true, isActive: true },
    });
    return res.status(200).json(rows);
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
