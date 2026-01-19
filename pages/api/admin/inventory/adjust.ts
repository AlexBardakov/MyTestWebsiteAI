// pages/api/admin/inventory/adjust.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin, getAdminPrincipal } from '../../../../lib/isAdmin';
import { audit } from '../../../../lib/adminAudit';

type AdjustItem = { productId: string; delta: number; reason?: string; note?: string };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { items, allowNegative } = req.body || {};
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'items must be non-empty array' });

  const safeItems: AdjustItem[] = items
    .map((x: any) => ({
      productId: String(x?.productId || ''),
      delta: Number(x?.delta || 0),
      reason: x?.reason ? String(x.reason).slice(0, 64) : undefined,
      note: x?.note ? String(x.note).slice(0, 256) : undefined,
    }))
    .filter((x) => x.productId && Number.isFinite(x.delta) && x.delta !== 0);

  if (!safeItems.length) return res.status(400).json({ error: 'no valid items after normalization' });

  const products = await prisma.product.findMany({
    where: { id: { in: safeItems.map(i => i.productId) } },
    select: { id: true, name: true, remainder: true },
  });
  const byId = new Map(products.map(p => [p.id, p]));

  const admin = await getAdminPrincipal(req, res);

  const results: Array<{ productId: string; name: string; prev: number; delta: number; next: number; reason?: string; note?: string }> = [];

  await prisma.$transaction(async (tx) => {
    for (const it of safeItems) {
      const p = byId.get(it.productId);
      if (!p) continue;

      const prev = Math.max(0, Number(p.remainder || 0));
      let next = prev + Math.trunc(it.delta);
      if (!allowNegative) next = Math.max(0, next);

      await tx.product.update({
        where: { id: p.id },
        data: { remainder: next },
      });

      results.push({ productId: p.id, name: p.name, prev, delta: Math.trunc(it.delta), next, reason: it.reason, note: it.note });
    }
  });

  await audit(admin!.id, 'inventory.adjust', 'product', null, { items: results, allowNegative: !!allowNegative }, {
    ip: req.socket?.remoteAddress ?? null,
    ua: (req.headers['user-agent'] as string) || null,
  });

  return res.status(200).json({ ok: true, updated: results.length, results });
}
