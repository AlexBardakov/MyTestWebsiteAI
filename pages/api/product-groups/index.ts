// pages/api/product-groups/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

function parseBooleanParam(val: any): boolean {
  if (val === true || val === false) return !!val;
  if (val === undefined || val === null) return false;
  const s = String(val).trim().toLowerCase();
  if (!s) return false;
  return /^(1|true|yes|on)$/i.test(s);
}

function sanitizeSlug(slug?: string | null): string | null {
  if (!slug) return null;
  const s = slug
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return s || null;
}

function clampPercent(n: any): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  if (v < 0) return 0;
  if (v > 100) return 100;
  return Math.round(v);
}

function clampDisplayOrder(n: any): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.round(v);
}

/**
 * Проверка, что сумма basePercent по всем группам, использующимся в конструкторе, не превышает 100.
 * existingGroupId:
 *  - null  => создаём новую группу
 *  - id    => обновляем существующую, её процент берём из newBasePercent
 */
async function ensureBasePercentLimit(
  existingGroupId: string | null,
  newUseInConstructor: boolean,
  newBasePercent: number,
) {
  if (!newUseInConstructor) return;

  const groups = await prisma.productGroup.findMany({
    where: { useInConstructor: true },
    select: { id: true, basePercent: true },
  });

  let total = newBasePercent;

  for (const g of groups) {
    if (existingGroupId && g.id === existingGroupId) continue;
    total += g.basePercent || 0;
  }

  if (total > 100) {
    throw new Error(
      'Сумма basePercent для всех рекомендационных групп, используемых в конструкторе, не должна превышать 100%',
    );
  }
}

