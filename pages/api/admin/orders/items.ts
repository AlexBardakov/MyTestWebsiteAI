// pages/api/admin/orders/items.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin } from '../../../../lib/isAdmin';

function isGramUnit(u?: string | null) {
  const s = (u || '').trim().toLowerCase();
  return s === 'g' || s === 'gram' || s === 'grams' || s === 'г' || s === 'гр' || s === 'гр.';
}

async function recalcOrderTotals(orderId: string) {
  const items = await prisma.orderItem.findMany({
    where: { orderId },
    select: { lineTotalRub: true, priceRub: true, quantity: true, unit: true },
  });

  // Если где-то нет lineTotalRub, пересчитаем на лету
  let sum = 0;
  for (const it of items) {
    if (typeof it.lineTotalRub === 'number') {
      sum += it.lineTotalRub || 0;
    } else {
      const price = Number(it.priceRub || 0);
      const qty = Number(it.quantity || 0);
      const line = isGramUnit(it.unit) ? Math.round(price * (qty / 1000)) : Math.round(price * qty);
      sum += Math.max(0, line);
    }
  }

  await prisma.order.update({
    where: { id: orderId },
    data: { totalRub: sum },
  });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  if (req.method === 'POST') {
    const { orderId, productId, quantity } = req.body || {};
    if (!orderId || !productId) return res.status(400).json({ error: 'orderId and productId required' });

    const qty = Math.max(0, Math.floor(Number(quantity || 0)));
    if (!qty) return res.status(400).json({ error: 'quantity must be > 0' });

    const product = await prisma.product.findUnique({
      where: { id: String(productId) },
      select: { id: true, name: true, unit: true, priceRub: true },
    });
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const unit = product.unit || 'pcs';
    const price = Math.max(0, Math.floor(Number(product.priceRub || 0)));

    const line = isGramUnit(unit)
      ? Math.max(0, Math.round(price * (qty / 1000)))
      : Math.max(0, Math.round(price * qty));

    await prisma.orderItem.create({
      data: {
        orderId: String(orderId),
        productId: product.id,
        productName: product.name,
        unit,
        quantity: qty,
        priceRub: price,
        lineTotalRub: line,
      },
    });

    await recalcOrderTotals(String(orderId));

    const order = await prisma.order.findUnique({
      where: { id: String(orderId) },
      include: { customer: true, items: { include: { product: true }, orderBy: { createdAt: 'asc' } } },
    });
    return res.status(200).json(order);
  }

  if (req.method === 'PUT') {
    const { orderId, itemId, quantity, priceRub } = req.body || {};
    if (!orderId || !itemId) return res.status(400).json({ error: 'orderId and itemId required' });

    const item = await prisma.orderItem.findUnique({
      where: { id: String(itemId) },
      select: { unit: true, priceRub: true, quantity: true },
    });
    if (!item) return res.status(404).json({ error: 'Item not found' });

    const unit = item.unit || 'pcs';
    const nextPrice = (priceRub !== undefined) ? Math.max(0, Math.floor(Number(priceRub || 0))) : Math.max(0, Math.floor(Number(item.priceRub || 0)));
    const nextQty   = (quantity !== undefined) ? Math.max(0, Math.floor(Number(quantity || 0)))   : Math.max(0, Math.floor(Number(item.quantity || 0)));

    const nextLine = isGramUnit(unit)
      ? Math.max(0, Math.round(nextPrice * (nextQty / 1000)))
      : Math.max(0, Math.round(nextPrice * nextQty));

    await prisma.orderItem.update({
      where: { id: String(itemId) },
      data: {
        priceRub: nextPrice,
        quantity: nextQty,
        lineTotalRub: nextLine,
      },
    });

    await recalcOrderTotals(String(orderId));

    const order = await prisma.order.findUnique({
      where: { id: String(orderId) },
      include: { customer: true, items: { include: { product: true }, orderBy: { createdAt: 'asc' } } },
    });
    return res.status(200).json(order);
  }

  if (req.method === 'DELETE') {
    const { orderId, itemId } = req.body || {};
    if (!orderId || !itemId) return res.status(400).json({ error: 'orderId and itemId required' });

    await prisma.orderItem.delete({ where: { id: String(itemId) } });
    await recalcOrderTotals(String(orderId));

    const order = await prisma.order.findUnique({
      where: { id: String(orderId) },
      include: { customer: true, items: { include: { product: true }, orderBy: { createdAt: 'asc' } } },
    });
    return res.status(200).json(order);
  }

  res.setHeader('Allow', ['POST', 'PUT', 'DELETE']);
  return res.status(405).json({ error: 'Method not allowed' });
}
