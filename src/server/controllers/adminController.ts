import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { env } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { store } from '../services/store.ts';
import {
  StaffRole,
  toSafeStaffUser,
  type ArticleRecord,
  type EventRecord,
  type NoticeRecord,
  type ProductRecord,
  type ProductVariantGroup,
  type PublicationRecord,
  type StaffUserRecord,
} from '../types/domain.ts';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB

function slugifyTitle(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || `article-${crypto.randomBytes(3).toString('hex')}`;
}

function makeUniqueArticleSlug(desiredSlug: string, excludeId?: string): string {
  let candidate = desiredSlug;
  let suffix = 2;
  while (true) {
    const existing = store.findArticleBySlug(candidate);
    if (!existing || existing.id === excludeId) {
      return candidate;
    }
    candidate = `${desiredSlug.slice(0, 72)}-${suffix}`;
    suffix += 1;
  }
}

function detectImageExtension(buffer: Buffer, declaredMime: 'image/jpeg' | 'image/png' | 'image/webp'): string | null {
  if (declaredMime === 'image/png') {
    const isPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a;
    return isPng ? 'png' : null;
  }
  if (declaredMime === 'image/jpeg') {
    const isJpg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    return isJpg ? 'jpg' : null;
  }
  if (declaredMime === 'image/webp') {
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    return isWebp ? 'webp' : null;
  }
  return null;
}

export function getStaffMe(req: Request, res: Response): void {
  res.json({
    success: true,
    locale: req.locale,
    data: { staff: toSafeStaffUser(req.staff!) },
  });
}

// ---------------------------------------------------------------------------
// Staff User Management (admin only)
// ---------------------------------------------------------------------------

export function listStaffUsers(req: Request, res: Response): void {
  const staff = Array.from(store.staffUsers.values())
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(toSafeStaffUser);
  res.json({
    success: true,
    locale: req.locale,
    data: { staff },
  });
}

export function createStaffUser(req: Request, res: Response): void {
  const { email, name, role } = req.body as {
    email: string;
    name?: string;
    role: StaffRole;
  };

  const normalizedEmail = email.trim().toLowerCase();
  if (store.findStaffByEmail(normalizedEmail)) {
    throw new AppError(409, 'STAFF_EMAIL_EXISTS', 'This email already has role access in the directory.');
  }

  const derivedName =
    name && name.trim().length >= 2
      ? name.trim()
      : normalizedEmail
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());

  const now = new Date().toISOString();
  const created: StaffUserRecord = {
    id: `staff_${crypto.randomUUID()}`,
    email: normalizedEmail,
    name: derivedName,
    role,
    isBlocked: false,
    createdAt: now,
    updatedAt: now,
  };

  store.staffUsers.set(created.id, created);
  store.persist();

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: { staff: toSafeStaffUser(created) },
  });
}

export function updateStaffUser(req: Request, res: Response): void {
  const targetId = String(req.params.id);
  const target = store.staffUsers.get(targetId);
  if (!target) {
    throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff user not found.');
  }

  const { name, role, isBlocked } = req.body as {
    name?: string;
    role?: StaffRole;
    isBlocked?: boolean;
  };

  const isSelf = req.staff!.id === target.id || req.staff!.email === target.email;
  const isTargetRoot = target.email.toLowerCase() === env.superAdminEmail.toLowerCase();

  if (isTargetRoot) {
    if (isBlocked === true) {
      throw new AppError(403, 'ROOT_ADMIN_PROTECTED', 'The Root Administrator account cannot be blocked.');
    }
    if (role !== undefined && role !== StaffRole.ADMIN) {
      throw new AppError(403, 'ROOT_ADMIN_PROTECTED', 'The Root Administrator role cannot be changed.');
    }
  }

  if (isSelf) {
    if (isBlocked === true) {
      throw new AppError(403, 'SELF_BLOCK_FORBIDDEN', 'Administrators cannot block their own account.');
    }
    if (role !== undefined && role !== StaffRole.ADMIN) {
      throw new AppError(403, 'SELF_DEMOTE_FORBIDDEN', 'Administrators cannot demote their own account.');
    }
  }

  if (name !== undefined) {
    target.name = name.trim();
  }
  if (role !== undefined) {
    target.role = role;
  }
  if (isBlocked !== undefined) {
    target.isBlocked = isBlocked;
  }
  target.updatedAt = new Date().toISOString();

  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { staff: toSafeStaffUser(target) },
  });
}

