// pages/api/admin/products/bulk.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin, getAdminPrincipal } from '../../../../lib/isAdmin';
import { audit } from '../../../../lib/adminAudit';

type BulkBody = {
  ids?: string[];
  filter?: { categoryId?: string | null; q?: string; isActive?: boolean };
  set?: { isActive?: boolean; categoryId?: string | null };
  inc?: { priceRub?: number; remainder?: number };
  mul?: { priceRub?: number }; // коэффициент, например 1.1
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body: BulkBody = req.body || {};
  const ids = Array.isArray(body.ids) && body.ids.length ? body.ids.map(String) : null;

  // Подберём целевой набор товаров
  const where: any = {};
  if (ids) where.id = { in: ids };
  if (body.filter?.categoryId !== undefined) where.categoryId = body.filter.categoryId ? String(body.filter.categoryId) : null;
  if (body.filter?.isActive !== undefined) where.isActive = !!body.filter.isActive;
  if (body.filter?.q) {
    const q = String(body.filter.q).trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { article: { contains: q, mode: 'insensitive' } },
      { sigmaName: { contains: q, mode: 'insensitive' } },
    ];
  }

  const targets = await prisma.product.findMany({
    where,
    select: { id: true, priceRub: true, remainder: true, categoryId: true, isActive: true },
    take: 2000,
  });
  if (!targets.length) return res.status(404).json({ error: 'No products matched the filter' });

  const setOps = body.set ?? {};
  const incOps = body.inc ?? {};
  const mulOps = body.mul ?? {};

  // Если есть mul.priceRub — обновляем штучно (updateMany не умеет price * k)
  const perItem = mulOps.priceRub !== undefined;

  let updated = 0;

  await prisma.$transaction(async (tx) => {
    if (!perItem) {
      // Можно одним updateMany
      const data: any = {};
      if (setOps.isActive !== undefined) data.isActive = !!setOps.isActive;
      if (setOps.categoryId !== undefined) data.categoryId = setOps.categoryId ? String(setOps.categoryId) : null;
      if (incOps.priceRub !== undefined) data.priceRub = { increment: Math.trunc(incOps.priceRub || 0) };
      if (incOps.remainder !== undefined) data.remainder = { increment: Math.trunc(incOps.remainder || 0) };

      if (Object.keys(data).length === 0) return; // нечего менять

      const resMany = await tx.product.updateMany({ where: { id: { in: targets.map(t => t.id) } }, data });
      updated = resMany.count;
    } else {
      for (const t of targets) {
        let price = Math.max(0, Math.round(Number(t.priceRub || 0)));
        if (incOps.priceRub !== undefined) price += Math.trunc(incOps.priceRub || 0);
        if (mulOps.priceRub !== undefined) price = Math.max(0, Math.round(price * Number(mulOps.priceRub)));

        const patch: any = { priceRub: price };
        if (setOps.isActive !== undefined) patch.isActive = !!setOps.isActive;
        if (setOps.categoryId !== undefined) patch.categoryId = setOps.categoryId ? String(setOps.categoryId) : null;
        if (incOps.remainder !== undefined) {
          const r = Math.max(0, Math.trunc(Number(t.remainder || 0) + Number(incOps.remainder || 0)));
          patch.remainder = r;
        }

        await tx.product.update({ where: { id: t.id }, data: patch });
        updated++;
      }
    }
  });

  const admin = await getAdminPrincipal(req, res);
  await audit(admin!.id, 'product.bulk_update', 'product', null, {
    selection: { ids: ids ?? null, filter: body.filter ?? null, matched: targets.length },
    ops: { set: setOps, inc: incOps, mul: mulOps },
    updated,
  }, {
    ip: req.socket?.remoteAddress ?? null,
    ua: (req.headers['user-agent'] as string) || null,
  });

  return res.status(200).json({ ok: true, updated, matched: targets.length });
}
