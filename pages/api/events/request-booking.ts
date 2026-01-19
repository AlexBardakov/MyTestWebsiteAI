// pages/api/events/request-booking.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { getAdminChatIds, notifyAdmins } from '../../../lib/telegram';

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}
function normalizePhone(input: string): string {
  const d = String(input || '').replace(/\D+/g, '');
  if (!d) return '';
  if (d.length === 11 && d.startsWith('8')) return '+7' + d.slice(1);
  if (d.length === 11 && d.startsWith('7')) return '+7' + d.slice(1);
  if (d.length === 10) return '+7' + d;
  if (d.startsWith('7') && d.length > 1) return '+7' + d.slice(1);
  return '+' + d;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { eventId, name, phone, comment, qty } = body as {
      eventId?: string; name?: string; phone?: string; comment?: string; qty?: number | string;
    };

    if (!eventId) return res.status(400).json({ error: 'eventId is required' });
    if (!name || !name.trim()) return res.status(400).json({ error: 'name is required' });
    if (!phone || !phone.trim()) return res.status(400).json({ error: 'phone is required' });

    const ev = await prisma.event.findUnique({ where: { id: String(eventId) } });
    if (!ev) return res.status(404).json({ error: 'Event not found' });

    const now = Date.now();
    if (!ev.isActive || new Date(ev.startsAt).getTime() <= now) {
      return res.status(400).json({ error: 'Event is not active or already started' });
    }
    const left = Number(ev.seatsLeft || 0);
    if (left <= 0) return res.status(400).json({ error: 'No seats left' });

    const qtyNum = clamp(Number(qty || 1), 1, Math.max(1, left));
    const phoneNorm = normalizePhone(String(phone));
    if (!phoneNorm) return res.status(400).json({ error: 'Bad phone' });

    const priceRub = Number(ev.priceRub || 0);
    const amountRub = Number((qtyNum * priceRub).toFixed(2));

    const booking = await prisma.eventBooking.create({
      data: {
        eventId: ev.id,
        name: String(name).trim().slice(0, 120),
        phone: phoneNorm,
        comment: comment ? String(comment).trim().slice(0, 500) : null,
        qty: qtyNum,
        amountRub,
        status: 'pending', // подтверждаем уже в админке
      },
    });

    // Сформируем текст и отправим через ТВОЙ notifyAdmins (он использует getAdminChatIds + tgSendMessage)
    const when = ev.startsAt ? new Date(ev.startsAt) : null;
    const whenStr = when
      ? when.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '—';

    const text =
      [
        '📝 <b>Новая бронь</b>',
        `🗓️ Событие: <b>${ev.title}</b>`,
        `📅 Когда: ${whenStr}`,
        `📍 Где: ${ev.place || '—'}`,
        `👤 Имя: ${name}`,
        `📞 Телефон: <code>${phoneNorm}</code>`,
        `👥 Мест: <b>${qtyNum}</b>`,
        `💰 Сумма: <b>${amountRub}</b> ₽`,
        comment ? `💬 Комментарий: ${String(comment).trim().slice(0, 500)}` : '',
        `🔖 BookingID: <code>${booking.id}</code>`,
      ]
        .filter(Boolean)
        .join('\n');

    // Прямая проверка, кого будем пинговать (видно в логах сервера)
    const recipients = await getAdminChatIds();
    console.warn('[request-booking] telegram recipients:', recipients);

    if (recipients.length === 0) {
      console.warn('[request-booking] no telegram admin recipients found (check TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_IDS, DB recipients)');
    } else {
      await notifyAdmins(text);
    }

    return res.status(200).json({ ok: true, bookingId: booking.id, phone: phoneNorm });
  } catch (e: any) {
    console.error('[events/request-booking] error', e?.message || e);
    return res.status(500).json({ error: 'server_error' });
  }
}
