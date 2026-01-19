// lib/adminAudit.ts
import prisma from './prisma';

type AuditMeta = { ip?: string | null; ua?: string | null };

export async function audit(
  actorId: string,
  action: string,
  targetType: string,
  targetId?: string | null,
  payload?: any,
  meta?: AuditMeta
) {
  try {
    await prisma.adminAuditLog.create({
      data: {
        actorId,
        action,
        targetType,
        targetId: targetId ?? null,
        ip: meta?.ip ?? null,
        userAgent: meta?.ua ?? null,
        payload: payload ?? null,
      },
    });
  } catch {
    // Не роняем основной поток из-за аудита
  }
}