export function deleteStaffUser(req: Request, res: Response): void {
  const targetId = String(req.params.id);
  const target = store.staffUsers.get(targetId);
  if (!target) {
    throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff user not found.');
  }

  if (target.email.toLowerCase() === env.superAdminEmail.toLowerCase()) {
    throw new AppError(403, 'ROOT_ADMIN_PROTECTED', 'The Root Administrator account cannot be removed.');
  }

  const isSelf = req.staff!.id === target.id || req.staff!.email === target.email;
  if (isSelf) {
    throw new AppError(403, 'SELF_DELETE_FORBIDDEN', 'Administrators cannot delete their own account.');
  }

  store.staffUsers.delete(targetId);
  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { deletedId: targetId },
  });
}

// ---------------------------------------------------------------------------
// News Article Management (admin & editor)
// ---------------------------------------------------------------------------

export function listAdminArticles(req: Request, res: Response): void {
  const articles = Array.from(store.articles.values()).sort((a, b) => {
    const aDate = a.publishedAt || '';
    const bDate = b.publishedAt || '';
    return bDate.localeCompare(aDate);
  });
  res.json({
    success: true,
    locale: req.locale,
    data: { articles },
  });
}

export function createArticle(req: Request, res: Response): void {
  const { title, slug, content, imageUrl, isPublished } = req.body as {
    title: string;
    slug?: string;
    content: string;
    imageUrl?: string | null;
    isPublished: boolean;
  };

  let finalSlug: string;
  if (slug && slug.trim().length > 0) {
    const normalizedSlug = slug.trim().toLowerCase();
    if (store.findArticleBySlug(normalizedSlug)) {
      throw new AppError(409, 'SLUG_EXISTS', 'An article with this slug already exists.');
    }
    finalSlug = normalizedSlug;
  } else {
    finalSlug = makeUniqueArticleSlug(slugifyTitle(title));
  }

  const now = new Date().toISOString();
  const article: ArticleRecord = {
    id: `art_${crypto.randomUUID()}`,
    title: title.trim(),
    slug: finalSlug,
    content: content.trim(),
    imageUrl: imageUrl && imageUrl.trim() ? imageUrl.trim() : null,
    isPublished: Boolean(isPublished),
    publishedAt: isPublished ? now : null,
    authorId: req.staff!.id,
  };

  store.articles.set(article.id, article);
  store.persist();

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: { article },
  });
}

export function updateArticle(req: Request, res: Response): void {
  const articleId = String(req.params.id);
  const article = store.articles.get(articleId);
  if (!article) {
    throw new AppError(404, 'ARTICLE_NOT_FOUND', 'Article not found.');
  }

  const { title, slug, content, imageUrl, isPublished } = req.body as {
    title?: string;
    slug?: string;
    content?: string;
    imageUrl?: string | null;
    isPublished?: boolean;
  };

  if (slug !== undefined) {
    const normalizedSlug = slug.trim().toLowerCase();
    const conflict = store.findArticleBySlug(normalizedSlug);
    if (conflict && conflict.id !== article.id) {
      throw new AppError(409, 'SLUG_EXISTS', 'Another article already uses this slug.');
    }
    article.slug = normalizedSlug;
  }

  if (title !== undefined) {
    article.title = title.trim();
  }
  if (content !== undefined) {
    article.content = content.trim();
  }
  if (imageUrl !== undefined) {
    article.imageUrl = imageUrl && imageUrl.trim() ? imageUrl.trim() : null;
  }
  if (isPublished !== undefined) {
    article.isPublished = isPublished;
    if (isPublished && !article.publishedAt) {
      article.publishedAt = new Date().toISOString();
    } else if (!isPublished) {
      article.publishedAt = null;
    }
  }

  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { article },
  });
}

