// pages/api/orders/by-id.ts
import type { NextApiRequest, NextApiResponse } from "next";
import prisma from "../../../lib/prisma";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const id = String(req.query.id || req.query.orderId || req.query.invoiceId || "").trim();
  if (!id) return res.status(400).json({ error: "id required" });

  // Отдаём только минимум публичной информации
  const o = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      createdAt: true,
      status: true,
      totalRub: true,
      paymentLink: true,
    },
  });

  if (!o) return res.status(404).json({ error: "not found" });
  return res.status(200).json(o);
}
