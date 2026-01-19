// lib/bootstrap.ts
const isProd = process.env.NODE_ENV === 'production';

// Список обязательных секретов на проде.
// Добавляй сюда интеграции по мере включения (SMTP, CP, Telegram и т.д.)
const REQUIRED_ENV_IN_PROD = [
  'CUSTOMER_JWT_SECRET',
  // 'CP_PUBLIC_ID',        // когда подключим CloudPayments
  // 'CP_API_SECRET',
  // 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', // если используешь почту на проде
];

export function verifyEnv() {
  if (!isProd) return; // в dev не блокируем
  const missing = REQUIRED_ENV_IN_PROD.filter((k) => !process.env[k] || String(process.env[k]).trim() === '');
  if (missing.length) {
    // Бросаем ошибку на старте — лучше упасть сразу, чем работать в небезопасном режиме
    throw new Error(
      `Missing required env variables in production: ${missing.join(', ')}. ` +
      `Set them in .env or hosting configuration.`,
    );
  }
}
