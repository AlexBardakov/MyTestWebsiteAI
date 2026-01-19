import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import crypto from 'crypto';

export const config = { api: { bodyParser: false } };

async function readRawBody(req: NextApiRequest): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of (req as any)) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

function getSig(req: NextApiRequest): string | null {
  const h = (req.headers['content-hmac'] || req.headers['x-content-hmac']) as string | string[] | undefined;
  return Array.isArray(h) ? h[0] : h || null;
}

function hmacOk(raw: string, secret: string, incoming?: string | null): boolean {
  if (!secret || !incoming) return false;
  const calc = crypto.createHmac('sha256', secret).update(Buffer.from(raw, 'utf8')).digest(); // 32 bytes
  let prov: Buffer | null = null;
  try { prov = Buffer.from(incoming, 'base64'); } catch {}
  if (!prov || prov.length !== calc.length) {
    try { prov = Buffer.from(incoming!, 'hex'); } catch {}
  }
  if (!prov || prov.length !== calc.length) return false;
  return crypto.timingSafeEqual(calc, prov);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const raw = await readRawBody(req);

    // --- Диагностический байпас (можно убрать после запуска) ---
    const skip = String(req.query?.skip || '') === '1' || String(req.headers['x-debug-bypass'] || '') === '1';
    // -----------------------------------------------------------

    // ❶ Попытка №1: проверяем HMAC
    const secret = process.env.CLOUDPAYMENTS_API_SECRET || '';
    const sig = getSig(req);
    const sigOk = skip || hmacOk(raw, secret, sig);

    // ❷ Попытка №2 (fallback): проверяем токен в URL
    //    NotificationUrl будет выглядеть как /webhook?tok=XXXXX
    const urlTokenEnv = process.env.CP_WEBHOOK_URL_TOKEN || '';
    const urlTokenReq = String(req.query?.tok || '');
    const tokenOk = !!(urlTokenEnv && urlTokenReq && urlTokenEnv === urlTokenReq);

    if (!sigOk && !tokenOk) {
      console.warn('[CP webhook] reject', { hasHeader: !!sig, secretLen: secret.length, urlToken: !!urlTokenReq });
      return res.status(200).json({ code: 13 });
    }

    let payload: any = {};
    try { payload = raw ? JSON.parse(raw) : {}; } catch (e) {
      console.warn('[CP webhook] bad json', (e as Error)?.message);
      return res.status(200).json({ code: 13 });
    }

    const type = String(
      payload?.event ?? payload?.Event ?? payload?.Model?.Event ?? payload?.Model?.OperationType ?? ''
    ).toLowerCase();

    const invoiceIdRaw =
      payload?.InvoiceId ?? payload?.invoiceId ?? payload?.Model?.InvoiceId ?? payload?.Model?.invoiceId ?? '';

    if (!invoiceIdRaw) {
      console.warn('[CP webhook] missing invoiceId', { type });
      return res.status(200).json({ code: 0 });
    }

    const orderId = String(invoiceIdRaw).split(':')[0];
    console.log('[CP webhook] inbound', { type, orderId });

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      console.warn('[CP webhook] order not found', { orderId });
      return res.status(200).json({ code: 0 });
    }

    if (type === 'pay' || type === 'confirm') {
      if (order.status !== 'paid') {
        await prisma.order.update({
          where: { id: orderId },
          data: { status: 'paid', paymentLink: null }, // paidAt: new Date() — если есть поле
        });
        console.log('[CP webhook] set PAID', { orderId });
      }
      return res.status(200).json({ code: 0 });
    }

    if (type === 'fail' || type === 'cancel' || type === 'refund') {
      if (order.status !== 'paid') {
        await prisma.order.update({
          where: { id: orderId },
          data: { status: 'payment_failed' },
        });
        console.log('[CP webhook] set FAILED', { orderId, type });
      }
      return res.status(200).json({ code: 0 });
    }

    // Прочие события — ок, но не меняем статус
    return res.status(200).json({ code: 0 });
  } catch (e: any) {
    console.error('[CP webhook] error', e?.message || e);
    return res.status(200).json({ code: 13 });
  }
}
