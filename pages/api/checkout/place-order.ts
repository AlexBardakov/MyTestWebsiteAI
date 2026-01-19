// pages/api/checkout/place-order.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import { getCustomerFromReq } from '../../../lib/customerAuth';
import { notifyAdmins, notifyCustomerOrder, formatOrderForAdmins, formatOrderForCustomerCreated } from '../../../lib/telegram';

function normalizeQuantityInt(n: any) {
  const x = Math.floor(Number(n));
  if (!Number.isFinite(x) || x <= 0) return 0;
  return x;
}

function isWeightUnit(u?: string | null) {
  const s = (u || '').trim().toLowerCase();
  return s === 'kg' || s === 'кг' || s === 'g' || s === 'гр' || s === 'гр.' || s === 'gram' || s === 'grams';
}

function toUnit(u?: string | null) {
  const s = (u || '').trim().toLowerCase();
  if (s === 'kg' || s === 'кг' || s === 'g' || s === 'гр' || s === 'гр.' || s === 'gram' || s === 'grams') return 'kg';
  return 'pcs';
}

function normalizeQuantity(rawQty: any, unit?: string | null) {
  if (isWeightUnit(unit)) {
    // в БД храним граммы
    const g = Math.floor(Number(rawQty));
    return Number.isFinite(g) && g > 0 ? g : 0;
  } else {
    // штуки
    return normalizeQuantityInt(rawQty);
  }
}

