// pages/api/telegram/process-reminders.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { processDueReminders } from '../../../lib/telegram';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Фронт дёргает GET (или HEAD) после сохранения заказа — разрешим оба.
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await processDueReminders();

    if (req.method === 'HEAD') return res.status(200).end();

    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('process-reminders error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
