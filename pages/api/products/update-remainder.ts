// pages/api/products/update-remainder.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';

async function writeServerLog(status: 'OK' | 'ERROR', message: string) {
  try {
    const base =
      process.env.SITE_BASE_URL ||
      process.env.SITE_BASE ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');
    const token = process.env.SYNC_LOGS_TOKEN || process.env.SYNC_LOG_TOKEN || '';
    await fetch(`${base}/api/sync-logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ status, message, source: 'ручной' }),
    }).catch(() => {});
  } catch {}
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Метод не поддерживается' });
  try {
    const { id, name, sku, sigmaName, remainder, priceRub } = req.body || {};
    if (!id && !sku && !sigmaName && !name) {
      return res.status(400).json({ error: 'Укажите (id | sku | sigmaName | name)' });
    }
    const where =
      id ? { id: String(id) } :
      sku ? { article: String(sku) } :
      sigmaName ? { sigmaName: String(sigmaName) } :
      { name: String(name) };

    const product = await prisma.product.findFirst({ where });
    if (!product) return res.status(404).json({ error: 'Товар не найден' });

    const data: any = {};
    if (typeof remainder === 'number' && remainder >= 0) data.remainder = Math.round(remainder);
    if (typeof priceRub === 'number' && priceRub >= 0) data.priceRub = Math.round(priceRub);
    if (Object.keys(data).length === 0) return res.status(400).json({ error: 'Нет полей для обновления' });

    const updated = await prisma.product.update({ where: { id: product.id }, data });

    const parts = [];
    if ('remainder' in data) parts.push(`остаток=${data.remainder}`);
    if ('priceRub'  in data) parts.push(`цена=${data.priceRub}₽`);
    writeServerLog('OK', `Ручное обновление: "${product.name}" (${product.article || product.id}); ${parts.join(', ')}`).catch(()=>{});

    return res.status(200).json({ ok: true, id: updated.id });
  } catch (e: any) {
    writeServerLog('ERROR', e?.message || 'Server error').catch(()=>{});
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