export function deleteArticle(req: Request, res: Response): void {
  const articleId = String(req.params.id);
  if (!store.articles.has(articleId)) {
    throw new AppError(404, 'ARTICLE_NOT_FOUND', 'Article not found.');
  }

  store.articles.delete(articleId);
  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { deletedId: articleId },
  });
}

// ---------------------------------------------------------------------------
// Shop Product Management (admin & shop_owner)
// ---------------------------------------------------------------------------

export function listAdminProducts(req: Request, res: Response): void {
  const products = Array.from(store.products.values());
  res.json({
    success: true,
    locale: req.locale,
    data: { products },
  });
}

function sanitizeVariantGroups(raw?: ProductVariantGroup[]): ProductVariantGroup[] {
  if (!Array.isArray(raw)) return [];
  const seenLabels = new Set<string>();
  const cleaned: ProductVariantGroup[] = [];
  for (const group of raw) {
    const label = group.label.trim();
    if (!label) continue;
    const labelKey = label.toLowerCase();
    if (seenLabels.has(labelKey)) continue;
    const seenOpts = new Set<string>();
    const options: string[] = [];
    for (const opt of group.options) {
      const val = opt.trim();
      if (!val) continue;
      const optKey = val.toLowerCase();
      if (seenOpts.has(optKey)) continue;
      seenOpts.add(optKey);
      options.push(val);
    }
    if (options.length > 0) {
      seenLabels.add(labelKey);
      cleaned.push({ label, options });
    }
  }
  return cleaned;
}

export function createProduct(req: Request, res: Response): void {
  const { name, description, priceLkr, imageUrl, variantGroups, isActive } = req.body as {
    name: string;
    description: string;
    priceLkr: number;
    imageUrl?: string | null;
    variantGroups?: ProductVariantGroup[];
    isActive: boolean;
  };

  const product: ProductRecord = {
    id: `prod_${crypto.randomUUID()}`,
    name: name.trim(),
    description: description.trim(),
    priceLkr: Number(priceLkr),
    imageUrl: imageUrl && imageUrl.trim() ? imageUrl.trim() : null,
    variantGroups: sanitizeVariantGroups(variantGroups),
    isActive: Boolean(isActive),
    createdById: req.staff!.id,
  };

  store.products.set(product.id, product);
  store.persist();

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: { product },
  });
}

export function updateProduct(req: Request, res: Response): void {
  const productId = String(req.params.id);
  const product = store.products.get(productId);
  if (!product) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  }

  const { name, description, priceLkr, imageUrl, variantGroups, isActive } = req.body as {
    name?: string;
    description?: string;
    priceLkr?: number;
    imageUrl?: string | null;
    variantGroups?: ProductVariantGroup[];
    isActive?: boolean;
  };

  if (name !== undefined) product.name = name.trim();
  if (description !== undefined) product.description = description.trim();
  if (priceLkr !== undefined) product.priceLkr = Number(priceLkr);
  if (imageUrl !== undefined) {
    product.imageUrl = imageUrl && imageUrl.trim() ? imageUrl.trim() : null;
  }
  if (variantGroups !== undefined) {
    product.variantGroups = sanitizeVariantGroups(variantGroups);
  }
  if (isActive !== undefined) product.isActive = isActive;

  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { product },
  });
}

export function deleteProduct(req: Request, res: Response): void {
  const productId = String(req.params.id);
  if (!store.products.has(productId)) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  }

  store.products.delete(productId);
  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { deletedId: productId },
  });
}

