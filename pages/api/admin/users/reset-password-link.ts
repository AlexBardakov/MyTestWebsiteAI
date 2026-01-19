import type { NextApiRequest, NextApiResponse } from "next";

import prisma from "../../../../lib/prisma";
import { ensureAdminAccessBySession } from "../../../../lib/admin";
import { makeResetToken } from "../../../../lib/tokens";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const session = await getServerSession(req, res, authOptions as any);
  const me = await ensureAdminAccessBySession(session);
  if (!me) return res.status(403).json({ error: "Forbidden" });

  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { userId, expiresInMinutes = 60 * 24 } = req.body || {};
  if (!userId) return res.status(400).json({ error: "userId required" });

  const u = await prisma.customer.findUnique({ where: { id: String(userId) } });
  if (!u) return res.status(404).json({ error: "User not found" });

  const exp = Date.now() + Math.max(5, Number(expiresInMinutes)) * 60 * 1000;
  const token = makeResetToken({ uid: u.id, exp });
  const base = process.env.SITE_BASE_URL || `https://${req.headers.host}`;
  const url = `${base}/set-password?token=${encodeURIComponent(token)}`;

  return res.status(200).json({ url, exp });
}
