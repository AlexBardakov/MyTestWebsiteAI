// pages/api/telegram/webhook/[secret].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import jwt from 'jsonwebtoken';
import { tgSendMessage, shouldBeAdmin } from '../../../../lib/telegram';

const SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || '';
const LINK_SECRET =
  process.env.TELEGRAM_LINK_SECRET ||
  process.env.AUTH_SECRET ||
  process.env.JWT_SECRET ||
  '';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const API = BOT_TOKEN ? `https://api.telegram.org/bot${BOT_TOKEN}` : '';

export const config = { api: { bodyParser: false } };

// ---------- utils ----------
function readRawBody(req: NextApiRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function normalizePhone(raw: string): string {
  let s = String(raw || '').replace(/\D+/g, '');
  if (!s) return '';
  if (s.length === 11 && s[0] === '8') s = '7' + s.slice(1);
  if (s.length === 10) s = '7' + s;
  return '+' + s;
}

async function tgSendRich(chatId: string, payload: Record<string, any>) {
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

async function ensureRecipient(chatId: string, username?: string | null) {
  let rec = await prisma.telegramRecipient.findUnique({ where: { chatId } });
  if (!rec) {
    rec = await prisma.telegramRecipient.create({
      data: { chatId, username: username || null, isAdmin: false, allowOrders: true },
    });
  } else if (username && rec.username !== username) {
    rec = await prisma.telegramRecipient.update({ where: { id: rec.id }, data: { username } });
  }
  return rec;
}

// Создание/поиск клиента по телефону (фикс: passwordHash обязателен в схеме)
async function findOrCreateCustomerByPhone(phone: string, fallbackName?: string) {
  const digits10 = phone.replace(/\D+/g, '').slice(-10);
  const found = await prisma.customer.findMany({
    where: {
      OR: [
        { phone },
        { phone: phone.replace(/^\+7/, '8') },
        { phone: { endsWith: digits10 } },
      ],
    },
    take: 1,
  });
  if (found[0]) return found[0];
  const name = (fallbackName || 'Покупатель').slice(0, 200);
  return prisma.customer.create({
    data: {
      name,
      phone,
      passwordHash: '!',     // заглушка (невозможный пароль)
      mustSetPassword: true, // ЛК предложит задать пароль
    },
  });
}

const START_TEXT =
  '👋 Чтобы подключить уведомления по заказам, нажмите «📱 Поделиться телефоном» ниже.\n\n' +
  'Это нужно, чтобы привязать ваш аккаунт к номеру телефона и отправлять вам статусы заказов.';

function isStartText(t: string) {
  const s = String(t || '').trim().toLowerCase();
  return (
    /^\/start(@[\w_]+)?(\s+.*)?$/.test(s) ||
    s === 'начать' || s === 'start' || s === 'старт'
  );
}

function isCommand(t: string, name: string) {
  return new RegExp(`^\\/${name}(?:@\\w+)?(?:\\s+.*)?$`, 'i').test(String(t || '').trim());
}

async function showStartGate(chatId: string) {
  await tgSendRich(chatId, {
    text: START_TEXT,
    reply_markup: {
      keyboard: [[{ text: '📱 Поделиться телефоном', request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: false,
      // is_persistent может игнорироваться клиентом, но попробуем
      is_persistent: true,
    },
  });
}

// ---------- handler ----------
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (String(req.query.secret) !== SECRET) return res.status(403).json({ error: 'Forbidden' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const raw = await readRawBody(req);
    const update: any = JSON.parse(raw || '{}');
    const msg = update?.message;
    const chatId: string = String(msg?.chat?.id || '');
    const text: string = String(msg?.text || '').trim();
    const username: string = String(msg?.from?.username || '').replace(/^@/, '');
    const tgFullName: string = [msg?.from?.first_name, msg?.from?.last_name].filter(Boolean).join(' ').trim();

    if (!chatId) return res.status(200).json({ ok: true });

    let rec = await ensureRecipient(chatId, username);

    // Автопометка админа из ENV (после первого общения с ботом)
    const mustBeAdmin = shouldBeAdmin({ chatId, username });
    if (mustBeAdmin && !rec.isAdmin) {
      rec = await prisma.telegramRecipient.update({ where: { id: rec.id }, data: { isAdmin: true } });
    }

    // Поддержка «Начать» как текста
    if (text === 'Начать') update.message.text = '/start';

    // 1) Контакт → моментальная привязка
    if (msg?.contact?.phone_number) {
      const normalized = normalizePhone(msg.contact.phone_number);
      if (!normalized) {
        await tgSendMessage(chatId, 'Не удалось распознать номер. Попробуйте ещё раз.');
        return res.status(200).json({ ok: true });
      }
      const customer = await findOrCreateCustomerByPhone(normalized, tgFullName || username);
      const existed = await prisma.telegramRecipient.findFirst({ where: { customerId: customer.id } });
      if (existed && existed.id !== rec.id) {
        await prisma.telegramRecipient.update({ where: { id: existed.id }, data: { customerId: null } });
      }
      await prisma.telegramRecipient.update({
        where: { id: rec.id },
        data: { customerId: customer.id, allowOrders: true },
      });
      await tgSendRich(chatId, {
        text: `✅ Уведомления подключены для номера <b>${normalized}</b>.`,
        reply_markup: { remove_keyboard: true },
      });
      return res.status(200).json({ ok: true });
    }

    // 2) Гейт: пока НЕ подключён — разрешаем только /start и контакт
    const isConnected = !!rec.customerId && !!rec.allowOrders;
    if (!isConnected && !isStartText(text)) {
      await showStartGate(chatId);
      return res.status(200).json({ ok: true });
    }

    // 3) /start — deep-link или без
    if (isStartText(text)) {
      const token = text.split(/\s+/)[1];
      if (token && LINK_SECRET) {
        try {
          const payload = jwt.verify(token, LINK_SECRET) as any;
          if (payload?.sub === 'tg_link' && payload?.customerId) {
            const existed = await prisma.telegramRecipient.findFirst({ where: { customerId: String(payload.customerId) } });
            if (existed && existed.id !== rec.id) {
              await prisma.telegramRecipient.update({ where: { id: existed.id }, data: { customerId: null } });
            }
            await prisma.telegramRecipient.update({
              where: { id: rec.id },
              data: { customerId: String(payload.customerId), allowOrders: true },
            });
            await tgSendMessage(chatId, '✅ Уведомления по заказам подключены.');
          } else {
            await tgSendMessage(chatId, '❗️ Ссылка устарела или недействительна. Откройте клавиатуру и нажмите «📱 Поделиться телефоном».');
          }
        } catch {
          await tgSendMessage(chatId, '❗️ Ссылка устарела или недействительна. Откройте клавиатуру и нажмите «📱 Поделиться телефоном».');
        }
        return res.status(200).json({ ok: true });
      }

      // /start без токена
      if (!isConnected) {
        await showStartGate(chatId);
      } else {
        await tgSendMessage(chatId, 'Вы уже подключены ✅. Команды: /orders /help /stop');
      }
      return res.status(200).json({ ok: true });
    }

    // ===== ниже — уже после подключения =====

    // /id
    if (isCommand(text, 'id')) {
      await tgSendMessage(chatId, `ℹ️ Ваш chat_id: <code>${chatId}</code>${username ? `\nusername: @${username}` : ''}`);
      return res.status(200).json({ ok: true });
    }

    // /orders — последние 5
    if (isCommand(text, 'orders')) {
      if (!rec.customerId) { await showStartGate(chatId); return res.status(200).json({ ok: true }); }
      const orders = await prisma.order.findMany({
        where: { customerId: rec.customerId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { items: true },
      });
      if (!orders.length) { await tgSendMessage(chatId, 'Заказов пока нет.'); return res.status(200).json({ ok: true }); }
      const statusMap: Record<string, string> = { new:'Новый', awaiting_payment:'Ожидает оплаты', paid:'Оплачено', completed:'Завершён' };
      const lines = orders.map(o => {
        const items = (o.items||[]).map(it=>{
          const unit=(it.unit||'pcs').toLowerCase();
          const qty=unit==='kg' ? `${(Number(it.quantity)/1000).toFixed(2)} кг` : `${Number(it.quantity)} шт`;
          return `• ${it.productName} — ${qty}`;
        }).join('\n');
        return `#${String(o.id).slice(0,8)} — ${new Date(o.createdAt).toLocaleString('ru-RU')}\nСтатус: <b>${statusMap[o.status]||o.status}</b>, сумма: <b>${o.totalRub??0} ₽</b>\n${items}`;
      });
      await tgSendMessage(chatId, lines.join('\n\n'));
      return res.status(200).json({ ok: true });
    }

    // Админ-команды
    const isAdmin = rec.isAdmin || shouldBeAdmin({ chatId, username });

    if (isCommand(text, 'admins')) {
      if (!isAdmin) { await tgSendMessage(chatId, 'Недостаточно прав.'); return res.status(200).json({ ok: true }); }
      const admins = await prisma.telegramRecipient.findMany({ where: { isAdmin: true } });
      const list = admins.map(a => `• ${a.chatId}${a.username ? ` (@${a.username})` : ''}${a.customerId ? ` [customer:${a.customerId}]` : ''}`).join('\n') || '— пусто —';
      await tgSendMessage(chatId, `<b>Админы (${admins.length})</b>\n${list}`);
      return res.status(200).json({ ok: true });
    }

    if (/^\/admin_add_id\s+(-?\d+)\s*$/i.test(text)) {
      if (!isAdmin) { await tgSendMessage(chatId, 'Недостаточно прав.'); return res.status(200).json({ ok: true }); }
      const id = text.split(/\s+/)[1];
      let target = await prisma.telegramRecipient.findUnique({ where: { chatId: id } });
      if (!target) target = await prisma.telegramRecipient.create({ data: { chatId: id, isAdmin: true, allowOrders: true } });
      else if (!target.isAdmin) await prisma.telegramRecipient.update({ where: { id: target.id }, data: { isAdmin: true } });
      await tgSendMessage(chatId, `✅ Админ добавлен: ${id}${target.username ? ` (@${target.username})` : ''}`);
      return res.status(200).json({ ok: true });
    }

    if (/^\/admin_remove_id\s+(-?\d+)\s*$/i.test(text)) {
      if (!isAdmin) { await tgSendMessage(chatId, 'Недостаточно прав.'); return res.status(200).json({ ok: true }); }
      const id = text.split(/\s+/)[1];
      const target = await prisma.telegramRecipient.findUnique({ where: { chatId: id } });
      if (!target) { await tgSendMessage(chatId, `Не найден получатель с chat_id ${id}`); return res.status(200).json({ ok: true }); }
      if (target.isAdmin) await prisma.telegramRecipient.update({ where: { id: target.id }, data: { isAdmin: false } });
      await tgSendMessage(chatId, `✅ Админ снят: ${id}${target.username ? ` (@${target.username})` : ''}`);
      return res.status(200).json({ ok: true });
    }

    if (/^\/admin_add_phone\s+([\s\S]+)$/i.test(text)) {
      if (!isAdmin) { await tgSendMessage(chatId, 'Недостаточно прав.'); return res.status(200).json({ ok: true }); }
      const rawPhone = text.split(/\s+/)[1] || '';
      const phone = normalizePhone(rawPhone);
      if (!phone) { await tgSendMessage(chatId, 'Укажите телефон в формате +7XXXXXXXXXX'); return res.status(200).json({ ok: true }); }
      const customer = await findOrCreateCustomerByPhone(phone);
      const recipients = await prisma.telegramRecipient.findMany({ where: { customerId: customer.id } });
      if (!recipients.length) { await tgSendMessage(chatId, `Телефон <b>${phone}</b> ещё не подключил бота (нет chat_id). Попросите нажать Start.`); return res.status(200).json({ ok: true }); }
      for (const r of recipients) if (!r.isAdmin) await prisma.telegramRecipient.update({ where: { id: r.id }, data: { isAdmin: true } });
      await tgSendMessage(chatId, `✅ Админ-права выданы для телефона <b>${phone}</b> (${recipients.length} чат(а)).`);
      return res.status(200).json({ ok: true });
    }

    if (/^\/admin_remove_phone\s+([\s\S]+)$/i.test(text)) {
      if (!isAdmin) { await tgSendMessage(chatId, 'Недостаточно прав.'); return res.status(200).json({ ok: true }); }
      const rawPhone = text.split(/\s+/)[1] || '';
      const phone = normalizePhone(rawPhone);
      if (!phone) { await tgSendMessage(chatId, 'Укажите телефон в формате +7XXXXXXXXXX'); return res.status(200).json({ ok: true }); }
      const customer = await findOrCreateCustomerByPhone(phone);
      const recipients = await prisma.telegramRecipient.findMany({ where: { customerId: customer.id } });
      if (!recipients.length) { await tgSendMessage(chatId, `Нет подключений для телефона <b>${phone}</b>.`); return res.status(200).json({ ok: true }); }
      for (const r of recipients) if (r.isAdmin) await prisma.telegramRecipient.update({ where: { id: r.id }, data: { isAdmin: false } });
      await tgSendMessage(chatId, `✅ Админ-права сняты для телефона <b>${phone}</b> (${recipients.length} чат(а)).`);
      return res.status(200).json({ ok: true });
    }

    // /stop /help
    if (isCommand(text, 'stop')) {
      await prisma.telegramRecipient.update({ where: { id: rec.id }, data: { allowOrders: false } });
      await tgSendMessage(chatId, '⛔️ Уведомления отключены. Включить снова: /start.');
      return res.status(200).json({ ok: true });
    }

    if (isCommand(text, 'help')) {
      await tgSendMessage(
        chatId,
        'Команды:\n' +
          '/orders — последние заказы\n' +
          '/id — показать мой chat_id\n' +
          '/stop — отключить уведомления\n' +
          '/help — помощь'
      );
      return res.status(200).json({ ok: true });
    }

    // Любая прочая команда после подключения
    if (/^\/\w+/.test(text)) {
      await tgSendMessage(chatId, 'Неизвестная команда. Доступно: /orders /help /stop');
      return res.status(200).json({ ok: true });
    }

    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Telegram webhook error', e);
    return res.status(200).json({ ok: true });
  }
}
