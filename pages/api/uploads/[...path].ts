// pages/api/uploads/[...path].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';

export const config = {
  api: { bodyParser: false },
};

function extToMime(ext: string) {
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.gif':
      return 'image/gif';
    case '.webp':
      return 'image/webp';
    case '.svg':
      return 'image/svg+xml';
    case '.avif':
      return 'image/avif';
    default:
      return 'application/octet-stream';
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // /api/uploads/<...path> → маппим в /public/uploads/<...path>
  const parts = req.query.path;
  const rel = Array.isArray(parts) ? parts.join('/') : String(parts || '');

  // защита от выходов за директорию
  const safeRel = rel.replace(/\.\./g, '').replace(/^\/+/, '');
  const filePath = path.join(process.cwd(), 'public', 'uploads', safeRel);

  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Not found' });
    return;
  }

  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    res.status(404).json({ error: 'Not found' });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.setHeader('Content-Type', extToMime(ext));
  // кэшируем статику агрессивно
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    res.status(500).end('Read error');
  });
  stream.pipe(res);
}