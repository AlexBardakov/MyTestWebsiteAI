// pages/api/recipes/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const id = String(req.query.id || '');
  if (!id) return res.status(400).json({ error: 'id is required' });

  if (req.method === 'GET') {
    try {
      const recipe = await prisma.recipe.findUnique({
        where: { id },
        include: {
          category: true,
          recipeProducts: {
            include: {
              product: true,
            },
          },
        },
      });

      if (!recipe) {
        return res.status(404).json({ error: 'Recipe not found' });
      }

      const products = recipe.recipeProducts.map((rp) => rp.product);
      const linkedProductIds = products.map((p) => p.id);

      const relatedRecipes =
        linkedProductIds.length > 0
          ? await prisma.recipe.findMany({
              where: {
                id: { not: recipe.id },
                isActive: true,
                recipeProducts: {
                  some: {
                    productId: { in: linkedProductIds },
                  },
                },
              },
              select: {
                id: true,
                title: true,
                shortDescription: true,
                previewImageUrl: true,
                coverUrl: true,
                categoryId: true,
              },
              take: 6,
            })
          : [];

      return res.status(200).json({
        ok: true,
        recipe: {
          ...recipe,
          products,
        },
        relatedRecipes,
      });
    } catch (e: any) {
      console.error(e);
      return res
        .status(500)
        .json({ ok: false, error: e?.message || 'Internal server error' });
    }
  }

  if (req.method === 'PATCH') {
    try {
      if (!(await isAdmin(req, res))) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const existing = await prisma.recipe.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ error: 'Recipe not found' });
      }

      const {
        title,
        shortDescription,
        content,
        previewImageUrl,
        coverUrl,
        mediaNote,
        ingredientsText,
        categoryId,
        isActive,
        productIds,
      } = req.body || {};

      const data: any = {};

      if (typeof title === 'string') {
        if (!title.trim()) {
          return res.status(400).json({ error: 'title must not be empty' });
        }
        data.title = title.trim();
      }

      if (shortDescription !== undefined) {
        data.shortDescription =
          typeof shortDescription === 'string' && shortDescription.trim()
            ? shortDescription.trim()
            : null;
      }

      if (previewImageUrl !== undefined) {
        data.previewImageUrl =
          typeof previewImageUrl === 'string' && previewImageUrl.trim()
            ? previewImageUrl.trim()
            : null;
      }

      if (coverUrl !== undefined) {
        data.coverUrl =
          typeof coverUrl === 'string' && coverUrl.trim()
            ? coverUrl.trim()
            : null;
      }

      if (mediaNote !== undefined) {
        data.mediaNote =
          typeof mediaNote === 'string' && mediaNote.trim()
            ? mediaNote.trim()
            : null;
      }

      if (ingredientsText !== undefined) {
        data.ingredientsText =
          typeof ingredientsText === 'string' && ingredientsText.trim()
            ? ingredientsText.trim()
            : null;
      }

      if (content !== undefined) {
        data.content =
          typeof content === 'string' && content.trim()
            ? content.trim()
            : null;
      }

      if (categoryId !== undefined) {
        data.categoryId =
          typeof categoryId === 'string' && categoryId.trim()
            ? categoryId
            : null;
      }

      if (typeof isActive === 'boolean') {
        data.isActive = isActive;
      }

      const updateOps: any = { data, where: { id } };

      if (Array.isArray(productIds)) {
        updateOps.data.recipeProducts = {
          deleteMany: { recipeId: id },
          create: productIds.map((pid: string) => ({
            productId: String(pid),
          })),
        };
      }

      const updated = await prisma.recipe.update(updateOps);

      return res.status(200).json({ ok: true, recipe: updated });
    } catch (e: any) {
      console.error(e);
      return res
        .status(500)
        .json({ ok: false, error: e?.message || 'Internal server error' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      if (!(await isAdmin(req, res))) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      await prisma.recipeProduct.deleteMany({ where: { recipeId: id } });
      await prisma.recipe.delete({ where: { id } });

      return res.status(204).end();
    } catch (e: any) {
      console.error(e);
      return res
        .status(500)
        .json({ ok: false, error: e?.message || 'Internal server error' });
    }
  }

  res.setHeader('Allow', ['GET', 'PATCH', 'DELETE']);
  return res.status(405).json({ error: 'Method not allowed' });
}