function serializeGroup(g: any, includeProducts: boolean): any {
  const base = {
    id: g.id as string,
    name: g.name as string,
    slug: (g.slug || null) as string | null,
    isPublic: !!g.isPublic,
    useInConstructor: !!g.useInConstructor,
    basePercent: g.basePercent || 0,
    displayOrder: g.displayOrder || 0,
  };
  if (includeProducts) {
    const productIds =
      Array.isArray(g.products) && g.products.length
        ? g.products.map((pg: any) => pg.productId)
        : [];
    return { ...base, productIds };
  }
  return base;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // ---------- GET ----------
  if (req.method === 'GET') {
    const includeProducts = parseBooleanParam(req.query.includeProducts);
    const onlyPublic = parseBooleanParam(req.query.onlyPublic);
    const forConstructor = parseBooleanParam(req.query.forConstructor);

    const where: any = {};
    if (onlyPublic) where.isPublic = true;
    if (forConstructor) where.useInConstructor = true;

    const groups = await prisma.productGroup.findMany({
      where,
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      include: includeProducts ? { products: true } : undefined,
    });

    const payload = groups.map((g) => serializeGroup(g, includeProducts));
    return res.status(200).json(payload);
  }

  // дальше — только админ
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  // ---------- POST (create) ----------
  if (req.method === 'POST') {
    const { name, slug, isPublic, useInConstructor, basePercent, displayOrder, productIds } =
      req.body || {};

    const trimmedName = String(name || '').trim();
    if (!trimmedName) {
      return res.status(400).json({ error: 'name is required' });
    }

    const useInConstructorBool = parseBooleanParam(useInConstructor);
    const basePercentNum = clampPercent(basePercent);
    const displayOrderNum = clampDisplayOrder(displayOrder);
    const slugNorm = sanitizeSlug(slug || null);

    const ids: string[] = Array.isArray(productIds)
      ? Array.from(
          new Set(
            (productIds as any[])
              .map((id) => String(id || '').trim())
              .filter((id) => !!id),
          ),
        )
      : [];

    try {
      await ensureBasePercentLimit(null, useInConstructorBool, basePercentNum);

      const created = await prisma.productGroup.create({
        data: {
          name: trimmedName,
          slug: slugNorm,
          isPublic: parseBooleanParam(isPublic),
          useInConstructor: useInConstructorBool,
          basePercent: basePercentNum,
          displayOrder: displayOrderNum,
        },
      });

      if (ids.length) {
        await prisma.productOnGroup.createMany({
          data: ids.map((productId) => ({
            groupId: created.id,
            productId,
          })),
        });
      }

      const withProducts = await prisma.productGroup.findUnique({
        where: { id: created.id },
        include: { products: true },
      });

      if (!withProducts) {
        return res.status(500).json({ error: 'Group not found after creation' });
      }

      return res.status(201).json(serializeGroup(withProducts, true));
    } catch (e: any) {
      console.error(e);
      return res
        .status(400)
        .json({ error: e?.message || 'Unable to create product group' });
    }
  }

  // ---------- PUT (update) ----------
  if (req.method === 'PUT') {
    const id = String(req.query.id || '');
    if (!id) return res.status(400).json({ error: 'id is required' });

    const { name, slug, isPublic, useInConstructor, basePercent, displayOrder, productIds } =
      req.body || {};

    const data: any = {};
    if (name !== undefined) {
      const trimmedName = String(name || '').trim();
      data.name = trimmedName || null;
    }
    if (slug !== undefined) {
      data.slug = sanitizeSlug(slug || null);
    }
    if (isPublic !== undefined) {
      data.isPublic = parseBooleanParam(isPublic);
    }

    let useInConstructorBool: boolean | undefined;
    if (useInConstructor !== undefined) {
      useInConstructorBool = parseBooleanParam(useInConstructor);
      data.useInConstructor = useInConstructorBool;
    }

    let basePercentNum: number | undefined;
    if (basePercent !== undefined) {
      basePercentNum = clampPercent(basePercent);
      data.basePercent = basePercentNum;
    }

    if (displayOrder !== undefined) {
      data.displayOrder = clampDisplayOrder(displayOrder);
    }

    try {
      if (useInConstructorBool !== undefined || basePercentNum !== undefined) {
        const current = await prisma.productGroup.findUnique({
          where: { id },
          select: { useInConstructor: true, basePercent: true },
        });
        if (!current) return res.status(404).json({ error: 'Group not found' });

        const finalUseInConstructor =
          useInConstructorBool !== undefined ? useInConstructorBool : current.useInConstructor;
        const finalBasePercent =
          basePercentNum !== undefined ? basePercentNum : current.basePercent || 0;

        await ensureBasePercentLimit(id, finalUseInConstructor, finalBasePercent);
      }

      const updated = await prisma.productGroup.update({
        where: { id },
        data,
        include: { products: true },
      });

      if (Array.isArray(productIds)) {
        const ids: string[] = Array.from(
          new Set(
            (productIds as any[])
              .map((pid) => String(pid || '').trim())
              .filter((pid) => !!pid),
          ),
        );

        await prisma.productOnGroup.deleteMany({ where: { groupId: id } });

        if (ids.length) {
          await prisma.productOnGroup.createMany({
            data: ids.map((productId) => ({ groupId: id, productId })),
          });
        }

        const withProducts = await prisma.productGroup.findUnique({
          where: { id },
          include: { products: true },
        });

        if (!withProducts) {
          return res.status(404).json({ error: 'Group not found after update' });
        }

        return res.status(200).json(serializeGroup(withProducts, true));
      }

      return res.status(200).json(serializeGroup(updated, true));
    } catch (e: any) {
      console.error(e);
      return res
        .status(400)
        .json({ error: e?.message || 'Unable to update product group' });
    }
  }

  // ---------- DELETE ----------
  if (req.method === 'DELETE') {
    const id = String(req.query.id || '');
    if (!id) return res.status(400).json({ error: 'id is required' });

    try {
      await prisma.productOnGroup.deleteMany({ where: { groupId: id } });
      await prisma.productGroup.delete({ where: { id } });
      return res.status(204).end();
    } catch (e: any) {
      console.error(e);
      return res
        .status(400)
        .json({ error: e?.message || 'Unable to delete product group' });
    }
  }

  res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
  return res.status(405).json({ error: 'Method not allowed' });
}
