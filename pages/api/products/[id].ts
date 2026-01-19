// pages/api/products/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';

function pickProductData(body: any) {
  const {
    name, categoryId, priceRub, unit,
    remainder, description, imageUrl, article, sigmaName,
    isActive, displayOrder, avgPackWeightGrams,
  } = body || {};

  const data: any = {};
  if (typeof name === 'string') data.name = name;
  if (typeof categoryId === 'string') data.categoryId = categoryId;
  if (typeof priceRub === 'number') data.priceRub = priceRub;
  if (typeof unit === 'string') data.unit = unit;
  if (typeof remainder === 'number') data.remainder = Math.max(0, Math.round(remainder));
  if (typeof description === 'string') data.description = description;
  if (typeof imageUrl === 'string') data.imageUrl = imageUrl;
  if (typeof article === 'string') data.article = article;
  if (typeof sigmaName === 'string') data.sigmaName = sigmaName;
  if (typeof displayOrder === 'number') data.displayOrder = displayOrder;
  if (typeof isActive === 'boolean') data.isActive = isActive;

  if (unit === 'kg') {
    if (typeof avgPackWeightGrams === 'number') data.avgPackWeightGrams = Math.max(0, Math.round(avgPackWeightGrams));
  } else if (typeof unit === 'string') {
    data.avgPackWeightGrams = 0;
  }

  return data;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const id = String(req.query.id || '');
  if (!id) return res.status(400).json({ error: 'id обязателен' });

  try {
    if (req.method === 'GET') {
      const item = await prisma.product.findUnique({ where: { id } });
      if (!item) return res.status(404).json({ error: 'Товар не найден' });
      return res.status(200).json(item);
    }

    if (req.method === 'PATCH' || req.method === 'PUT' || req.method === 'POST') {
      const patch = pickProductData(req.body);
      if (!Object.keys(patch).length) return res.status(400).json({ error: 'Нет данных для обновления' });
      const saved = await prisma.product.update({ where: { id }, data: patch });
      return res.status(200).json(saved);
    }

    if (req.method === 'DELETE') {
      await prisma.product.delete({ where: { id } });
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Метод не поддерживается' });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
