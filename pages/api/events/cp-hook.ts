// pages/api/events/cp-hook.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { verifyWebhookBase64 } from '../../../lib/cloudpayments';

// Нужен сырой body для проверки подписи
export const config = { api: { bodyParser: false } };

function readRawBody(req: NextApiRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    // @ts-ignore — Node stream есть, типы у NextApiRequest этого не отражают
    req.on('data', (chunk) => (data += chunk));
    // @ts-ignore
    req.on('end', () => resolve(data));
    // @ts-ignore
    req.on('error', reject);
  });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const raw = await readRawBody(req);
    const sig = (req.headers['x-content-hmac'] || req.headers['content-hmac']) as string | string[] | undefined;
    const okSig = verifyWebhookBase64(raw, Array.isArray(sig) ? sig[0] : sig || null);

    if (!okSig) {
      // CloudPayments ожидает JSON с code
      return res.status(200).json({ code: 13 }); // неверная подпись
    }

    let payload: any = {};
    try {
      payload = JSON.parse(raw);
    } catch {}

    const type = String(payload?.event || '').toLowerCase(); // pay, confirm, fail, cancel, refund, check
    const invoiceId =
      payload?.InvoiceId ||
      payload?.invoiceId ||
      payload?.Model?.InvoiceId ||
      payload?.Model?.invoiceId ||
      payload?.bookingId;

    if (!invoiceId) {
      return res.status(200).json({ code: 0 });
    }

    const booking = await prisma.eventBooking.findUnique({ where: { id: String(invoiceId) } });
    if (!booking) {
      return res.status(200).json({ code: 0 });
    }

    if (type === 'pay' || type === 'confirm') {
      await prisma.$transaction(async (tx) => {
        const current = await tx.eventBooking.findUnique({ where: { id: booking.id } });
        if (!current) return;
        if (current.status === 'paid') return; // идемпотентность

        await tx.eventBooking.update({
          where: { id: current.id },
          data: { status: 'paid', paidAt: new Date(), paymentLink: null },
        });

        const ev = await tx.event.findUnique({ where: { id: current.eventId } });
        if (ev) {
          const newLeft = Math.max(0, (ev.seatsLeft || 0) - (current.qty || 0));
          await tx.event.update({ where: { id: ev.id }, data: { seatsLeft: newLeft } });
        }
      });

      return res.status(200).json({ code: 0 });
    }

    if (type === 'fail' || type === 'cancel' || type === 'refund') {
      await prisma.eventBooking.update({
        where: { id: booking.id },
        data: { status: 'failed' },
      });
      return res.status(200).json({ code: 0 });
    }

    // check и прочие — можно добавить валидацию суммы/валюты при необходимости
    return res.status(200).json({ code: 0 });
  } catch (e: any) {
    console.error('events cp-hook error:', e);
    return res.status(200).json({ code: 13 }); // для CP важно вернуть code
  }
}
