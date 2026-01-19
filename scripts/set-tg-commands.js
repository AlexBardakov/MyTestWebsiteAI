// scripts/set-tg-commands.js
require('dotenv').config();
const https = require('https');

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN отсутствует');
  process.exit(1);
}

const body = JSON.stringify({
  commands: [
    { command: 'start',  description: 'Подключить уведомления' },
    { command: 'orders', description: 'Показать последние заказы' },
    { command: 'id',     description: 'Показать мой chat_id' },
    { command: 'help',   description: 'Помощь' },
    { command: 'stop',   description: 'Отключить уведомления' },
    // Админ-утилиты (видны всем, работают только у админов)
    { command: 'admins',              description: 'Список админов' },
    { command: 'admin_add_id',        description: 'Выдать права по chat_id' },
    { command: 'admin_remove_id',     description: 'Снять права по chat_id' },
    { command: 'admin_add_phone',     description: 'Выдать права по телефону' },
    { command: 'admin_remove_phone',  description: 'Снять права по телефону' }
  ],
  scope: { type: 'default' },
  language_code: 'ru'
});

const url = new URL(`https://api.telegram.org/bot${token}/setMyCommands`);
const req = https.request(
  url,
  { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } },
  res => {
    let data = ''; res.on('data', c => data += c);
    res.on('end', () => console.log('setMyCommands:', data));
  }
);
req.on('error', console.error);
req.write(body);
req.end();
