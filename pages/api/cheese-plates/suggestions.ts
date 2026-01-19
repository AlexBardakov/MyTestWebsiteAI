// pages/api/cheese-plates/suggestions.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { buildSuggestions } from '../../../lib/cheesePlateBuilder';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const countParam = req.query.count;
    const count =
      typeof countParam === 'string'
        ? Number(countParam)
        : Array.isArray(countParam)
        ? Number(countParam[0])
        : 4;

    const suggestions = await buildSuggestions(count);

    return res.status(200).json({ ok: true, suggestions });
  } catch (e: any) {
    console.error(e);
    return res
      .status(500)
      .json({ ok: false, error: e?.message || 'Internal server error' });
  }
}
