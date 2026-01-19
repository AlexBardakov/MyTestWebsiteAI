// lib/prisma.ts
import { PrismaClient } from '@prisma/client';
import { verifyEnv } from './bootstrap';

verifyEnv();

// В next.js в dev среде модуль может пересоздаваться — кешируем клиент в глобале
const globalForPrisma = global as unknown as { prisma?: PrismaClient };

const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    // можно включить логирование в dev по вкусу:
    // log: ['query', 'error', 'warn'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
