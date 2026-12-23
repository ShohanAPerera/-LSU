import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler.ts';
import { createSignedDownloadUrl, verifySignedObjectToken } from '../services/s3Signer.ts';
import { store } from '../services/store.ts';
import { resolveLocalized } from '../types/domain.ts';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

function getSafeAuthorName(authorId: string): string {
  const staff = store.staffUsers.get(authorId);
  return staff?.name || 'LSU Editorial Desk';
}

export function getHomeOverview(req: Request, res: Response): void {
  const locale = req.locale;
  const publishedNotices = Array.from(store.notices.values())
    .filter((n) => n.isPublished !== false)
    .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
    .map((n) => ({
      id: n.id,
      slug: n.slug,
      category: n.category,
      title: resolveLocalized(n.title, locale),
      body: resolveLocalized(n.body, locale),
      imageUrl: n.imageUrl || null,
      publishedAt: n.publishedAt,
    }));


  const latestArticles = Array.from(store.articles.values())
    .filter((a) => a.isPublished)
    .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
    .slice(0, 3)
    .map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug,
      content: a.content,
      imageUrl: a.imageUrl,
      publishedAt: a.publishedAt,
      authorName: getSafeAuthorName(a.authorId),
    }));

  res.json({
    success: true,
    locale,
    data: {
      notices: publishedNotices,
      latestArticles,
    },
  });
}

export function getAboutOverview(req: Request, res: Response): void {
  const locale = req.locale;
  const committee = Array.from(store.committee.values())
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((m) => ({
      id: m.id,
      name: m.name,
      role: resolveLocalized(m.role, locale),
      initials: m.initials,
      avatarUrl: m.avatarUrl,
      termYear: m.termYear,
    }));

  const transparencyDocs = Array.from(store.transparencyDocs.values()).map((d) => ({
    id: d.id,
    title: resolveLocalized(d.title, locale),
    docType: d.docType,
    fiscalYear: d.fiscalYear,
    signedDownloadUrl: createSignedDownloadUrl(d.fileKey, 600).url,
    publishedAt: d.publishedAt,
  }));

  res.json({
    success: true,
    locale,
    data: {
      establishedYear: 1974,
      address: '244 Hulftsdorp Street, Colombo 12, Sri Lanka',
      committee,
      transparencyDocs,
    },
  });
}

export function listPublicArticles(req: Request, res: Response): void {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  let items = Array.from(store.articles.values())
    .filter((a) => a.isPublished)
    .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));

  if (q) {
    items = items.filter(
      (a) => a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q),
    );
  }

  res.json({
    success: true,
    locale: req.locale,
    data: {
      articles: items.map((a) => ({
        id: a.id,
        title: a.title,
        slug: a.slug,
        content: a.content,
        imageUrl: a.imageUrl,
        isPublished: a.isPublished,
        publishedAt: a.publishedAt,
        authorName: getSafeAuthorName(a.authorId),
      })),
    },
  });
}

export function getPublicArticleBySlug(req: Request, res: Response): void {
  const slug = String(req.params.slug);
  const article = store.findArticleBySlug(slug);
  if (!article || !article.isPublished) {
    throw new AppError(404, 'ARTICLE_NOT_FOUND', 'Published article not found.');
  }

  res.json({
    success: true,
    locale: req.locale,
    data: {
      article: {
        id: article.id,
        title: article.title,
        slug: article.slug,
        content: article.content,
        imageUrl: article.imageUrl,
        isPublished: article.isPublished,
        publishedAt: article.publishedAt,
        authorName: getSafeAuthorName(article.authorId),
      },
    },
  });
}

export function listPublicProducts(req: Request, res: Response): void {
  const products = Array.from(store.products.values())
    .filter((p) => p.isActive)
    .map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      priceLkr: p.priceLkr,
      imageUrl: p.imageUrl,
      variantGroups: p.variantGroups || [],
      isActive: p.isActive,
    }));

  res.json({
    success: true,
    locale: req.locale,
    data: { products },
  });
}

