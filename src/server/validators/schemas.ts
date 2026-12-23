import { z } from 'zod';
import { StaffRole } from '../types/domain.ts';

const safeImageUrlSchema = z
  .string()
  .trim()
  .max(512)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/uploads/') ||
      val.startsWith('/assets/') ||
      /^https:\/\/.+/i.test(val) ||
      /^http:\/\/localhost:\d+\/.+/i.test(val),
    'Image URL must be an https:// URL or a valid uploaded asset path.',
  );

const safeExternalUrlSchema = z
  .string()
  .trim()
  .max(512)
  .refine(
    (val) => val === '' || /^https?:\/\/.+/i.test(val),
    'Registration link must start with https:// or http://.',
  );

const productVariantGroupSchema = z.object({
  label: z.string().trim().min(1, 'Type name is required.').max(60),
  options: z
    .array(z.string().trim().min(1).max(60))
    .min(1, 'Add at least one option.')
    .max(30, 'Maximum 30 options per type.'),
});

const selectedOptionsSchema = z
  .record(z.string().trim().min(1).max(60), z.string().trim().min(1).max(60))
  .optional();

export const staffCreateSchema = z.object({
  email: z.string().trim().email().max(160),
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum([StaffRole.ADMIN, StaffRole.SHOP_OWNER, StaffRole.EDITOR]),
});

export const staffUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    role: z.enum([StaffRole.ADMIN, StaffRole.SHOP_OWNER, StaffRole.EDITOR]).optional(),
    isBlocked: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.role !== undefined ||
      data.isBlocked !== undefined,
    {
      message: 'At least one field (name, role, or isBlocked) must be provided.',
    },
  );

export const articleCreateSchema = z.object({
  title: z.string().trim().min(2).max(220),
  slug: z
    .string()
    .trim()
    .max(160)
    .regex(/^[a-z0-9-]*$/, 'Slug may only contain lowercase letters, numbers, and hyphens.')
    .optional(),
  content: z.string().trim().min(10).max(20000),
  imageUrl: safeImageUrlSchema.nullable().optional(),
  isPublished: z.boolean().default(false),
});

export const articleUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(220).optional(),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(160)
      .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.')
      .optional(),
    content: z.string().trim().min(10).max(20000).optional(),
    imageUrl: safeImageUrlSchema.nullable().optional(),
    isPublished: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one article field must be provided.',
  });

export const productCreateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().min(2).max(2000),
  priceLkr: z.number().finite().positive().max(10_000_000),
  imageUrl: safeImageUrlSchema.nullable().optional(),
  variantGroups: z.array(productVariantGroupSchema).max(10).optional(),
  isActive: z.boolean().default(true),
});

export const productUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().min(2).max(2000).optional(),
    priceLkr: z.number().finite().positive().max(10_000_000).optional(),
    imageUrl: safeImageUrlSchema.nullable().optional(),
    variantGroups: z.array(productVariantGroupSchema).max(10).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one product field must be provided.',
  });

export const imageUploadSchema = z.object({
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  dataBase64: z.string().min(16).max(14_000_000),
});

const safePdfUrlSchema = z
  .string()
  .trim()
  .max(512)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/uploads/') ||
      /^https:\/\/.+/i.test(val) ||
      /^http:\/\/localhost:\d+\/.+/i.test(val),
    'PDF URL must be an https:// URL or a valid uploaded PDF path.',
  );

export const pdfUploadSchema = z.object({
  mimeType: z.literal('application/pdf'),
  dataBase64: z.string().min(16).max(28_000_000),
});

export const eventCreateSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().min(4).max(4000),
  category: z.enum(['Moot Court', 'Seminars', 'Socials', 'AGM']),
  status: z.enum(['UPCOMING', 'COMPLETED', 'CANCELLED']).default('UPCOMING'),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Event date must be YYYY-MM-DD.'),
  timeLabel: z.string().trim().min(2).max(80),
  venue: z.string().trim().min(2).max(220),
  capacity: z.number().int().positive().max(10000),
  imageUrl: safeImageUrlSchema.nullable().optional(),
  registrationUrl: safeExternalUrlSchema.nullable().optional(),
  isPublished: z.boolean().default(true),
});

export const eventUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().min(4).max(4000).optional(),
    category: z.enum(['Moot Court', 'Seminars', 'Socials', 'AGM']).optional(),
    status: z.enum(['UPCOMING', 'COMPLETED', 'CANCELLED']).optional(),
    eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Event date must be YYYY-MM-DD.').optional(),
    timeLabel: z.string().trim().min(2).max(80).optional(),
    venue: z.string().trim().min(2).max(220).optional(),
    capacity: z.number().int().positive().max(10000).optional(),
    imageUrl: safeImageUrlSchema.nullable().optional(),
    registrationUrl: safeExternalUrlSchema.nullable().optional(),
    isPublished: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one event field must be provided.',
  });

