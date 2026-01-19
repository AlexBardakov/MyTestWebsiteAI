// pages/api/whoami.ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { getAdminPrincipal, isAdmin } from '../../lib/isAdmin';
import { getCustomerFromReq } from '../../lib/customerAuth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const admin = await getAdminPrincipal(req, res);
    const customer = await getCustomerFromReq(req);

    return res.status(200).json({
      ok: true,
      isAdmin: !!admin,
      user: customer
        ? {
            id: customer.id,
            name: customer.name || null,
            email: customer.email || null,
            role: admin ? 'ADMIN' : (customer as any).role || 'CUSTOMER',
          }
        : null,
    });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || 'Server error' });
  }
}