export function listPublications(req: Request, res: Response): void {
  const locale = req.locale;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';

  let items = Array.from(store.publications.values()).filter((p) => p.isPublished !== false);
  if (category && category !== 'All') {
    items = items.filter((p) => p.category === category);
  }
  if (q) {
    items = items.filter(
      (p) =>
        p.title.en.toLowerCase().includes(q) ||
        p.excerpt.en.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q),
    );
  }

  res.json({
    success: true,
    locale,
    data: {
      publications: items.map((p) => ({
        id: p.id,
        slug: p.slug,
        category: p.category,
        accessLevel: p.accessLevel,
        isFeatured: Boolean(p.isFeatured),
        title: resolveLocalized(p.title, locale),
        excerpt: resolveLocalized(p.excerpt, locale),
        authorName: p.authorName,
        readTime: p.readTime,
        publishedLabel: p.publishedLabel,
        imageUrl: p.imageUrl || null,
        pdfUrl: p.pdfUrl || null,
        downloadCount: p.downloadCount,
      })),

    },
  });
}

export function requestPublicationDownload(req: Request, res: Response): void {
  const pubId = String(req.params.id);
  const pub = store.publications.get(pubId);
  if (!pub) {
    throw new AppError(404, 'PUBLICATION_NOT_FOUND', 'Publication not found.');
  }

  pub.downloadCount = (pub.downloadCount || 0) + 1;
  store.persist();

  if (pub.pdfUrl) {
    const trimmed = pub.pdfUrl.trim();
    if (trimmed.startsWith('/uploads/')) {
      const fileName = path.basename(trimmed);
      const targetPath = path.resolve(UPLOADS_DIR, fileName);
      if (targetPath.startsWith(`${UPLOADS_DIR}${path.sep}`) && fs.existsSync(targetPath)) {
        res.json({
          success: true,
          locale: req.locale,
          data: {
            publicationId: pub.id,
            downloadCount: pub.downloadCount,
            signedUrl: `/uploads/${fileName}`,
            expiresAt: null,
          },
        });
        return;
      }
    } else if (/^https?:\/\//i.test(trimmed)) {
      res.json({
        success: true,
        locale: req.locale,
        data: {
          publicationId: pub.id,
          downloadCount: pub.downloadCount,
          signedUrl: trimmed,
          expiresAt: null,
        },
      });
      return;
    }
  }

  const signed = createSignedDownloadUrl(pub.pdfKey, 300);
  res.json({
    success: true,
    locale: req.locale,
    data: {
      publicationId: pub.id,
      downloadCount: pub.downloadCount,
      signedUrl: signed.url,
      expiresAt: signed.expiresAt,
    },
  });
}

export function listEvents(req: Request, res: Response): void {
  const locale = req.locale;
  const category = typeof req.query.category === 'string' ? req.query.category : '';

  let items = Array.from(store.events.values())
    .filter((e) => e.isPublished !== false)
    .sort((a, b) => a.eventDateIso.localeCompare(b.eventDateIso));
  if (category && category !== 'All') {
    items = items.filter((e) => e.category === category);
  }

  res.json({
    success: true,
    locale,
    data: {
      events: items.map((e) => ({
        id: e.id,
        slug: e.slug,
        category: e.category,
        status: e.status,
        title: resolveLocalized(e.title, locale),
        description: resolveLocalized(e.description, locale),
        eventDateIso: e.eventDateIso,
        dateLabel: e.dateLabel,
        monthLabel: e.monthLabel,
        timeLabel: e.timeLabel,
        venue: resolveLocalized(e.venue, locale),
        capacity: e.capacity,
        imageUrl: e.imageUrl || null,
        registrationUrl: e.registrationUrl || null,
      })),
    },
  });
}

export function serveSignedObject(req: Request, res: Response): void {
  const key = String(req.query.key || '');
  const expires = String(req.query.expires || '');
  const sig = String(req.query.sig || '');

  if (!verifySignedObjectToken(key, expires, sig, 'GET')) {
    throw new AppError(403, 'INVALID_OR_EXPIRED_SIGNATURE', 'Signed media URL is invalid or expired.');
  }

  const filename = key.split('/').pop() || 'document.pdf';
  const safeTitle = filename.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const minimalPdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 130 >> stream
BT /F1 14 Tf 72 700 Td (Law Students' Union of Sri Lanka - Official Document) Tj 0 -24 Td (${safeTitle}) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000421 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
489
%%EOF`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}"`);
  res.send(Buffer.from(minimalPdf, 'utf8'));
}
