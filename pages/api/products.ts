// pages/api/products.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../lib/prisma';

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

  // ✅ Сохраняем URL картинки, если пришла строка
  if (typeof imageUrl === 'string') data.imageUrl = imageUrl.trim();

  // ✅ Явное удаление картинки (очистка поля), если фронт прислал null
  if (imageUrl === null) data.imageUrl = null;

  if (typeof article === 'string') data.article = article;
  if (typeof sigmaName === 'string') data.sigmaName = sigmaName;
  if (typeof displayOrder === 'number') data.displayOrder = displayOrder;
  if (typeof isActive === 'boolean') data.isActive = isActive;

  if (unit === 'kg') {
    if (typeof avgPackWeightGrams === 'number') {
      data.avgPackWeightGrams = Math.max(0, Math.round(avgPackWeightGrams));
    }
  } else if (typeof unit === 'string') {
    // для pcs — сбрасываем средний вес
    data.avgPackWeightGrams = 0;
  }

  return data;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const id = typeof req.query.id === 'string' ? req.query.id : '';

    if (req.method === 'GET') {
      const items = await prisma.product.findMany({ orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }] });
      return res.status(200).json(items);
    }

    // UPDATE через ?id= поддерживаем для POST/PUT/PATCH
    if ((req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') && id) {
      const patch = pickProductData(req.body);
      if (!Object.keys(patch).length) return res.status(400).json({ error: 'Нет данных для обновления' });
      const saved = await prisma.product.update({ where: { id }, data: patch });
      return res.status(200).json(saved);
    }

    if (req.method === 'POST') {
      // CREATE
      const data = pickProductData(req.body);
      if (!data.name || !data.categoryId || !data.unit || typeof data.priceRub !== 'number') {
        return res.status(400).json({ error: 'name, categoryId, unit и priceRub обязательны' });
      }
      const saved = await prisma.product.create({ data });
      return res.status(201).json(saved);
    }

    if (req.method === 'DELETE') {
      if (!id) return res.status(400).json({ error: 'id обязателен' });
      await prisma.product.delete({ where: { id } });
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Метод не поддерживается' });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
