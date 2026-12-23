-- LSU Sri Lanka Initial PostgreSQL Migration (0001_init)
-- Generated for Prisma ORM + PostgreSQL 16

CREATE TYPE "UserRole" AS ENUM (
  'GUEST',
  'STUDENT_MEMBER',
  'EDITORIAL_BOARD',
  'EVENTS_ORGANIZER',
  'SHOP_MANAGER',
  'EXECUTIVE_COMMITTEE',
  'SUPER_ADMIN'
);

CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED');
CREATE TYPE "LocaleCode" AS ENUM ('EN', 'SI', 'TA');
CREATE TYPE "NoticeCategory" AS ENUM ('NOTICE', 'CIRCULAR', 'ELECTION', 'WELFARE', 'EXAM');
CREATE TYPE "PublicationCategory" AS ENUM ('LAW_REVIEWS', 'CASE_NOTES', 'NEWSLETTERS', 'PAST_PAPERS');
CREATE TYPE "PublicationAccess" AS ENUM ('FREE', 'MEMBER_ONLY', 'PAID');
CREATE TYPE "PublishStatus" AS ENUM ('DRAFT', 'PENDING_EXEC', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "ProductCategory" AS ENUM ('APPAREL', 'ACCESSORIES', 'STATIONERY', 'LEGAL_GUIDES');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');
CREATE TYPE "FulfillmentStatus" AS ENUM ('PLACED', 'PACKING', 'READY_PICKUP', 'COMPLETED', 'CANCELLED');
CREATE TYPE "EventCategory" AS ENUM ('MOOT_COURT', 'SEMINARS', 'SOCIALS', 'AGM');
CREATE TYPE "EventStatus" AS ENUM ('UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED');
CREATE TYPE "RsvpStatus" AS ENUM ('CONFIRMED', 'WAITLISTED', 'CANCELLED', 'CHECKED_IN');
CREATE TYPE "WelfareCategory" AS ENUM ('ACADEMIC', 'EXAMINATION', 'HARASSMENT', 'FINANCIAL_AID', 'FACILITIES', 'OTHER');
CREATE TYPE "WelfareStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'ESCALATED', 'RESOLVED');

CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "passwordHash" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "role" "UserRole" NOT NULL DEFAULT 'STUDENT_MEMBER',
  "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
  "institution" TEXT DEFAULT 'Sri Lanka Law College',
  "studentIndexNumber" TEXT UNIQUE,
  "batchYear" TEXT,
  "phone" TEXT,
  "idDocumentS3Key" TEXT,
  "emailVerifiedAt" TIMESTAMP(3),
  "preferredLocale" "LocaleCode" NOT NULL DEFAULT 'EN',
  "suspendedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "User_role_verificationStatus_idx" ON "User"("role", "verificationStatus");

CREATE TABLE "RefreshToken" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "tokenHash" TEXT NOT NULL UNIQUE,
  "familyId" TEXT NOT NULL,
  "userAgent" TEXT,
  "ipAddress" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "replacedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Notice" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "category" "NoticeCategory" NOT NULL DEFAULT 'NOTICE',
  "status" "PublishStatus" NOT NULL DEFAULT 'DRAFT',
  "titleEn" TEXT NOT NULL,
  "titleSi" TEXT,
  "titleTa" TEXT,
  "bodyEn" TEXT NOT NULL,
  "bodySi" TEXT,
  "bodyTa" TEXT,
  "attachmentKey" TEXT,
  "publishedAt" TIMESTAMP(3),
  "authorId" TEXT NOT NULL REFERENCES "User"("id"),
  "approvedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Publication" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "category" "PublicationCategory" NOT NULL,
  "accessLevel" "PublicationAccess" NOT NULL DEFAULT 'FREE',
  "status" "PublishStatus" NOT NULL DEFAULT 'DRAFT',
  "titleEn" TEXT NOT NULL,
  "titleSi" TEXT,
  "titleTa" TEXT,
  "excerptEn" TEXT NOT NULL,
  "excerptSi" TEXT,
  "excerptTa" TEXT,
  "authorName" TEXT NOT NULL,
  "readTime" TEXT,
  "publishedLabel" TEXT,
  "priceLkr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "pdfS3Key" TEXT,
  "coverS3Key" TEXT,
  "downloadCount" INTEGER NOT NULL DEFAULT 0,
  "authorId" TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Product" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "category" "ProductCategory" NOT NULL,
  "nameEn" TEXT NOT NULL,
  "nameSi" TEXT,
  "nameTa" TEXT,
  "descEn" TEXT,
  "descSi" TEXT,
  "descTa" TEXT,
  "priceLkr" DECIMAL(12,2) NOT NULL,
  "accentHex" TEXT NOT NULL DEFAULT '#8B0000',
  "imageS3Key" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "ProductVariant" (
  "id" TEXT PRIMARY KEY,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "sku" TEXT NOT NULL UNIQUE,
  "label" TEXT NOT NULL,
  "stockCount" INTEGER NOT NULL DEFAULT 0,
  "reserved" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Order" (
  "id" TEXT PRIMARY KEY,
  "orderNumber" TEXT NOT NULL UNIQUE,
  "userId" TEXT REFERENCES "User"("id"),
  "buyerName" TEXT NOT NULL,
  "buyerEmail" TEXT NOT NULL,
  "buyerPhone" TEXT,
  "subtotalLkr" DECIMAL(12,2) NOT NULL,
  "discountLkr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "totalLkr" DECIMAL(12,2) NOT NULL,
  "promoCode" TEXT,
  "paymentGateway" TEXT NOT NULL DEFAULT 'PAYHERE',
  "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "fulfillmentStatus" "FulfillmentStatus" NOT NULL DEFAULT 'PLACED',
  "gatewayRef" TEXT,
  "idempotencyKey" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Event" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "category" "EventCategory" NOT NULL,
  "status" "EventStatus" NOT NULL DEFAULT 'UPCOMING',
  "titleEn" TEXT NOT NULL,
  "titleSi" TEXT,
  "titleTa" TEXT,
  "descEn" TEXT NOT NULL,
  "descSi" TEXT,
  "descTa" TEXT,
  "eventDate" TIMESTAMP(3) NOT NULL,
  "eventDateLabel" TEXT NOT NULL,
  "eventMonthLabel" TEXT NOT NULL,
  "timeLabel" TEXT NOT NULL,
  "venueEn" TEXT NOT NULL,
  "venueSi" TEXT,
  "venueTa" TEXT,
  "capacity" INTEGER NOT NULL DEFAULT 150,
  "bannerS3Key" TEXT,
  "organizerId" TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "EventRsvp" (
  "id" TEXT PRIMARY KEY,
  "eventId" TEXT NOT NULL REFERENCES "Event"("id") ON DELETE CASCADE,
  "userId" TEXT REFERENCES "User"("id"),
  "attendeeName" TEXT NOT NULL,
  "studentIndex" TEXT NOT NULL,
  "attendeeEmail" TEXT NOT NULL,
  "status" "RsvpStatus" NOT NULL DEFAULT 'CONFIRMED',
  "checkInToken" TEXT NOT NULL UNIQUE,
  "checkedInAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("eventId", "attendeeEmail")
);

CREATE TABLE "WelfareTicket" (
  "id" TEXT PRIMARY KEY,
  "reporterId" TEXT NOT NULL REFERENCES "User"("id"),
  "isAnonymous" BOOLEAN NOT NULL DEFAULT false,
  "category" "WelfareCategory" NOT NULL,
  "subject" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" "WelfareStatus" NOT NULL DEFAULT 'SUBMITTED',
  "resolutionNote" TEXT,
  "escalatedTo" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "AuditLog" (
  "id" TEXT PRIMARY KEY,
  "actorId" TEXT REFERENCES "User"("id"),
  "actorRole" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "resourceType" TEXT NOT NULL,
  "resourceId" TEXT NOT NULL,
  "ipAddress" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
