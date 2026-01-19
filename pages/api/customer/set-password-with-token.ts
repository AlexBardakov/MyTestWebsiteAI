import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "../../../lib/prisma";
import { verifyResetToken } from "../../../lib/tokens";
import { hashPassword } from "../../../lib/passwords";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { token, password } = req.body || {};
  if (!token || typeof token !== "string") return res.status(400).json({ error: "token required" });
  if (!password || String(password).length < 6) return res.status(400).json({ error: "Пароль слишком короткий (мин. 6 символов)" });

  const payload = verifyResetToken(token);
  if (!payload) return res.status(400).json({ error: "Неверный или истёкший токен" });

  const hash = await hashPassword(String(password));
  const updated = await prisma.customer.update({
    where: { id: payload.uid },
    data: { passwordHash: hash },
    select: { id: true, email: true, phone: true, name: true },
  });

  return res.status(200).json({ ok: true, user: updated });
}
