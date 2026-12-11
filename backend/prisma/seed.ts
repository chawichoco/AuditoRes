import { PrismaClient } from '@prisma/client';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import * as bcrypt from 'bcryptjs';

function createAdapter() {
  const url = new URL(process.env.DATABASE_URL || 'mysql://root:password@localhost:3306/auditores');
  return new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
    connectionLimit: 5,
  });
}
const prisma = new PrismaClient({ adapter: createAdapter() });

async function main() {
  const adminRole = await prisma.role.upsert({ where: { role_name: 'admin' }, update: {}, create: { role_name: 'admin', description: 'Approves/rejects reservations and manages blocked schedules and users.' } });
  await prisma.role.upsert({ where: { role_name: 'user' }, update: {}, create: { role_name: 'user', description: 'Requests and manages own auditorium reservations.' } });
  const email = (process.env.ADMIN_EMAIL || 'admin@auditores.test').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'ChangeMe123!';
  await prisma.user.upsert({
    where: { email },
    update: { is_active: true, account_status: 'APPROVED' },
    create: {
      first_name: process.env.ADMIN_FIRST_NAME || 'AuditoRes',
      last_name: process.env.ADMIN_LAST_NAME || 'Administrator',
      email,
      password: await bcrypt.hash(password, 10),
      role_id: adminRole.role_id,
      is_active: true,
      account_status: 'APPROVED',
    },
  });
  console.log(`Seeded roles and admin account: ${email}`);
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
