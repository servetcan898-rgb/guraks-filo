require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { hashPassword } = require('./services/auth');

const prisma = new PrismaClient();

async function main() {
  const [, , rawUsername, rawPassword, ...nameParts] = process.argv;
  const username = String(rawUsername || '').trim().toLowerCase();
  const password = String(rawPassword || '');
  const name = nameParts.join(' ').trim() || username;

  if (username.length < 3 || password.length < 4) {
    console.error('Kullanim: node createAdmin.js <kullaniciAdi> <sifre> "<Ad Soyad>"');
    console.error('Kullanici adi en az 3, sifre en az 4 karakter olmalidir.');
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    await prisma.user.update({
      where: { username },
      data: {
        name,
        role: 'admin',
        passwordHash: hashPassword(password),
        isActive: true,
      },
    });
    console.log(`Tam Yetkili kullanici guncellendi: @${username} (${name})`);
  } else {
    await prisma.user.create({
      data: {
        username,
        name,
        role: 'admin',
        passwordHash: hashPassword(password),
        assignedVehicleIds: '[]',
        isActive: true,
      },
    });
    console.log(`Tam Yetkili kullanici olusturuldu: @${username} (${name})`);
  }
}

main()
  .catch((err) => {
    console.error('Hata:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
