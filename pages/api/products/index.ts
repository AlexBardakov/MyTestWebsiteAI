// pages/api/products/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    const q = String(req.query.q || '').trim();
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : null;

    const where: any = {};
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { article: { contains: q, mode: 'insensitive' } },
        { sigmaName: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (categoryId) where.categoryId = categoryId;

    const items = await prisma.product.findMany({
      where,
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true, name: true, article: true, sigmaName: true,
        unit: true, remainder: true, priceRub: true,
        isActive: true, displayOrder: true, categoryId: true,
        avgPackWeightGrams: true, description: true, imageUrl: true, // ← добавили imageUrl
      },
      take: 500,
    });
    return res.status(200).json(items);
  }

  // дальше — только админ
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  if (req.method === 'POST') {
    const {
      name, categoryId, unit, priceRub, remainder,
      isActive, displayOrder, article, sigmaName,
      avgPackWeightGrams, description, imageUrl,
    } = (req.body || {}) as any;

    if (!name || !categoryId) return res.status(400).json({ error: 'name and categoryId are required' });

    // берём «следующий» displayOrder в рамках категории
    const last = await prisma.product.findFirst({
      where: { categoryId: String(categoryId) },
      orderBy: { displayOrder: 'desc' },
      select: { displayOrder: true },
    });

    const created = await prisma.product.create({
      data: {
        name: String(name).trim(),
        categoryId: String(categoryId),
        unit: unit ? String(unit) : 'pcs',
        priceRub: Math.max(0, Math.round(Number(priceRub || 0))),
        remainder: Math.max(0, Math.round(Number(remainder || 0))),
        isActive: isActive === undefined ? true : !!isActive,
        displayOrder: (last?.displayOrder || 0) + 10,
        article: article ? String(article).trim() : null,
        sigmaName: sigmaName ? String(sigmaName).trim() : null,
        avgPackWeightGrams: unit === 'kg'
          ? (typeof avgPackWeightGrams === 'number' ? Math.max(0, Math.round(avgPackWeightGrams)) : null)
          : 0,
        description: description ? String(description) : null,
        imageUrl: typeof imageUrl === 'string' ? imageUrl : null, // ← сохраняем imageUrl
      },
      select: {
        id: true, name: true, article: true, sigmaName: true,
        unit: true, remainder: true, priceRub: true,
        isActive: true, displayOrder: true, categoryId: true,
        avgPackWeightGrams: true, description: true, imageUrl: true, // ← и возвращаем его
      },
    });
    return res.status(201).json(created);
  }

  if (req.method === 'PUT' || req.method === 'PATCH') {
    const id = String(req.query.id || '');
    if (!id) return res.status(400).json({ error: 'id is required' });

    const {
      name, categoryId, unit, priceRub, remainder,
      isActive, displayOrder, article, sigmaName,
      avgPackWeightGrams, description, imageUrl,
    } = (req.body || {}) as any;

    const data: any = {};
    if (name !== undefined) data.name = String(name).trim();
    if (categoryId !== undefined) data.categoryId = String(categoryId);
    if (unit !== undefined) data.unit = String(unit);
    if (priceRub !== undefined) data.priceRub = Math.max(0, Math.round(Number(priceRub || 0)));
    if (remainder !== undefined) data.remainder = Math.max(0, Math.round(Number(remainder || 0)));
    if (isActive !== undefined) data.isActive = !!isActive;
    if (displayOrder !== undefined) data.displayOrder = Number(displayOrder) || 0;
    if (article !== undefined) data.article = article ? String(article).trim() : null;
    if (sigmaName !== undefined) data.sigmaName = sigmaName ? String(sigmaName).trim() : null;
    if (description !== undefined) data.description = description ? String(description) : null;
    if (imageUrl !== undefined) data.imageUrl = imageUrl ? String(imageUrl) : null; // ← позволяем очищать (null) и задавать

    // логика среднего веса в зависимости от unit
    if (unit === 'kg') {
      if (avgPackWeightGrams !== undefined) {
        data.avgPackWeightGrams = Math.max(0, Math.round(Number(avgPackWeightGrams || 0)));
      }
    } else if (unit !== undefined) {
      data.avgPackWeightGrams = 0;
    }

    const updated = await prisma.product.update({
      where: { id },
      data,
      select: {
        id: true, name: true, article: true, sigmaName: true,
        unit: true, remainder: true, priceRub: true,
        isActive: true, displayOrder: true, categoryId: true,
        avgPackWeightGrams: true, description: true, imageUrl: true, // ← возвращаем imageUrl
      },
    });
    return res.status(200).json(updated);
  }

  if (req.method === 'DELETE') {
    const id = String(req.query.id || '');
    if (!id) return res.status(400).json({ error: 'id is required' });
    await prisma.product.delete({ where: { id } });
    return res.status(204).end();
  }

  res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
  return res.status(405).json({ error: 'Method not allowed' });
}
