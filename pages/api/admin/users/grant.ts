// pages/api/admin/users/grant.ts
import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "../../../../lib/prisma";          // ↑↑↑ 4 уровня вверх
import { ROLE_OPTIONS } from "../../../../lib/discounts";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const key = req.headers["x-admin-key"];
  if (!key || String(key) !== (process.env.ADMIN_BOOTSTRAP_KEY || "")) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { email, phone, role } = req.body || {};
  if (!email && !phone) return res.status(400).json({ error: "email или phone обязателен" });

  const newRole = ROLE_OPTIONS.includes(String(role).toUpperCase() as any) ? String(role).toUpperCase() : "ADMIN";

  const user = await prisma.customer.findFirst({
    where: { OR: [{ email: email || undefined }, { phone: phone || undefined }] },
  });

  if (user) {
    const updated = await prisma.customer.update({ where: { id: user.id }, data: { role: newRole } });
    return res.status(200).json({ ok: true, user: { id: updated.id, email: updated.email, phone: updated.phone, role: updated.role } });
  } else {
    const created = await prisma.customer.create({
      data: { email: email || null, phone: phone || null, role: newRole, name: null, discountPercent: 0 },
    });
    return res.status(201).json({ ok: true, user: { id: created.id, email: created.email, phone: created.phone, role: created.role } });
  }
}