export const noticeCreateSchema = z.object({
  title: z.string().trim().min(2).max(200),
  body: z.string().trim().min(4).max(4000),
  category: z.enum(['NOTICE', 'CIRCULAR', 'ELECTION', 'WELFARE', 'EXAM']),
  imageUrl: safeImageUrlSchema.nullable().optional(),
  isPublished: z.boolean().default(true),
});

export const noticeUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    body: z.string().trim().min(4).max(4000).optional(),
    category: z.enum(['NOTICE', 'CIRCULAR', 'ELECTION', 'WELFARE', 'EXAM']).optional(),
    imageUrl: safeImageUrlSchema.nullable().optional(),
    isPublished: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one notice field must be provided.',
  });

export const publicationCreateSchema = z.object({
  title: z.string().trim().min(2).max(220),
  category: z.enum(['Law Reviews', 'Union Notes']),
  excerpt: z.string().trim().min(4).max(4000),
  authorName: z.string().trim().min(2).max(120),
  readTime: z.string().trim().min(2).max(60),
  publishedLabel: z.string().trim().min(2).max(60),
  imageUrl: safeImageUrlSchema.nullable().optional(),
  pdfUrl: safePdfUrlSchema.nullable().optional(),
  isPublished: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
});

export const publicationUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(220).optional(),
    category: z.enum(['Law Reviews', 'Union Notes']).optional(),
    excerpt: z.string().trim().min(4).max(4000).optional(),
    authorName: z.string().trim().min(2).max(120).optional(),
    readTime: z.string().trim().min(2).max(60).optional(),
    publishedLabel: z.string().trim().min(2).max(60).optional(),
    imageUrl: safeImageUrlSchema.nullable().optional(),
    pdfUrl: safePdfUrlSchema.nullable().optional(),
    isPublished: z.boolean().optional(),
    isFeatured: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one publication field must be provided.',
  });

export const buyerDetailsSchema = z.object({
  fullName: z.string().trim().min(2, 'Full Name is required (minimum 2 characters).').max(160),
  institutionName: z
    .string()
    .trim()
    .min(2, 'Institution Name is required (minimum 2 characters).')
    .max(200),
  collegeRegNo: z
    .string()
    .trim()
    .min(2, 'College Registration Number is required.')
    .max(100),
  nationalId: z
    .string()
    .trim()
    .min(5, 'National ID (NIC) / Passport number is required.')
    .max(50),
  contactNumber: z
    .string()
    .trim()
    .min(7, 'WhatsApp or Contact Number is required (minimum 7 digits).')
    .max(40),
  address: z
    .string()
    .trim()
    .min(5, 'Delivery or residential address is required.')
    .max(300),
  email: z.string().trim().email('Please enter a valid email address.').max(160).optional().or(z.literal('')),
});

export const payhereCheckoutSchema = z.object({
  buyer: buyerDetailsSchema,
  items: z
    .array(
      z.object({
        productId: z.string().min(1, 'Product ID is required.'),
        quantity: z.number().int().min(1, 'Quantity must be at least 1.').max(100),
        selectedOptions: selectedOptionsSchema,
      }),
    )
    .min(1, 'Your shopping bag is empty.'),
});

export const bankTransferCheckoutSchema = z.object({
  buyer: buyerDetailsSchema,
  items: z
    .array(
      z.object({
        productId: z.string().min(1, 'Product ID is required.'),
        quantity: z.number().int().min(1, 'Quantity must be at least 1.').max(100),
        selectedOptions: selectedOptionsSchema,
      }),
    )
    .min(1, 'Your shopping bag is empty.'),
  bankTransferRef: z.string().trim().max(100).optional(),
  slipImageUrl: z.string().trim().max(512).optional(),
  slipBase64: z.string().max(8_000_000).optional(),
  markCompleted: z.boolean().default(true),
});

export const slipUploadSchema = z.object({
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  dataBase64: z.string().min(16).max(8_000_000),
});

export const payhereCompleteSchema = z.object({
  orderId: z.string().min(1, 'Order ID is required.'),
  payherePaymentId: z.string().optional(),
  simulateSuccess: z.boolean().optional(),
});

export const orderStatusUpdateSchema = z.object({
  status: z.enum(['PENDING_PAYMENT', 'COMPLETED', 'FAILED', 'CANCELLED']),
});


