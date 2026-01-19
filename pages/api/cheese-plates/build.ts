// pages/api/cheese-plates/build.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { buildCheesePlate } from '../../../lib/cheesePlateBuilder';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { favoriteCategoryId, excludeMold, cheeseCount, targetPriceRub } = req.body || {};

    const plate = await buildCheesePlate({
      favoriteCategoryId: favoriteCategoryId ? String(favoriteCategoryId) : null,
      excludeMold: !!excludeMold,
      cheeseCount:
        typeof cheeseCount === 'number'
          ? cheeseCount
          : cheeseCount != null
          ? Number(cheeseCount)
          : null,
      targetPriceRub:
        typeof targetPriceRub === 'number'
          ? targetPriceRub
          : targetPriceRub != null
          ? Number(targetPriceRub)
          : null,
    });

    if (!plate) {
      return res.status(409).json({
        ok: false,
        error:
          'Не удалось подобрать сырную тарелку под заданные условия. Попробуйте ослабить ограничения или изменить цену.',
      });
    }

    return res.status(200).json({ ok: true, plate });
  } catch (e: any) {
    console.error(e);
    return res
      .status(500)
      .json({ ok: false, error: e?.message || 'Internal server error' });
  }
}
