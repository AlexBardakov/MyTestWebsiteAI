// pages/api/payments/cloudpayments/create-link.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { cpCreateInvoice } from '../../../../lib/cloudpayments';

type OrderItemLike = { unit: string; priceRub: number; quantity: number };

// Нормализуем единицы (поддержка kg/кг/g/гр, с точкой/пробелами)
function isWeightUnit(u?: string | null) {
  const s = String(u ?? '').trim().toLowerCase().replace(/\s+/g, '');
  return (
    s === 'kg' || s === 'kg.' ||
    s === 'кг' || s === 'кг.' ||
    s === 'g'  ||
    s === 'гр' || s === 'гр.' ||
    s === 'gram' || s === 'grams'
  );
}

// Парсинг чисел с поддержкой "10,50"
function asNumber(v: any) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (v == null) return NaN;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

function firstValidNumber(...vals: any[]) {
  for (const v of vals) {
    const n = asNumber(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return NaN;
}

function calcItemsTotalRub(items: OrderItemLike[]) {
  return items.reduce((sum, it) => {
    const price = Math.max(0, Number(it.priceRub || 0));             // цена за кг/шт
    const qty   = Math.max(0, Math.floor(Number(it.quantity || 0))); // граммы/шт (целые)
    const line  = isWeightUnit(it.unit) ? price * (qty / 1000) : price * qty; // граммы → кг
    return sum + line;
  }, 0);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const orderId = String((req.body?.id ?? req.query?.id) || '').trim();
    if (!orderId) return res.status(400).json({ error: 'order id is required' });

    // Админ-параметры
    const amountOverride = asNumber(req.body?.amountRub);   // финальная сумма из админки (в рублях)
    const includeDelivery = Boolean(req.body?.includeDelivery);
    const source = String(req.body?.source || '').toLowerCase();
    const forceNew = Boolean(req.body?.forceNew ?? (source === 'admin'));

    // Заказ
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });

    // 1) Приоритет — явная сумма от админа
    let amount = Number.isFinite(amountOverride) && amountOverride > 0 ? amountOverride : NaN;

    // 2) Иначе — сохранённый итог (если вы храните в БД именно итог)
    if (!Number.isFinite(amount)) {
      amount = firstValidNumber(
        (order as any).totalRub,
        (order as any).finalTotalRub,
        (order as any).finalAmountRub,
        (order as any).amountRub,
        (order as any).total
      );
    }

    // 3) Иначе — пересчёт из позиций (гр→кг) + по запросу доставка
    if (!Number.isFinite(amount)) {
      let subtotal = calcItemsTotalRub(order.items as unknown as OrderItemLike[]);
      if (includeDelivery) {
        const delivery = firstValidNumber(
          (order as any).deliveryPriceRub,
          (order as any).deliveryRub,
          (order as any).deliveryPrice,
          (order as any).delivery
        );
        if (Number.isFinite(delivery)) subtotal += delivery;
      }
      amount = subtotal;
    }

    amount = r2(amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Bad amount' });
    }

    // Мягкая защита от «граммы × 1000»
    const itemsTotal = calcItemsTotalRub(order.items as unknown as OrderItemLike[]);
    if (Number.isFinite(amountOverride) && itemsTotal > 0) {
      const ratio = amountOverride / itemsTotal;
      if (ratio > 500) {
        return res.status(400).json({ error: 'Suspicious amount (looks like grams×1000). Check units.' });
      }
    }

    // Абсолютные URL
    const baseUrl =
  process.env.SITE_BASE_URL ||
  process.env.NEXT_PUBLIC_BASE_URL ||
  process.env.SITE_URL || '';
const tok = process.env.CP_WEBHOOK_URL_TOKEN || '';

const SuccessUrl      = `${baseUrl}/thank-you?order=${order.id}`;
const FailUrl         = `${baseUrl}/order-track?order=${order.id}`;
const NotificationUrl = `${baseUrl}/api/payments/cloudpayments/webhook${tok ? `?tok=${encodeURIComponent(tok)}` : ''}`;

// (перед вызовом cpCreateInvoice полезно логировать)
console.log('[CP/create] URLs', { SuccessUrl, FailUrl, NotificationUrl });

    // Новый InvoiceId для админских ссылок, чтобы CP не отдал старую
    const invoiceId  = forceNew ? `${order.id}:${Date.now()}` : order.id;
    const description = `Оплата заказа #${order.id.slice(0, 8)}`;

    const cp = await cpCreateInvoice({
      Amount: Number(amount.toFixed(2)),
      Currency: 'RUB',
      Description: description,
      Email: (order as any).customerEmail || undefined,
      InvoiceId: invoiceId,
      AccountId: (order as any).customerPhone || (order as any).customerEmail || undefined,
      RequireConfirmation: false,
      SendEmail: false,
      JsonData: { orderId: order.id, site: 'shop', source: source || 'ui' },
      SuccessUrl,
      FailUrl,
      NotificationUrl,
    });

    const url =
      (cp as any)?.url ||
      (cp as any)?.Url ||
      (cp as any)?.model?.url ||
      (cp as any)?.model?.Url ||
      '';

    if (!url) return res.status(502).json({ error: 'CloudPayments did not return a payment URL' });

    return res.status(200).json({ ok: true, url, invoiceId, amount });
  } catch (e: any) {
    console.error('cp create-link error', e);
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