type RawItem = { productId?: string; product?: string; id?: string; qty?: any; quantity?: any; unit?: string|null };
function extractItems(body: any) {
  const arr: RawItem[] = Array.isArray(body?.items) ? body.items : Array.isArray(body?.cart) ? body.cart : [];
  if (!arr.length) return { items: [], rawCount: 0, rejected: [] as any[] };

  const items: Array<{ productId: string; quantity: number }> = [];
  const rejected: Array<any> = [];

  for (const raw of arr) {
    const pid = String(raw.productId ?? raw.product ?? raw.id ?? '').trim();
    if (!pid) { rejected.push({ raw, reason: 'no_product_id' }); continue; }
    const unit = toUnit(raw.unit);
    const quantity = normalizeQuantity(raw.quantity ?? raw.qty, unit);
    if (quantity <= 0) { rejected.push({ raw, reason: 'non_positive_quantity' }); continue; }
    items.push({ productId: pid, quantity });
  }

  return { items, rawCount: arr.length, rejected };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    // Гостевой заказ разрешён: если me=null — продолжаем без регистрации
    let me: any = null;
    try { me = await getCustomerFromReq(req as any); } catch {}

    const { items: parsed, rawCount, rejected } = extractItems(req.body || {});
    if (!rawCount) return res.status(400).json({ error: 'Пустая корзина', details: { reason: 'no_items_array' } });
    if (!parsed.length) return res.status(400).json({ error: 'Некорректные позиции корзины', details: { rejected } });

    const ids = parsed.map(i => i.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, unit: true, priceRub: true, isActive: true },
    });
    const byId = new Map(products.map(p => [p.id, p]));

    const validItems: Array<{
      productId: string;
      productName: string;
      unit: 'kg' | 'pcs';
      priceRub: number;
      quantity: number;
      lineTotalRub: number;
    }> = [];

    const notFound: string[] = [];
    const inactive: string[] = [];

    for (const it of parsed) {
      const p = byId.get(it.productId);
      if (!p) { notFound.push(it.productId); continue; }
      if (!p.isActive) { inactive.push(p.id); continue; }

      const unit = toUnit(p.unit);
      const quantity = normalizeQuantity(it.quantity, unit);
      if (quantity <= 0) continue;

      const price = Math.max(0, Math.floor(Number(p.priceRub || 0)));
      const line = unit === 'kg'
        ? Math.max(0, Math.floor(price * (quantity / 1000)))
        : Math.max(0, Math.floor(price * quantity));

      validItems.push({
        productId: p.id,
        productName: p.name,
        unit,
        priceRub: price,
        quantity,
        lineTotalRub: line,
      });
    }

    if (!validItems.length) {
      return res.status(400).json({
        error: 'Некорректные позиции корзины',
        details: { notFound, inactive, rejected }
      });
    }

    const itemsSumRub = validItems.reduce((s, it) => s + it.lineTotalRub, 0);
    if (itemsSumRub <= 0) return res.status(400).json({ error: 'Сумма заказа некорректна' });

    type PaymentMethod = 'online' | 'transfer';
    const paymentMethod: PaymentMethod = (() => {
      const m = String((req.body?.payment?.method ?? req.body?.paymentMethod ?? 'online')).toLowerCase();
      return m === 'transfer' ? 'transfer' : 'online';
    })();

    // Доставка
    const body = req.body || {};
    const rawDeliveryType = body?.delivery?.type ?? body?.delivery?.method ?? body?.deliveryMethod ?? '';
    const deliveryMethod: 'pickup' | 'delivery' =
      String(rawDeliveryType).toLowerCase() === 'delivery' ? 'delivery' : 'pickup';

    const deliveryAddress: string | null =
      deliveryMethod === 'delivery'
        ? String(body?.delivery?.address ?? body?.deliveryAddress ?? '').slice(0, 500)
        : null;

    const deliveryRub = Math.max(0, Math.floor(Number(body?.delivery?.price ?? body?.deliveryRub ?? 0)));

    // ИТОГ к записи в заказ:
    const totalRub = Math.max(0, Math.floor(itemsSumRub + deliveryRub));

    const comment: string | null = (body?.comment != null)
      ? String(body.comment).slice(0, 2000)
      : null;

    // ВАЖНО: для гостя берём топ-левел поля (name/phone/email), для авторизованного — fallback к me.*
    const customerName = String((body?.customer?.name ?? body?.customerName ?? body?.name ?? me?.name ?? '')).slice(0, 200);
    const customerPhone = String((body?.customer?.phone ?? body?.customerPhone ?? body?.phone ?? me?.phone ?? '')).slice(0, 50);
    const customerEmail = String(((body?.customer?.email ?? body?.customerEmail ?? body?.email ?? me?.email ?? '') || '')).toLowerCase().slice(0, 200);

    // Для гостя телефон обязателен
    if (!customerPhone) return res.status(400).json({ error: 'Укажите телефон' });

    const startStatus: 'new' = 'new';

    // 1-я попытка: создаём заказ без customerId (или с me?.id)
    let created: any;
    try {
      created = await prisma.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            status: startStatus,
            customerId: (me?.id ?? (null as any)),
            customerName,
            customerPhone,
            customerEmail,
            deliveryRub,
            deliveryMethod,
            deliveryAddress,
            comment,
            // 🔧 ВАЖНО: обязательное поле по вашей схеме
            totalRub, // ← добавлено
          },
        });

        for (const it of validItems) {
          await tx.orderItem.create({
            data: {
              orderId: order.id,
              productId: it.productId,
              productName: it.productName,
              unit: it.unit,
              priceRub: it.priceRub,
              quantity: it.quantity,
              lineTotalRub: it.lineTotalRub,
            },
          });
        }

        return order;
      });
    } catch (err: any) {
      // 2-я попытка: если customerId обязателен — создаём/привязываем гостя по телефону/email и повторяем
      const guestName = customerName || 'Гость';
      const guestPhone = customerPhone;
      const guestEmail = customerEmail || null;
      const randomPass = await bcrypt.hash(randomUUID(), 10);

      const guest = await prisma.customer.upsert({
        where: guestEmail ? { email: guestEmail } : { phone: guestPhone },
        update: { name: guestName, phone: guestPhone, ...(guestEmail ? { email: guestEmail } : {}) },
        create: { name: guestName, phone: guestPhone, ...(guestEmail ? { email: guestEmail } : {}), passwordHash: randomPass },
      });

      created = await prisma.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            status: startStatus,
            customerId: guest.id,
            customerName,
            customerPhone,
            customerEmail,
            deliveryRub,
            deliveryMethod,
            deliveryAddress,
            comment,
            totalRub,
          },
        });

        for (const it of validItems) {
          await tx.orderItem.create({
            data: {
              orderId: order.id,
              productId: it.productId,
              productName: it.productName,
              unit: it.unit,
              priceRub: it.priceRub,
              quantity: it.quantity,
              lineTotalRub: it.lineTotalRub,
            },
          });
        }
        return order;
      });
    }

    // Дочитываем заказ для форматирования сообщений
    const createdFull = await prisma.order.findUnique({
      where: { id: created.id },
      include: { items: true, customer: true },
    });
    if (!createdFull) { throw new Error('Order not found after create'); }

    try {
      // Админам — полный бриф
      await notifyAdmins(formatOrderForAdmins(createdFull));

      // Напоминание через 30 минут, если статус останется new
      await prisma.telegramReminder.create({
        data: {
          orderId: createdFull.id,
          dueAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });

      // Клиенту — «Заказ создан» (если связал TG)
      if (createdFull.customerId) {
        await notifyCustomerOrder(createdFull.customerId as any, formatOrderForCustomerCreated(createdFull));
      }
    } catch (e) {
      console.error('post-create notifications error', e);
    }

    return res.status(200).json({
      ok: true,
      orderId: created.id,
      status: startStatus,
      totalRub, // возвращаем тот же итог
      payment: { method: paymentMethod, required: true },
    });
  } catch (e: any) {
    console.error('place-order error', e);
    return res.status(500).json({ error: 'Server error' });
  }
}