// ---------------------------------------------------------------------------
// Safe Staff Image Upload (verified MIME + magic bytes + UUID path confinement)
// ---------------------------------------------------------------------------

export function uploadStaffImage(req: Request, res: Response): void {
  const { mimeType, dataBase64 } = req.body as {
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    dataBase64: string;
  };

  const cleanBase64 = dataBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  const buffer = Buffer.from(cleanBase64, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new AppError(400, 'INVALID_IMAGE_SIZE', 'Image must be non-empty and under 10 MB.');
  }

  const ext = detectImageExtension(buffer, mimeType);
  if (!ext) {
    throw new AppError(400, 'INVALID_IMAGE_FORMAT', 'Image file signature does not match declared PNG, JPEG, or WebP format.');
  }

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const fileName = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, fileName);

  if (!targetPath.startsWith(`${UPLOADS_DIR}${path.sep}`)) {
    throw new AppError(400, 'INVALID_PATH', 'Invalid upload destination.');
  }

  fs.writeFileSync(targetPath, buffer);

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: {
      imageUrl: `/uploads/${fileName}`,
    },
  });
}

// ---------------------------------------------------------------------------
// Safe Staff PDF Upload (verified MIME + %PDF- signature + UUID path confinement)
// ---------------------------------------------------------------------------

export function uploadStaffPdf(req: Request, res: Response): void {
  const { mimeType, dataBase64 } = req.body as {
    mimeType: 'application/pdf';
    dataBase64: string;
  };

  if (mimeType !== 'application/pdf') {
    throw new AppError(400, 'INVALID_PDF_FORMAT', 'Only PDF files are accepted.');
  }

  const cleanBase64 = dataBase64.replace(/^data:application\/pdf;base64,/, '').trim();
  const buffer = Buffer.from(cleanBase64, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_PDF_BYTES) {
    throw new AppError(400, 'INVALID_PDF_SIZE', 'PDF must be non-empty and under 20 MB.');
  }

  const isPdfSignature =
    buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (!isPdfSignature) {
    throw new AppError(400, 'INVALID_PDF_FORMAT', 'Uploaded file does not have a valid PDF signature.');
  }

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const fileName = `${crypto.randomUUID()}.pdf`;
  const targetPath = path.resolve(UPLOADS_DIR, fileName);

  if (!targetPath.startsWith(`${UPLOADS_DIR}${path.sep}`)) {
    throw new AppError(400, 'INVALID_PATH', 'Invalid upload destination.');
  }

  fs.writeFileSync(targetPath, buffer);

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: {
      pdfUrl: `/uploads/${fileName}`,
    },
  });
}

// ---------------------------------------------------------------------------
// Events Management (admin only)
// ---------------------------------------------------------------------------

const MONTH_ABBR = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function buildEventDateFields(eventDate: string): {
  eventDateIso: string;
  dateLabel: string;
  monthLabel: string;
} {
  const [yStr, mStr, dStr] = eventDate.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new AppError(400, 'INVALID_EVENT_DATE', 'Event date must be a valid calendar date.');
  }
  return {
    eventDateIso: `${eventDate}T09:00:00+05:30`,
    dateLabel: String(day).padStart(2, '0'),
    monthLabel: MONTH_ABBR[month - 1] || 'JAN',
  };
}

function serializeAdminEvent(e: EventRecord) {
  return {
    id: e.id,
    slug: e.slug,
    category: e.category,
    status: e.status,
    isPublished: e.isPublished,
    title: e.title.en,
    description: e.description.en,
    eventDateIso: e.eventDateIso,
    eventDate: e.eventDateIso.slice(0, 10),
    dateLabel: e.dateLabel,
    monthLabel: e.monthLabel,
    timeLabel: e.timeLabel,
    venue: e.venue.en,
    capacity: e.capacity,
    imageUrl: e.imageUrl || null,
    registrationUrl: e.registrationUrl || null,
  };
}

