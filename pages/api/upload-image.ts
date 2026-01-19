// pages/api/upload-image.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import formidable, { File } from 'formidable';
import { mkdirSync, renameSync } from 'fs';
import path from 'path';

export const config = { api: { bodyParser: false } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const uploadDir = path.join(process.cwd(), 'public', 'uploads', new Date().toISOString().slice(0, 10));
  mkdirSync(uploadDir, { recursive: true });

  const form = formidable({ multiples: true, maxFileSize: 10 * 1024 * 1024 });
  form.parse(req, (err, _fields, files) => {
    if (err) return res.status(400).json({ error: 'Upload error', details: String(err) });

    // Принимаем либо files.file, либо files.image
    const raw = (files as any).file ?? (files as any).image;
    const arr: File[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
    if (!arr.length) return res.status(400).json({ error: 'No file' });

    const urls: string[] = [];

    for (const f of arr) {
      const ext = path.extname(f.originalFilename || '').toLowerCase() || '.png';
      const safeName = (f.newFilename || 'img') + ext; // formidable генерит уникальный newFilename
      const dst = path.join(uploadDir, safeName);
      renameSync((f as any).filepath, dst);

      // Превращаем абсолютный путь в публичный URL под /public
      const publicUrl = dst.replace(path.join(process.cwd(), 'public'), '').replace(/\\/g, '/');
      urls.push(publicUrl);
    }

    if (urls.length === 1) return res.status(200).json({ url: urls[0], urls });
    return res.status(200).json({ urls });
  });
}
