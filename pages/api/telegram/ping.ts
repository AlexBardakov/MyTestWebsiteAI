// pages/api/telegram/ping.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { getCustomerFromReq } from '../../../lib/customerAuth';
import { tgSendMessage } from '../../../lib/telegram';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const me = await getCustomerFromReq(req as any);
  if (!me) return res.status(401).json({ error: 'Unauthorized' });

  const rec = await prisma.telegramRecipient.findFirst({
    where: { customerId: me.id, allowOrders: true },
    select: { chatId: true },
  });

  if (!rec?.chatId) {
    return res.status(404).json({ error: 'Telegram не подключён к вашему аккаунту' });
  }

  await tgSendMessage(rec.chatId, '🔔 Проверка подключения: уведомления работают. Если вы видите это сообщение, всё ок ✅');
  return res.status(200).json({ ok: true });
}