export function listAdminEvents(req: Request, res: Response): void {
  const events = Array.from(store.events.values())
    .sort((a, b) => a.eventDateIso.localeCompare(b.eventDateIso))
    .map(serializeAdminEvent);

  res.json({
    success: true,
    locale: req.locale,
    data: { events },
  });
}

export function createEvent(req: Request, res: Response): void {
  const {
    title,
    description,
    category,
    status,
    eventDate,
    timeLabel,
    venue,
    capacity,
    imageUrl,
    registrationUrl,
    isPublished,
  } = req.body as {
    title: string;
    description: string;
    category: EventRecord['category'];
    status: EventRecord['status'];
    eventDate: string;
    timeLabel: string;
    venue: string;
    capacity: number;
    imageUrl?: string | null;
    registrationUrl?: string | null;
    isPublished: boolean;
  };

  const { eventDateIso, dateLabel, monthLabel } = buildEventDateFields(eventDate);
  const baseSlug = slugifyTitle(title);
  const event: EventRecord = {
    id: `evt_${crypto.randomUUID()}`,
    slug: `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`,
    category,
    status,
    isPublished: Boolean(isPublished),
    title: { en: title.trim() },
    description: { en: description.trim() },
    eventDateIso,
    dateLabel,
    monthLabel,
    timeLabel: timeLabel.trim(),
    venue: { en: venue.trim() },
    capacity: Number(capacity),
    imageUrl: imageUrl && imageUrl.trim() ? imageUrl.trim() : null,
    registrationUrl: registrationUrl && registrationUrl.trim() ? registrationUrl.trim() : null,
  };

  store.events.set(event.id, event);
  store.persist();

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: { event: serializeAdminEvent(event) },
  });
}

export function updateEvent(req: Request, res: Response): void {
  const eventId = String(req.params.id);
  const event = store.events.get(eventId);
  if (!event) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.');
  }

  const {
    title,
    description,
    category,
    status,
    eventDate,
    timeLabel,
    venue,
    capacity,
    imageUrl,
    registrationUrl,
    isPublished,
  } = req.body as {
    title?: string;
    description?: string;
    category?: EventRecord['category'];
    status?: EventRecord['status'];
    eventDate?: string;
    timeLabel?: string;
    venue?: string;
    capacity?: number;
    imageUrl?: string | null;
    registrationUrl?: string | null;
    isPublished?: boolean;
  };

  if (title !== undefined) event.title = { ...event.title, en: title.trim() };
  if (description !== undefined) event.description = { ...event.description, en: description.trim() };
  if (category !== undefined) event.category = category;
  if (status !== undefined) event.status = status;
  if (eventDate !== undefined) {
    const parts = buildEventDateFields(eventDate);
    event.eventDateIso = parts.eventDateIso;
    event.dateLabel = parts.dateLabel;
    event.monthLabel = parts.monthLabel;
  }
  if (timeLabel !== undefined) event.timeLabel = timeLabel.trim();
  if (venue !== undefined) event.venue = { ...event.venue, en: venue.trim() };
  if (capacity !== undefined) event.capacity = Number(capacity);
  if (imageUrl !== undefined) {
    event.imageUrl = imageUrl && imageUrl.trim() ? imageUrl.trim() : null;
  }
  if (registrationUrl !== undefined) {
    event.registrationUrl = registrationUrl && registrationUrl.trim() ? registrationUrl.trim() : null;
  }
  if (isPublished !== undefined) event.isPublished = Boolean(isPublished);

  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { event: serializeAdminEvent(event) },
  });
}

export function deleteEvent(req: Request, res: Response): void {
  const eventId = String(req.params.id);
  if (!store.events.has(eventId)) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.');
  }

  store.events.delete(eventId);
  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { deletedId: eventId },
  });
}

// ---------------------------------------------------------------------------
// Official Notices Management (admin only)
// ---------------------------------------------------------------------------

