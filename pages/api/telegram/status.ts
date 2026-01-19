// pages/api/telegram/status.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { getCustomerFromReq } from '../../../lib/customerAuth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const me = await getCustomerFromReq(req as any);
  if (!me) return res.status(401).json({ error: 'Unauthorized' });

  // Считаем "подключён" = есть запись получателя с allowOrders=true
  const rec = await prisma.telegramRecipient.findFirst({
    where: { customerId: me.id, allowOrders: true },
    select: { chatId: true, username: true, allowOrders: true },
  });

  return res.status(200).json({
    connected: !!rec && !!rec.allowOrders && !!rec.chatId,
    chatId: rec?.chatId ?? null,
    username: rec?.username ?? null,
    allowOrders: rec?.allowOrders ?? false,
  });
}
