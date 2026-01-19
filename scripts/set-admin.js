// scripts/set-admin.js
// Запуск: node scripts/set-admin.js email@example.com
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  const email = process.argv[2];
  if (!email) {
    console.error('Usage: node scripts/set-admin.js email@example.com');
    process.exit(1);
  }
  const user = await prisma.customer.findFirst({ where: { email: email.toLowerCase() } });
  if (!user) {
    console.error('Customer not found:', email);
    process.exit(2);
  }
  await prisma.customer.update({
    where: { id: user.id },
    data: { role: 'ADMIN' },
  });
  console.log('OK. Role=ADMIN set for', email);
  await prisma.$disconnect();
})().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(3);
});