function serializeAdminNotice(n: NoticeRecord) {
  return {
    id: n.id,
    slug: n.slug,
    category: n.category,
    isPublished: n.isPublished,
    title: n.title.en,
    body: n.body.en,
    imageUrl: n.imageUrl || null,
    publishedAt: n.publishedAt,
  };
}

export function listAdminNotices(req: Request, res: Response): void {
  const notices = Array.from(store.notices.values())
    .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
    .map(serializeAdminNotice);

  res.json({
    success: true,
    locale: req.locale,
    data: { notices },
  });
}

export function createNotice(req: Request, res: Response): void {
  const { title, body, category, imageUrl, isPublished } = req.body as {
    title: string;
    body: string;
    category: NoticeRecord['category'];
    imageUrl?: string | null;
    isPublished: boolean;
  };

  const now = new Date().toISOString();
  const notice: NoticeRecord = {
    id: `notice_${crypto.randomUUID()}`,
    slug: `${slugifyTitle(title)}-${crypto.randomBytes(2).toString('hex')}`,
    category,
    status: isPublished ? 'PUBLISHED' : 'DRAFT',
    isPublished: Boolean(isPublished),
    title: { en: title.trim() },
    body: { en: body.trim() },
    imageUrl: imageUrl?.trim() || null,
    publishedAt: now,
  };

  store.notices.set(notice.id, notice);
  store.persist();

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: { notice: serializeAdminNotice(notice) },
  });
}

export function updateNotice(req: Request, res: Response): void {
  const noticeId = String(req.params.id);
  const notice = store.notices.get(noticeId);
  if (!notice) {
    throw new AppError(404, 'NOTICE_NOT_FOUND', 'Official notice not found.');
  }

  const { title, body, category, imageUrl, isPublished } = req.body as {
    title?: string;
    body?: string;
    category?: NoticeRecord['category'];
    imageUrl?: string | null;
    isPublished?: boolean;
  };

  if (title !== undefined) notice.title = { ...notice.title, en: title.trim() };
  if (body !== undefined) notice.body = { ...notice.body, en: body.trim() };
  if (category !== undefined) notice.category = category;
  if (imageUrl !== undefined) notice.imageUrl = imageUrl ? imageUrl.trim() : null;
  if (isPublished !== undefined) {
    notice.isPublished = Boolean(isPublished);
    notice.status = isPublished ? 'PUBLISHED' : 'DRAFT';
  }

  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { notice: serializeAdminNotice(notice) },
  });
}


export function deleteNotice(req: Request, res: Response): void {
  const noticeId = String(req.params.id);
  if (!store.notices.has(noticeId)) {
    throw new AppError(404, 'NOTICE_NOT_FOUND', 'Official notice not found.');
  }

  store.notices.delete(noticeId);
  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { deletedId: noticeId },
  });
}

// ---------------------------------------------------------------------------
// Publications Management (admin & editor)
// ---------------------------------------------------------------------------

function serializeAdminPublication(p: PublicationRecord) {
  return {
    id: p.id,
    slug: p.slug,
    category: p.category,
    accessLevel: p.accessLevel,
    isPublished: p.isPublished,
    isFeatured: Boolean(p.isFeatured),
    title: p.title.en,
    excerpt: p.excerpt.en,
    authorName: p.authorName,
    readTime: p.readTime,
    publishedLabel: p.publishedLabel,
    imageUrl: p.imageUrl || null,
    pdfUrl: p.pdfUrl || null,
    downloadCount: p.downloadCount,
  };
}

export function listAdminPublications(req: Request, res: Response): void {
  const publications = Array.from(store.publications.values()).map(serializeAdminPublication);
  res.json({
    success: true,
    locale: req.locale,
    data: { publications },
  });
}

