// pages/api/recipes/index.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { isAdmin } from '../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const admin = await isAdmin(req, res);
      const includeAll =
        admin &&
        String(req.query.includeAll || '')
          .toLowerCase()
          .match(/^(1|true|yes)$/) !== null;

      const categories = await prisma.recipeCategory.findMany({
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      });

      const recipes = await prisma.recipe.findMany({
        where: includeAll ? {} : { isActive: true },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          shortDescription: true,
          previewImageUrl: true,
          coverUrl: true,
          categoryId: true,
          isActive: true,
          createdAt: true,
        },
      });

      return res.status(200).json({
        ok: true,
        categories,
        recipes,
      });
    } catch (e: any) {
      console.error(e);
      return res
        .status(500)
        .json({ ok: false, error: e?.message || 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      if (!(await isAdmin(req, res))) {
        return res.status(403).json({ error: 'Forbidden' });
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

      if (!title || typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'title is required' });
      }

      const recipe = await prisma.recipe.create({
        data: {
          title: title.trim(),
          shortDescription:
            typeof shortDescription === 'string' && shortDescription.trim()
              ? shortDescription.trim()
              : null,
          previewImageUrl:
            typeof previewImageUrl === 'string' && previewImageUrl.trim()
              ? previewImageUrl.trim()
              : null,
          coverUrl:
            typeof coverUrl === 'string' && coverUrl.trim()
              ? coverUrl.trim()
              : null,
          mediaNote:
            typeof mediaNote === 'string' && mediaNote.trim()
              ? mediaNote.trim()
              : null,
          ingredientsText:
            typeof ingredientsText === 'string' && ingredientsText.trim()
              ? ingredientsText.trim()
              : null,
          content:
            typeof content === 'string' && content.trim()
              ? content.trim()
              : null,
          isActive: typeof isActive === 'boolean' ? isActive : true,
          categoryId:
            typeof categoryId === 'string' && categoryId.trim()
              ? categoryId
              : null,
          recipeProducts: {
            create:
              Array.isArray(productIds) && productIds.length
                ? productIds.map((pid: string) => ({
                    productId: String(pid),
                  }))
                : [],
          },
        },
        include: {
          recipeProducts: true,
        },
      });

      return res.status(201).json({ ok: true, recipe });
    } catch (e: any) {
      console.error(e);
      return res
        .status(500)
        .json({ ok: false, error: e?.message || 'Internal server error' });
    }
  }

  res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).json({ error: 'Method not allowed' });
}
