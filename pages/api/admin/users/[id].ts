// pages/api/admin/users/[id].ts
import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../../../lib/prisma';
import { isAdmin } from '../../../../lib/isAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await isAdmin(req, res))) return res.status(403).json({ error: 'Forbidden' });

  const id = String(req.query.id || '');

  if (req.method === 'GET') {
    const user = await prisma.customer.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true, updatedAt: true },
    });
    if (!user) return res.status(404).json({ error: 'Not found' });
    return res.status(200).json(user);
  }

  if (req.method === 'PATCH' || req.method === 'PUT') {
    const { name, email, phone, role } = req.body || {};
    const updated = await prisma.customer.update({
      where: { id },
      data: {
        ...(name  !== undefined ? { name: (String(name || '').trim() || null) } : {}),
        ...(email !== undefined ? { email: email ? String(email).toLowerCase().trim() : null } : {}),
        ...(phone !== undefined ? { phone: phone ? String(phone).trim() : null } : {}),
        ...(role  !== undefined ? { role: role === 'ADMIN' ? 'ADMIN' : 'CUSTOMER' } : {}),
      },
      select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true, updatedAt: true },
    });
    return res.status(200).json(updated);
  }

  if (req.method === 'DELETE') {
    await prisma.customer.delete({ where: { id } });
    return res.status(204).end();
  }

  res.setHeader('Allow', ['GET', 'PATCH', 'PUT', 'DELETE']);
  return res.status(405).json({ error: 'Method not allowed' });
}
