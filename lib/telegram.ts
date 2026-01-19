// lib/telegram.ts
import prisma from './prisma';
import jwt from 'jsonwebtoken';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const API = BOT_TOKEN ? `https://api.telegram.org/bot${BOT_TOKEN}` : '';

const LINK_SECRET =
  process.env.TELEGRAM_LINK_SECRET ||
  process.env.AUTH_SECRET ||
  process.env.JWT_SECRET ||
  '';

const SITE_URL = (process.env.SITE_PUBLIC_URL || 'https://fourkings.ru').replace(/\/+$/, '');
const SUPPORT_URL =
  process.env.SUPPORT_URL || // например https://t.me/your_support или https://fourkings.ru/contacts
  (process.env.SUPPORT_TG ? `https://t.me/${String(process.env.SUPPORT_TG).replace(/^@/, '')}` : '') ||
  '';

function envList(name: string): string[] {
  return String(process.env[name] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const ADMIN_IDS = new Set(envList('TELEGRAM_ADMIN_IDS').map((s) => s.replace(/^@/, '')));
const ADMIN_USERS = new Set(
  envList('TELEGRAM_ADMIN_USERNAMES').map((s) => s.replace(/^@/, '').toLowerCase()),
);

export async function tgSendMessage(chatId: string, text: string) {
  if (!API) return;
  try {
    await fetch(`${API}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
  } catch (e) {
    console.error('tgSendMessage error', e);
  }
}

export async function tgSendRich(chatId: string, payload: Record<string, any>) {
  if (!API) return;
  try {
    await fetch(`${API}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...payload,
      }),
    });
  } catch (e) {
    console.error('tgSendRich error', e);
  }
}

