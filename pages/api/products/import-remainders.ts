// pages/api/products/import-remainders.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../lib/prisma';
import * as XLSX from 'xlsx';
import { IncomingForm, Files } from 'formidable';
import fs from 'fs';
import path from 'path';

export const config = { api: { bodyParser: false } };

const stripSpaces = (s: string) => String(s || '').replace(/[\s\u00A0\u202F]+/g, ' ').trim();
function normKey(s: string) {
  return stripSpaces(s).toLowerCase().replace(/[^a-z0-9\u0410-\u044f\u0401\u0451]/gi, '');
}
function pickCell(row: Record<string, any>, variants: string[]) {
  const pairs = Object.keys(row).map(k => [normKey(k), k] as const);
  for (const v of variants) {
    const nk = normKey(v);
    const exact = pairs.find(([kk]) => kk === nk);
    if (exact) return row[exact[1]];
  }
  for (const v of variants) {
    const nk = normKey(v);
    const sub = pairs.find(([kk]) => kk.includes(nk) || nk.includes(kk));
    if (sub) return row[sub[1]];
  }
  return '';
}
function parseMoney(input: any): number | null {
  const raw = String(input ?? '');
  if (!/\d/.test(raw)) return null;
  let s = raw.replace(/[\s\u00A0\u202F]+/g, '').replace(/,/g, '.').replace(/руб\.?|₽|rur|rub/gi, '');
  s = s.replace(/[^0-9.]/g, '');
  const parts = s.split('.');
  if (parts.length > 2) s = parts[0] + '.' + parts.slice(1).join('');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}
function parseQty(input: any): number | null {
  const raw = String(input ?? '');
  if (!/\d/.test(raw)) return null;
  let s = raw.replace(/[\s\u00A0\u202F]+/g, '').replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const parts = s.split('.');
  if (parts.length > 2) s = parts[0] + '.' + parts.slice(1).join('');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

async function writeServerLog(status: 'OK' | 'ERROR', message: string, source: 'script' | 'ручной') {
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
      body: JSON.stringify({ status, message, source }),
    }).catch(() => {});
  } catch {}
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Метод не поддерживается' });

  // Определим источник: скрипт присылает токен
  const hdrToken =
    (req.headers['x-sync-token'] as string) ||
    String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const isScript = !!(
    hdrToken &&
    (hdrToken === process.env.SYNC_LOGS_TOKEN || hdrToken === process.env.SYNC_LOG_TOKEN)
  );
  const source = isScript ? 'script' : 'ручной';

  const uploadDir = path.join(process.cwd(), 'tmp', 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });

  const form = new IncomingForm({ multiples: false, keepExtensions: true, uploadDir });
  const { files } = await new Promise<{ files: Files }>((resolve, reject) => {
    form.parse(req, (err, _fields, files) => (err ? reject(err) : resolve({ files })));
  });

  try {
    const raw: any = (files as any).file;
    const file = Array.isArray(raw) ? raw[0] : raw;
    if (!file || !file.filepath) return res.status(400).json({ error: 'Файл не принят' });

    const wb = XLSX.readFile(file.filepath);
    const sheet = wb.SheetNames[0];
    const rows: any[] = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { raw: false, defval: '' });

    let updated = 0;
    const details: any[] = [];

    for (const row of rows) {
      const nameCell  = pickCell(row, ['Наименование', 'Название', 'Товар']);
      const skuCell   = pickCell(row, ['Артикул', 'SKU', 'Код']);
      const remCell   = pickCell(row, ['Остаток', 'Остаток,шт', 'Остаток, кг', 'Остаток на складе']);
      const priceCell = pickCell(row, ['Цена продажи', 'Цена', 'Цена,₽', 'Цена, ₽', 'Розничная цена', 'Цена продажи с НДС']);

      const name = stripSpaces(String(nameCell));
      const sku  = stripSpaces(String(skuCell));
      const remainderNum = parseQty(remCell);
      const priceNum     = parseMoney(priceCell);

      if (!name && !sku) continue;

      // ВАЖНО: ищем product также по sigmaName
      const product =
        (sku && (await prisma.product.findFirst({ where: { article: sku } }))) ||
        (await prisma.product.findFirst({ where: { sigmaName: name } })) ||
        (await prisma.product.findFirst({ where: { name } }));

      if (!product) {
        details.push({ type: 'not_found', name, sku });
        continue;
      }

      const patch: any = {};
      if (remainderNum !== null) {
        patch.remainder =
          product.unit === 'kg'
            ? Math.max(0, Math.round(remainderNum * 1000)) // граммы
            : Math.max(0, Math.round(remainderNum));       // штуки
      }
      if (priceNum !== null) {
        patch.priceRub = Math.max(0, Math.round(priceNum));
      }

      if (Object.keys(patch).length === 0) {
        details.push({ type: 'skipped', reason: 'no_numeric_data', name, sku });
        continue;
      }

      await prisma.product.update({ where: { id: product.id }, data: patch });
      updated++;
    }

    const payload = {
      message: 'Импорт завершён',
      updated,
      failed: details.filter(d => d.type === 'not_found').length,
      details,
    };

    // Страховой лог «на сервере»
    const msg = `Импорт остатков: обновлено ${payload.updated}, не найдены ${payload.failed}`;
    writeServerLog('OK', msg, source as 'script' | 'ручной').catch(() => {});

    return res.status(200).json(payload);
  } catch (e: any) {
    writeServerLog('ERROR', e?.message || 'Server error', source as 'script' | 'ручной').catch(() => {});
    return res.status(500).json({ error: e?.message || 'Server error' });
  }
}
