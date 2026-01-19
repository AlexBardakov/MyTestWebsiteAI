const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
(async () => {
  const admins = await prisma.customer.findMany({
    where: { role: 'ADMIN' },
    select: { id: true, email: true, phone: true, name: true, createdAt: true }
  });
  console.table(admins);
  await prisma.$disconnect();
})();
