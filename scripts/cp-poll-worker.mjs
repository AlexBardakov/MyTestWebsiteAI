// scripts/cp-poll-worker.mjs
// Фоновый пинг нашего CP-хука по "InvoiceId=<order.id>"
// Работает только с заказами. Никаких правок логики сумм/ссылок — это автоматизация уже проверенного curl.

import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs/promises';

const prisma = new PrismaClient();

const BASE_URL = process.env.PUBLIC_BASE_URL || process.env.APP_BASE_URL || 'https://fourkings.ru';
const LOOP_INTERVAL_MS = 10_000;         // раз в 10 сек
const FRESH_MS = 15 * 60 * 1000;         // только за последние 15 минут
const LOG_FILE = process.env.CP_POLLER_LOG || (
  process.platform === 'win32'
    ? `${process.env.TEMP || 'C:\\Windows\\Temp'}\\cp-poller.log`
    : '/tmp/cp-poller.log'
);

let stopping = false;

async function log(line, extra) {
  const ts = new Date().toISOString();
  const msg = extra ? `${ts} ${line} ${JSON.stringify(extra)}\n` : `${ts} ${line}\n`;
  try { await fs.appendFile(LOG_FILE, msg, 'utf8'); } catch {}
  console.log(msg.trim());
}

function isFresh(createdAt) {
  return (Date.now() - new Date(createdAt).getTime()) <= FRESH_MS;
}

async function pingHook(invoiceId) {
  const url = `${BASE_URL}/api/payments/cloudpayments/hook`;
  const body = new URLSearchParams({ InvoiceId: String(invoiceId) }).toString();
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const text = await res.text().catch(() => '');
    await log('hook POST', { invoiceId, status: res.status, ok: res.ok, len: text.length });
    return res.ok;
  } catch (e) {
    await log('hook POST error', { invoiceId, error: String(e?.message || e) });
    return false;
  }
}

async function pollOnce() {
  const since = new Date(Date.now() - FRESH_MS);

  // ВНИМАНИЕ: статусы из schema.prisma — 'new' | 'picking' | 'awaiting_payment' | 'paid' | 'completed' | 'cancelled'
  // Нас интересуют только неоплаченные, у которых уже есть paymentLink
  const orders = await prisma.order.findMany({
    where: {
      createdAt: { gte: since },
      paymentLink: { not: null },                // у заказа есть сформированная ссылка
      OR: [
        { status: 'awaiting_payment' },
        { status: 'new' }                        // допускаем, если ссылка уже есть, но статус не перевели
      ],
    },
    select: { id: true, createdAt: true, status: true, paymentLink: true },
  });

  await log('scan', { orders: orders.length });

  for (const o of orders) {
    if (!isFresh(o.createdAt)) continue;
    await pingHook(o.id);
    if (stopping) return;
  }
}

async function mainLoop() {
  await log('cp-poller started', { base: BASE_URL, intervalMs: LOOP_INTERVAL_MS, freshMs: FRESH_MS, log: LOG_FILE });
  while (!stopping) {
    try {
      await pollOnce();
    } catch (e) {
      await log('pollOnce error', { error: String(e?.message || e) });
    }
    const until = Date.now() + LOOP_INTERVAL_MS;
    while (!stopping && Date.now() < until) {
      await new Promise(r => setTimeout(r, 250));
    }
  }
  await log('cp-poller stopped');
}

function setupSignals() {
  const stop = () => { stopping = true; };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.on('beforeExit', stop);
}

setupSignals();
mainLoop().finally(async () => {
  try { await prisma.$disconnect(); } catch {}
});