export function createPublication(req: Request, res: Response): void {
  const {
    title,
    category,
    excerpt,
    authorName,
    readTime,
    publishedLabel,
    imageUrl,
    pdfUrl,
    isPublished,
    isFeatured,
  } = req.body as {
    title: string;
    category: PublicationRecord['category'];
    excerpt: string;
    authorName: string;
    readTime: string;
    publishedLabel: string;
    imageUrl?: string | null;
    pdfUrl?: string | null;
    isPublished: boolean;
    isFeatured?: boolean;
  };

  const slug = `${slugifyTitle(title)}-${crypto.randomBytes(2).toString('hex')}`;
  const publication: PublicationRecord = {
    id: `pub_${crypto.randomUUID()}`,
    slug,
    category,
    accessLevel: 'FREE',
    status: isPublished ? 'PUBLISHED' : 'DRAFT',
    isPublished: Boolean(isPublished),
    isFeatured: Boolean(isFeatured),
    title: { en: title.trim() },
    excerpt: { en: excerpt.trim() },
    authorName: authorName.trim(),
    readTime: readTime.trim(),
    publishedLabel: publishedLabel.trim(),
    imageUrl: imageUrl && imageUrl.trim() ? imageUrl.trim() : null,
    pdfUrl: pdfUrl && pdfUrl.trim() ? pdfUrl.trim() : null,
    pdfKey: `publications/${slug}.pdf`,
    downloadCount: 0,
  };

  if (isFeatured) {
    for (const existing of store.publications.values()) {
      existing.isFeatured = false;
    }
  }

  store.publications.set(publication.id, publication);
  store.persist();

  res.status(201).json({
    success: true,
    locale: req.locale,
    data: { publication: serializeAdminPublication(publication) },
  });
}

export function updatePublication(req: Request, res: Response): void {
  const pubId = String(req.params.id);
  const pub = store.publications.get(pubId);
  if (!pub) {
    throw new AppError(404, 'PUBLICATION_NOT_FOUND', 'Publication not found.');
  }

  const {
    title,
    category,
    excerpt,
    authorName,
    readTime,
    publishedLabel,
    imageUrl,
    pdfUrl,
    isPublished,
    isFeatured,
  } = req.body as {
    title?: string;
    category?: PublicationRecord['category'];
    excerpt?: string;
    authorName?: string;
    readTime?: string;
    publishedLabel?: string;
    imageUrl?: string | null;
    pdfUrl?: string | null;
    isPublished?: boolean;
    isFeatured?: boolean;
  };

  if (title !== undefined) pub.title = { ...pub.title, en: title.trim() };
  if (category !== undefined) pub.category = category;
  if (excerpt !== undefined) pub.excerpt = { ...pub.excerpt, en: excerpt.trim() };
  if (authorName !== undefined) pub.authorName = authorName.trim();
  if (readTime !== undefined) pub.readTime = readTime.trim();
  if (publishedLabel !== undefined) pub.publishedLabel = publishedLabel.trim();
  if (imageUrl !== undefined) {
    pub.imageUrl = imageUrl && imageUrl.trim() ? imageUrl.trim() : null;
  }
  if (pdfUrl !== undefined) {
    pub.pdfUrl = pdfUrl && pdfUrl.trim() ? pdfUrl.trim() : null;
  }
  if (isPublished !== undefined) {
    pub.isPublished = Boolean(isPublished);
    pub.status = isPublished ? 'PUBLISHED' : 'DRAFT';
  }
  if (isFeatured !== undefined) {
    if (isFeatured) {
      for (const existing of store.publications.values()) {
        if (existing.id !== pub.id) {
          existing.isFeatured = false;
        }
      }
    }
    pub.isFeatured = Boolean(isFeatured);
  }

  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { publication: serializeAdminPublication(pub) },
  });
}


export function deletePublication(req: Request, res: Response): void {
  const pubId = String(req.params.id);
  if (!store.publications.has(pubId)) {
    throw new AppError(404, 'PUBLICATION_NOT_FOUND', 'Publication not found.');
  }

  store.publications.delete(pubId);
  store.persist();

  res.json({
    success: true,
    locale: req.locale,
    data: { deletedId: pubId },
  });
}