export function formatOrderForAdmins(order: any) {
  const title = `🧾 <b>Новый заказ #${String(order.id).slice(0, 8)}</b>`;
  const head = [
    `📅 ${new Date(order.createdAt).toLocaleString('ru-RU')}`,
    order.paymentMethod ? `💳 ${order.paymentMethod === 'online' ? 'Онлайн' : 'Перевод'}` : null,
    order.totalRub != null ? `💰 <b>${order.totalRub} ₽</b>` : null,
    order.deliveryMethod ? `🚚 ${order.deliveryMethod === 'pickup' ? 'Самовывоз' : 'Доставка'}` : null,
    order.deliveryMethod !== 'pickup' && order.deliveryAddress ? `📍 ${order.deliveryAddress}` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  const customer = [
    order.customerName ? `👤 ${order.customerName}` : null,
    order.customerPhone ? `📞 ${order.customerPhone}` : null,
    order.customerEmail ? `✉️ ${order.customerEmail}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const itemsArr = order.items || [];
  const parts: string[] = [];
  for (let i = 0; i < itemsArr.length; i++) {
    const it = itemsArr[i];
    const unit = (it.unit || 'pcs').toLowerCase();
    const qty =
      unit === 'kg' ? `${(Number(it.quantity) / 1000).toFixed(2)} кг` : `${Number(it.quantity)} шт`;
    const price = Number(it.priceRub || 0);
    const line = Number(it.lineTotalRub || price * Number(it.quantity || 0));
    parts.push(`• ${it.productName} — ${qty} × ${price} ₽ = <b>${line} ₽</b>`);
  }
  const items = parts.join('\n');

  const comment = order.comment ? `\n📝 ${order.comment}` : '';

  return `${title}\n${head}\n\n${customer}\n\n${items}${comment}`;
}

export function formatOrderForCustomerCreated(order: any) {
  const lines: string[] = [];
  lines.push(`🧾 <b>Заказ создан</b> #${String(order.id).slice(0, 8)}`);
  if (order.totalRub != null) lines.push(`Сумма: <b>${order.totalRub} ₽</b>`);
  lines.push(`Статус: <b>Новый</b>`);
  lines.push(`Мы пришлём уведомления об изменениях статуса.`);
  return lines.join('\n');
}

export function formatOrderForCustomerStatus(order: any, status: 'awaiting_payment' | 'paid') {
  const map: Record<string, string> = {
    awaiting_payment: 'Ожидает оплаты',
    paid: 'Оплачено',
  };
  const lines: string[] = [];
  if (status === 'awaiting_payment') {
    lines.push(`🔔 <b>Заказ #${String(order.id).slice(0, 8)} готов к оплате</b>`);
    if (order.totalRub != null) lines.push(`Сумма: <b>${order.totalRub} ₽</b>`);
    lines.push(`Оплатить можно по кнопке ниже или в личном кабинете.`);
  } else {
    lines.push(`✅ <b>Оплата за заказ #${String(order.id).slice(0, 8)} получена</b>`);
    if (order.totalRub != null) lines.push(`Сумма: <b>${order.totalRub} ₽</b>`);
    lines.push(`Спасибо! Мы приступили к сборке/подготовке.`);
  }
  return lines.join('\n');
}

/** Пометить получателя админом, если он в .env */
export function shouldBeAdmin(rec: { chatId?: string | null; username?: string | null }) {
  const id = String(rec.chatId || '').replace(/^@/, '');
  const un = String(rec.username || '').replace(/^@/, '').toLowerCase();
  return (id && ADMIN_IDS.has(id)) || (un && ADMIN_USERS.has(un));
}

/** Вернуть список чат_id админов */
export async function getAdminChatIds(): Promise<string[]> {
  const admins = await prisma.telegramRecipient.findMany({ where: { isAdmin: true } });
  const envIds = Array.from(ADMIN_IDS);

  const base: string[] = [];
  for (let i = 0; i < admins.length; i++) base.push(admins[i].chatId);
  for (let i = 0; i < envIds.length; i++) base.push(envIds[i]);

  const uniq = Array.from(new Set(base));
  const out: string[] = [];
  for (let i = 0; i < uniq.length; i++) {
    if (uniq[i]) out.push(uniq[i]);
  }
  return out;
}

/** Отправить админам */
export async function notifyAdmins(text: string) {
  const ids = await getAdminChatIds();
  const tasks: Promise<any>[] = [];
  for (let i = 0; i < ids.length; i++) tasks.push(tgSendMessage(ids[i], text));
  await Promise.all(tasks);
}

/** Отправить клиенту, если разрешил */
export async function notifyCustomerOrder(customerId: string, text: string) {
  if (!customerId) return;
  const rec = await prisma.telegramRecipient.findFirst({
    where: { customerId, allowOrders: true },
  });
  if (rec && rec.chatId) await tgSendMessage(rec.chatId, text);
}

/** Создать одноразовый токен линковки TG с аккаунтом (JWT, без БД) */
export async function createTgLinkToken(customerId: string) {
  if (!LINK_SECRET) throw new Error('TELEGRAM_LINK_SECRET (или AUTH_SECRET/JWT_SECRET) не задан');
  const token = jwt.sign({ sub: 'tg_link', customerId }, LINK_SECRET, { expiresIn: '30m' });
  return token;
}

/** Сообщение клиенту: заказ ожидает оплаты (кнопки: Оплатить, ЛК, Связаться) */
export async function sendCustomerAwaitingPayment(order: any) {
  if (!order?.customerId) return;
  const rec = await prisma.telegramRecipient.findFirst({
    where: { customerId: order.customerId, allowOrders: true },
  });
  if (!rec?.chatId) return;

  const text = formatOrderForCustomerStatus(order, 'awaiting_payment');

  // Кнопки
  const rows: any[] = [];
  if (order.paymentLink) {
    rows.push([{ text: '💳 Оплатить', url: String(order.paymentLink) }]);
  }
  rows.push([{ text: 'Личный кабинет', url: `${SITE_URL}/account` }]);
  if (SUPPORT_URL) {
    rows.push([{ text: 'Связаться с нами', url: SUPPORT_URL }]);
  }

  await tgSendRich(rec.chatId, {
    text,
    reply_markup: { inline_keyboard: rows },
  });
}

/** Процесс отложенных напоминаний (ленивый «крон») */
export async function processDueReminders() {
  const now = new Date();
  const due = await prisma.telegramReminder.findMany({
    where: { sent: false, dueAt: { lte: now } },
    take: 50,
  });

  for (let i = 0; i < due.length; i++) {
    const r = due[i];
    const order = await prisma.order.findUnique({
      where: { id: r.orderId },
      include: { items: true, customer: true },
    });
    if (!order) {
      await prisma.telegramReminder.update({ where: { id: r.id }, data: { sent: true } });
      continue;
    }
    if (order.status !== 'new') {
      await prisma.telegramReminder.update({ where: { id: r.id }, data: { sent: true } });
      continue;
    }
    const msg =
      `⏰ <b>Заказ #${String(order.id).slice(0, 8)}</b> не обработан уже 30 минут.\n` +
      (order.totalRub != null ? `Сумма: <b>${order.totalRub} ₽</b>` : '');
    await notifyAdmins(msg);
    await prisma.telegramReminder.update({ where: { id: r.id }, data: { sent: true } });
  }
}
