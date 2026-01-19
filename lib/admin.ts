// lib/admin.ts
import prisma from './prisma';

export function isEmailInAdminEnv(email?: string | null) {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

// Возвращает объект пользователя, если у него есть права ADMIN (по БД или по ADMIN_EMAILS)
export async function ensureAdminAccessBySession(session: any) {
  const email = session?.user?.email as string | undefined;
  if (!email) return null;

  const envAdmin = isEmailInAdminEnv(email);
  const me = await prisma.customer.findFirst({ where: { email } });

  if (envAdmin) {
    // доступ есть даже если в БД роль ещё не проставлена
    return me ?? { id: 'env-admin', email, role: 'ADMIN', name: session?.user?.name || null };
  }
  if (me?.role === 'ADMIN') return me;

  return null;
}
