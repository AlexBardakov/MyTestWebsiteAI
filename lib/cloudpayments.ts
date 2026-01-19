// lib/cloudpayments.ts
import { createHmac, timingSafeEqual } from 'crypto';
import crypto from 'crypto';

const API_URL = 'https://api.cloudpayments.ru';

const PUBLIC_ID =
  process.env.CLOUDPAYMENTS_PUBLIC_ID ||
  process.env.CP_PUBLIC_ID ||
  '';
const API_SECRET =
  process.env.CLOUDPAYMENTS_API_SECRET ||
  process.env.CP_API_SECRET ||
  '';

if (!PUBLIC_ID || !API_SECRET) {
  // не падаем на импорте — просто предупредим
  console.warn('[cloudpayments] PUBLIC_ID / API_SECRET не заданы — платёжные ссылки работать не будут');
}

export type CPCreateInvoiceInput = {
  Amount: number;                  // сумма в рублях (десятичное число)
  Currency?: 'RUB' | 'USD' | 'EUR' | 'GBP';
  Description: string;
  Email?: string;
  InvoiceId?: string;              // номер заказа/брони в вашей системе
  AccountId?: string;              // идентификатор клиента в вашей системе
  RequireConfirmation?: boolean;   // DMS (обычно false)
  SendEmail?: boolean;             // слать письмо со ссылкой (обычно false)
  SuccessUrl?: string;             // куда редиректить после успешной оплаты
  FailUrl?: string;                // куда редиректить после неуспеха
  NotificationUrl?: string;        // URL вебхука
  JsonData?: any;                  // доп.данные
};

/**
 * Создать платёжную ссылку CloudPayments (orders/create).
 * Возвращает { url, model }.
 */
export async function cpCreateInvoice(input: CPCreateInvoiceInput) {
  const body = JSON.stringify({
    Amount: input.Amount,
    Currency: input.Currency ?? 'RUB',
    Description: input.Description,
    Email: input.Email,
    RequireConfirmation: input.RequireConfirmation ?? false,
    SendEmail: input.SendEmail ?? false,
    InvoiceId: input.InvoiceId,
    AccountId: input.AccountId,
    JsonData: input.JsonData,
    SuccessUrl: input.SuccessUrl,
    FailUrl: input.FailUrl,
    NotificationUrl: input.NotificationUrl,
  });

  const r = await fetch(`${API_URL}/orders/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Basic ' + Buffer.from(`${PUBLIC_ID}:${API_SECRET}`).toString('base64'),
    },
    body,
  });

  const j = await r.json().catch(() => ({} as any));
  if (!r.ok || !j?.Success) {
    const msg = j?.Message || 'CloudPayments API error';
    throw new Error(`[CloudPayments] ${msg}`);
  }

  // разные варианты поля ссылки в ответе
  const url: string =
    j?.Model?.Url || j?.Model?.url || j?.Model?.ConfirmationUrl ||
    j?.model?.Url || j?.model?.url || j?.model?.ConfirmationUrl ||
    j?.Url || j?.url || '';

  if (!url) throw new Error('CloudPayments returned no Url');

  return { url, model: j.Model };
}

/**
 * Проверка подписи вебхука (X-Content-HMAC / Content-HMAC, base64).
 */
export function verifyWebhookBase64(rawBody: string, header?: string | null): boolean {
  const secret = process.env.CLOUDPAYMENTS_API_SECRET || '';
  if (!secret) return false;
  if (!header) return false;
  try {
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(Buffer.from(rawBody, 'utf8'));
    const digest = hmac.digest('base64');

    // сравниваем безопасно, без утечки времени
    const a = Buffer.from(digest);
    const b = Buffer.from(header);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
