// pages/api/admin/inventory/sync-sigma.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';

const TMP = path.resolve(process.cwd(), 'tmp');
const LOCK = path.join(TMP, 'sigma-sync.lock');

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');

  // GET — статус запущенности
  if (req.method === 'GET') {
    try {
      fs.mkdirSync(TMP, { recursive: true });
    } catch {}
    const running = fs.existsSync(LOCK);
    return res.status(200).json({ running });
  }

  // POST — старт синхронизации (в фоне)
  if (req.method === 'POST') {
    try {
      fs.mkdirSync(TMP, { recursive: true });
    } catch {}

    if (fs.existsSync(LOCK)) {
      return res.status(409).json({ error: 'Синхронизация уже запущена' });
    }

    // ставим лок
    fs.writeFileSync(LOCK, String(Date.now()));

    const scriptPath = path.resolve(process.cwd(), 'scripts', 'syncSigma.js');

    // Детачим процесс, чтобы API сразу вернул ответ
    const child = spawn(process.execPath, [scriptPath], {
      detached: true,
      stdio: 'ignore', // без логов в API-процессе
      env: {
        ...process.env,
        LOCK_FILE: LOCK,
        // можно переопределять тут:
        // SIGMA_LOGIN: process.env.SIGMA_LOGIN || '',
        // SIGMA_PASSWORD: process.env.SIGMA_PASSWORD || '',
        // SIGMA_WAREHOUSE: process.env.SIGMA_WAREHOUSE || '',
        // SIGMA_WAREHOUSE_REQUIRED: process.env.SIGMA_WAREHOUSE_REQUIRED || '1',
        // SIGMA_EXPORT_URL: process.env.SIGMA_EXPORT_URL || '',
        // SITE_BASE: process.env.SITE_BASE || 'http://localhost:3000',
      },
    });

    child.unref();

    return res.status(200).json({ started: true });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
}
