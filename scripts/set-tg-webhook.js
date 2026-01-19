// scripts/set-tg-webhook.js
require('dotenv').config();
const https = require('https');

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const domain = (process.env.SITE_PUBLIC_URL || 'https://fourkings.ru').replace(/\/+$/, '');

if (!token || !secret) {
  console.error('TELEGRAM_BOT_TOKEN или TELEGRAM_WEBHOOK_SECRET отсутствует в .env');
  process.exit(1);
}

const webhookUrl = `${domain}/api/telegram/webhook/${secret}`;
const body = JSON.stringify({ url: webhookUrl, allowed_updates: ['message'] });

const url = new URL(`https://api.telegram.org/bot${token}/setWebhook`);
const req = https.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, res => {
  let data = '';
  res.on('data', c => (data += c));
  res.on('end', () => {
    try { console.log('SetWebhook:', JSON.parse(data)); }
    catch { console.log('SetWebhook raw:', data); }
  });
});

req.on('error', err => console.error('HTTPS error:', err));
req.write(body);
req.end();
