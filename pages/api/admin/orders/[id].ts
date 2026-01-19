// pages/api/admin/orders/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import {
  notifyAdmins,
  notifyCustomerOrder,
  formatOrderForCustomerStatus,
  sendCustomerAwaitingPayment,
} from '../../../../lib/telegram';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query as { id: string };
  res.setHeader('Cache-Control', 'no-store');

  if (!id) return res.status(400).json({ error: 'Missing id' });

  // GET /api/admin/orders/[id]
  if (req.method === 'GET') {
    try {
      const order = await prisma.order.findUnique({
        where: { id },
        include: { items: true, customer: true },
      });
      if (!order) return res.status(404).json({ error: 'Not found' });
      return res.status(200).json(order);
    } catch (e) {
      console.error('admin order get error', e);
      return res.status(500).json({ error: 'Server error' });
    }
  }

  // PUT/PATCH /api/admin/orders/[id]
  if (req.method === 'PUT' || req.method === 'PATCH') {
    try {
      const body = (req.body || {}) as Partial<{
        status: string;
        paymentLink: string | null;
        deliveryMethod: 'pickup' | 'delivery';
        deliveryAddress: string | null;
        deliveryRub: number;
        customerName: string | null;
        customerPhone: string | null;
        customerEmail: string | null;
        comment: string | null;
        totalRub: number; // фиксируем сумму заказа
      }>;

      // прошлое состояние — чтобы понять изменения
      const prev = await prisma.order.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          paymentLink: true,
          customerId: true,
          totalRub: true,
        },
      });
      if (!prev) return res.status(404).json({ error: 'Not found' });

      // whitelist полей
      const patch: any = {};
      if (typeof body.status === 'string') patch.status = body.status;
      if (body.paymentLink !== undefined) patch.paymentLink = body.paymentLink ?? null;
      if (body.deliveryMethod) patch.deliveryMethod = body.deliveryMethod;
      if (body.deliveryAddress !== undefined) patch.deliveryAddress = body.deliveryAddress ?? null;
      if (body.deliveryRub !== undefined) {
        patch.deliveryRub = Math.max(0, Math.floor(Number(body.deliveryRub || 0)));
      }
      if (body.customerName !== undefined) patch.customerName = body.customerName ?? null;
      if (body.customerPhone !== undefined) patch.customerPhone = body.customerPhone ?? null;
      if (body.customerEmail !== undefined) patch.customerEmail = body.customerEmail ?? null;
      if (body.comment !== undefined) patch.comment = body.comment ?? null;
      if (body.totalRub !== undefined) {
        patch.totalRub = Math.max(0, Math.floor(Number(body.totalRub || 0)));
      }

      // ничего не меняем — вернём текущее
      if (Object.keys(patch).length === 0) {
        const same = await prisma.order.findUnique({
          where: { id },
          include: { items: true, customer: true },
        });
        return res.status(200).json(same);
      }

      // обновить и получить ключевые поля
      const updated = await prisma.order.update({
        where: { id },
        data: patch,
        select: {
          id: true,
          status: true,
          paymentLink: true,
          customerId: true,
          totalRub: true,
        },
      });

      // для сообщений — полная версия
      const updatedFull = await prisma.order.findUnique({
        where: { id },
        include: { items: true, customer: true },
      });

      // уведомления
      try {
        const prevStatus = prev.status;
        const newStatus = updated.status;

        // стал awaiting_payment → клиенту сообщение с кнопками (💳 Оплатить / ЛК / Связаться)
        if (updated.customerId && newStatus === 'awaiting_payment') {
          await sendCustomerAwaitingPayment(updatedFull);
        }

        // уже был awaiting_payment, но появилась/изменилась paymentLink → повторно
        if (
          updated.customerId &&
          prevStatus === 'awaiting_payment' &&
          updated.status === 'awaiting_payment' &&
          prev.paymentLink !== updated.paymentLink &&
          updated.paymentLink
        ) {
          await sendCustomerAwaitingPayment(updatedFull);
        }

        // стал paid → клиенту «Оплата получена», админам — подтверждение
        if (updated.customerId && newStatus === 'paid') {
          await notifyCustomerOrder(
            updated.customerId,
            formatOrderForCustomerStatus(updatedFull, 'paid')
          );
          await notifyAdmins(
            `💳 Оплачено: #${String(updated.id).slice(0, 8)} на <b>${updated.totalRub ?? 0} ₽</b>`
          );
        }
      } catch (e) {
        console.error('status change notifications error', e);
      }

      return res.status(200).json(updatedFull);
    } catch (e) {
      console.error('admin order update error', e);
      return res.status(500).json({ error: 'Server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
