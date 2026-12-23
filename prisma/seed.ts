import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const bootstrapPassword = process.env.SEED_DEFAULT_PASSWORD;
  if (!bootstrapPassword) {
    throw new Error('Set SEED_DEFAULT_PASSWORD in environment before running prisma/seed.ts');
  }
  const passwordHash = await bcrypt.hash(bootstrapPassword, 12);

  // 1. Seed Core Roles & Users
  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@lsusrilanka.lk' },
    update: {},
    create: {
      email: 'admin@lsusrilanka.lk',
      passwordHash,
      displayName: 'LSU System Administrator',
      role: 'SUPER_ADMIN',
      verificationStatus: 'VERIFIED',
      studentIndexNumber: 'SLLC/ADMIN/0001',
      emailVerifiedAt: new Date(),
    },
  });

  const execPresident = await prisma.user.upsert({
    where: { email: 'president@lsusrilanka.lk' },
    update: {},
    create: {
      email: 'president@lsusrilanka.lk',
      passwordHash,
      displayName: 'Kavindu Jayawardena',
      role: 'EXECUTIVE_COMMITTEE',
      verificationStatus: 'VERIFIED',
      studentIndexNumber: 'SLLC/2024/0101',
      emailVerifiedAt: new Date(),
    },
  });

  const editor = await prisma.user.upsert({
    where: { email: 'editor@lsusrilanka.lk' },
    update: {},
    create: {
      email: 'editor@lsusrilanka.lk',
      passwordHash,
      displayName: 'Roshan Fernando',
      role: 'EDITORIAL_BOARD',
      verificationStatus: 'VERIFIED',
      studentIndexNumber: 'SLLC/2024/0204',
      emailVerifiedAt: new Date(),
    },
  });

  const eventsLead = await prisma.user.upsert({
    where: { email: 'events@lsusrilanka.lk' },
    update: {},
    create: {
      email: 'events@lsusrilanka.lk',
      passwordHash,
      displayName: 'Nethmi Senanayake',
      role: 'EVENTS_ORGANIZER',
      verificationStatus: 'VERIFIED',
      studentIndexNumber: 'SLLC/2024/0118',
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.user.upsert({
    where: { email: 'shop@lsusrilanka.lk' },
    update: {},
    create: {
      email: 'shop@lsusrilanka.lk',
      passwordHash,
      displayName: 'Dilani Ratnayake',
      role: 'SHOP_MANAGER',
      verificationStatus: 'VERIFIED',
      studentIndexNumber: 'SLLC/2024/0145',
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.user.upsert({
    where: { email: 'student@lsusrilanka.lk' },
    update: {},
    create: {
      email: 'student@lsusrilanka.lk',
      passwordHash,
      displayName: 'Amina Farook',
      role: 'STUDENT_MEMBER',
      verificationStatus: 'VERIFIED',
      studentIndexNumber: 'SLLC/2026/0412',
      emailVerifiedAt: new Date(),
    },
  });

  // 2. Seed Trilingual Notices (EN / SI / TA)
  await prisma.notice.upsert({
    where: { slug: 'agm-2026-official-notice' },
    update: {},
    create: {
      slug: 'agm-2026-official-notice',
      category: 'ELECTION',
      status: 'PUBLISHED',
      titleEn: 'Annual General Meeting 2026 & Nomination Guidelines',
      titleSi: '2026 වාර්ෂික මහා සභා රැස්වීම සහ නාමයෝජනා මාර්ගෝපදේශ',
      titleTa: '2026 வருடாந்த பொதுக் கூட்டம் மற்றும் வேட்புமனு வழிகாட்டுதல்கள்',
      bodyEn: 'Notice is hereby given that the Annual General Meeting of the Law Students Union of Sri Lanka will convene on 28 December 2026 at the Main Auditorium, Sri Lanka Law College.',
      bodySi: 'ශ්‍රී ලංකා නීති ශිෂ්‍ය සංගමයේ 2026 වාර්ෂික මහා සභා රැස්වීම දෙසැම්බර් 28 වන දින ශ්‍රී ලංකා නීති විද්‍යාලීය ප්‍රධාන ශාලාවේදී පැවැත්වේ.',
      bodyTa: 'இலங்கை சட்ட மாணவர் சங்கத்தின் 2026 வருடாந்த பொதுக் கூட்டம் டிசம்பர் 28 அன்று இலங்கை சட்டக் கல்லூரி பிரதான மண்டபத்தில் நடைபெறும்.',
      publishedAt: new Date(),
      authorId: execPresident.id,
      approvedBy: superAdmin.id,
    },
  });

  // 3. Seed Publications
  await prisma.publication.upsert({
    where: { slug: 'sllsr-vol-28' },
    update: {},
    create: {
      slug: 'sllsr-vol-28',
      category: 'LAW_REVIEWS',
      accessLevel: 'FREE',
      status: 'PUBLISHED',
      titleEn: "Sri Lanka Law Students' Review — Vol. XXVIII",
      titleSi: 'ශ්‍රී ලංකා නීති ශිෂ්‍ය සමාලෝචනය — XXVIII වෙළුම',
      titleTa: 'இலங்கை சட்ட மாணவர் சஞ்சிகை — தொகுதி XXVIII',
      excerptEn: 'Peer-reviewed analysis of constitutional amendments, digital privacy legislation, and commercial arbitration in South Asia.',
      authorName: 'LSU Editorial Board',
      readTime: '18 min read',
      publishedLabel: 'Oct 2026',
      pdfS3Key: 'publications/2026/sllsr-vol-28.pdf',
      authorId: editor.id,
    },
  });

  // 4. Seed LKR Shop Products & Variants
  const hoodie = await prisma.product.upsert({
    where: { slug: 'lsu-official-crimson-hoodie' },
    update: {},
    create: {
      slug: 'lsu-official-crimson-hoodie',
      category: 'APPAREL',
      nameEn: 'LSU Official Crimson Hoodie',
      nameSi: 'LSU නිල රතු හුඩී',
      nameTa: 'LSU அதிகாரப்பூர்வ ஹூடி',
      priceLkr: 4800,
      accentHex: '#8B0000',
      active: true,
    },
  });

  await prisma.productVariant.upsert({
    where: { sku: 'LSU-HOODIE-M' },
    update: {},
    create: {
      productId: hoodie.id,
      sku: 'LSU-HOODIE-M',
      label: 'M',
      stockCount: 40,
    },
  });

  // 5. Seed Events
  await prisma.event.upsert({
    where: { slug: 'national-moot-court-2026' },
    update: {},
    create: {
      slug: 'national-moot-court-2026',
      category: 'MOOT_COURT',
      status: 'UPCOMING',
      titleEn: 'National Moot Court Competition 2026',
      titleSi: 'ජාතික ආදර්ශ අධිකරණ තරඟාවලිය 2026',
      titleTa: 'தேசிய மாதிரி நீதிமன்றப் போட்டி 2026',
      descEn: "Sri Lanka's premier inter-university advocacy competition judged by sitting Justices and President's Counsel.",
      eventDate: new Date('2027-01-16T08:30:00+05:30'),
      eventDateLabel: '16',
      eventMonthLabel: 'JAN',
      timeLabel: '08:30 AM – 05:30 PM',
      venueEn: 'Supreme Court Complex & Law College, Hulftsdorp',
      capacity: 250,
      organizerId: eventsLead.id,
    },
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
