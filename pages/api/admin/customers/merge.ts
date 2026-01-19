// pages/api/admin/customers/merge.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin, getAdminPrincipal } from '../../../../lib/isAdmin';
import { audit } from '../../../../lib/adminAudit';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { primaryId, secondaryId, prefer } = req.body || {};
  const a = String(primaryId || '');
  const b = String(secondaryId || '');

  if (!a || !b) return res.status(400).json({ error: 'primaryId and secondaryId are required' });
  if (a === b) return res.status(400).json({ error: 'IDs must be different' });

  const [primary, secondary] = await Promise.all([
    prisma.customer.findUnique({ where: { id: a } }),
    prisma.customer.findUnique({ where: { id: b } }),
  ]);
  if (!primary || !secondary) return res.status(404).json({ error: 'Customer not found' });

  let updatedPrimary: any = null;
  await prisma.$transaction(async (tx) => {
    // Переназначаем заказы
    await tx.order.updateMany({ where: { customerId: b }, data: { customerId: a } });

    // Правим поля primary по предпочтениям
    const patch: any = {};
    const pref = Object(prefer || {});

    // name
    if (pref.name === 'secondary' && secondary.name && secondary.name !== primary.name) patch.name = secondary.name;

    // email
    if (pref.email === 'secondary' && secondary.email && secondary.email !== primary.email) patch.email = secondary.email;

    // phone
    if (pref.phone === 'secondary' && secondary.phone && secondary.phone !== primary.phone) patch.phone = secondary.phone;

    // discountPercent — возьмём max, если указано
    if (pref.discountPercent === 'max') {
      const aDisc = Number((primary as any).discountPercent || 0);
      const bDisc = Number((secondary as any).discountPercent || 0);
      const m = Math.max(aDisc, bDisc);
      if (m !== aDisc) patch.discountPercent = m;
    } else if (pref.discountPercent === 'secondary') {
      const bDisc = Number((secondary as any).discountPercent || 0);
      if (bDisc !== Number((primary as any).discountPercent || 0)) patch.discountPercent = bDisc;
    }

    if (Object.keys(patch).length) {
      updatedPrimary = await tx.customer.update({ where: { id: a }, data: patch });
    } else {
      updatedPrimary = primary;
    }

    // Удаляем secondary
    await tx.customer.delete({ where: { id: b } });
  });

  const admin = await getAdminPrincipal(req, res);
  await audit(admin!.id, 'customer.merge', 'customer', a, { secondaryId: b, prefer: prefer || null }, {
    ip: req.socket?.remoteAddress ?? null,
    ua: (req.headers['user-agent'] as string) || null,
  });

  return res.status(200).json({ ok: true, primary: updatedPrimary });
}
