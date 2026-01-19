// pages/api/events/[id]/book.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { cpCreateInvoice } from '../../../../lib/cloudpayments';

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function normalizePhone(input: string): string {
  const digits = (input || '').replace(/\D+/g, '');
  if (!digits) return '';
  // варианты: 89XXXXXXXXX, 79XXXXXXXXX, 9XXXXXXXXX, +79XXXXXXXXX
  if (digits.length === 11 && digits.startsWith('8')) return '+7' + digits.slice(1);
  if (digits.length === 11 && digits.startsWith('7')) return '+7' + digits.slice(1);
  if (digits.length === 10) return '+7' + digits; // без кода страны, началось с 9...
  if (digits.length === 12 && digits.startsWith('7')) return '+7' + digits.slice(2);
  if (digits.length === 12 && digits.startsWith('37')) return '+7' + digits.slice(3); // защитно
  if (digits.startsWith('7') && digits.length > 1) return '+7' + digits.slice(1);
  return '+' + digits; // как есть, но с плюсом
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { id } = req.query as { id: string };
    if (!id) return res.status(400).json({ error: 'event id is required' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { name, phone, comment, qty } = body;

    if (!name || !phone) return res.status(400).json({ error: 'Name and phone are required' });

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) return res.status(404).json({ error: 'Event not found' });

    const now = Date.now();
    if (!event.isActive || new Date(event.startsAt).getTime() <= now) {
      return res.status(400).json({ error: 'Event is not active or already started' });
    }
    if (event.seatsLeft <= 0) return res.status(400).json({ error: 'No seats left' });

    const qtyNum = clamp(Number(qty || 1), 1, event.seatsLeft);
    const amountRub = qtyNum * Number(event.priceRub || 0);
    const phoneNorm = normalizePhone(String(phone));

    const booking = await prisma.eventBooking.create({
      data: {
        eventId: event.id,
        name: String(name),
        phone: phoneNorm || String(phone),
        comment: comment ? String(comment) : null,
        qty: qtyNum,
        amountRub,
        status: 'pending',
        paymentExpiresAt: new Date(Date.now() + 30 * 60 * 1000), // 30 минут
      },
    });

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || '';
    const okUrl = `${baseUrl}/events/success?booking=${booking.id}`;
    const failUrl = `${baseUrl}/events/fail?booking=${booking.id}`;
    const notificationUrl = `${baseUrl}/api/events/cp-hook`;

    // Создаём счёт в CloudPayments на сумму брони
    const cpRes: any = await cpCreateInvoice({
      Amount: Number(amountRub.toFixed(2)),
      Currency: 'RUB',
      Description: `Бронь на событие "${event.title}" (${qtyNum} мест)`,
      Email: undefined,
      InvoiceId: booking.id,              // критично — по нему определим бронь в вебхуке
      AccountId: phoneNorm || booking.phone || `booking:${booking.id}`,
      RequireConfirmation: false,
      SendEmail: false,
      JsonData: { eventId: event.id, bookingId: booking.id, site: 'events' },
      SuccessUrl: okUrl,
      FailUrl: failUrl,
      NotificationUrl: notificationUrl,   // ВАЖНО: чтобы сработал наш вебхук
    });

    const paymentUrl: string =
      typeof cpRes === 'string'
        ? cpRes
        : cpRes?.url ||
          cpRes?.Url ||
          cpRes?.model?.url ||
          cpRes?.model?.Url ||
          cpRes?.Model?.Url ||
          cpRes?.Model?.url ||
          '';

    if (!paymentUrl) {
      // если CloudPayments не вернул ссылку — отметим бронь протоколом
      await prisma.eventBooking.update({
        where: { id: booking.id },
        data: { status: 'canceled', paymentLink: null },
      });
      return res.status(502).json({ error: 'CloudPayments did not return a payment URL' });
    }

    await prisma.eventBooking.update({
      where: { id: booking.id },
      data: { paymentLink: paymentUrl },
    });

    return res.status(200).json({ ok: true, paymentLink: paymentUrl, bookingId: booking.id });
  } catch (e: any) {
    console.error('events/[id]/book error:', e);
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
