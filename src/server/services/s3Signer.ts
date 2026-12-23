import crypto from 'node:crypto';
import path from 'node:path';
import { env } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';

const ALLOWED_MEDIA_RULES: Record<
  'publication_pdf' | 'publication_cover' | 'student_id' | 'event_media' | 'transparency_pdf',
  { maxBytes: number; mimes: string[]; prefix: string }
> = {
  publication_pdf: {
    maxBytes: 25 * 1024 * 1024,
    mimes: ['application/pdf'],
    prefix: 'publications',
  },
  publication_cover: {
    maxBytes: 5 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    prefix: 'covers',
  },
  student_id: {
    maxBytes: 8 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'application/pdf'],
    prefix: 'student-ids',
  },
  event_media: {
    maxBytes: 10 * 1024 * 1024,
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    prefix: 'events',
  },
  transparency_pdf: {
    maxBytes: 20 * 1024 * 1024,
    mimes: ['application/pdf'],
    prefix: 'transparency',
  },
};

export type MediaPurpose = keyof typeof ALLOWED_MEDIA_RULES;

export function sanitizeObjectKey(rawKey: string): string {
  const normalized = path.posix.normalize(rawKey).replace(/^\/+/, '');
  if (normalized.includes('..') || !/^[a-zA-Z0-9_\-./]+$/.test(normalized)) {
    throw new AppError(400, 'INVALID_OBJECT_KEY', 'Object key contains invalid path characters.');
  }
  return normalized;
}

export function createSignedDownloadUrl(rawKey: string, ttlSeconds = 300): {
  url: string;
  expiresAt: string;
  bucket: string;
  objectKey: string;
} {
  const objectKey = sanitizeObjectKey(rawKey);
  const expiresEpoch = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `GET:${env.s3Bucket}:${objectKey}:${expiresEpoch}`;
  const signature = crypto
    .createHmac('sha256', env.mediaSigningSecret)
    .update(payload)
    .digest('hex');

  const baseUrl = env.s3Endpoint
    ? `${env.s3Endpoint.replace(/\/$/, '')}/${env.s3Bucket}/${objectKey}`
    : `${env.appUrl.replace(/\/$/, '')}/api/v1/media/signed-object`;

  const params = new URLSearchParams({
    key: objectKey,
    expires: String(expiresEpoch),
    sig: signature,
  });

  return {
    url: `${baseUrl}?${params.toString()}`,
    expiresAt: new Date(expiresEpoch * 1000).toISOString(),
    bucket: env.s3Bucket,
    objectKey,
  };
}

export function createPresignedUploadUrl(input: {
  purpose: MediaPurpose;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  userId: string;
}) {
  const rule = ALLOWED_MEDIA_RULES[input.purpose];
  if (!rule.mimes.includes(input.mimeType)) {
    throw new AppError(400, 'UNSUPPORTED_MEDIA_TYPE', `Allowed MIME types for ${input.purpose}: ${rule.mimes.join(', ')}`);
  }
  if (input.sizeBytes <= 0 || input.sizeBytes > rule.maxBytes) {
    throw new AppError(400, 'FILE_TOO_LARGE', `File size exceeds limit of ${rule.maxBytes} bytes.`);
  }

  const cleanName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const objectKey = sanitizeObjectKey(`${rule.prefix}/${input.userId}/${Date.now()}-${cleanName}`);
  const expiresEpoch = Math.floor(Date.now() / 1000) + 600;
  const payload = `PUT:${env.s3Bucket}:${objectKey}:${input.mimeType}:${expiresEpoch}`;
  const signature = crypto
    .createHmac('sha256', env.mediaSigningSecret)
    .update(payload)
    .digest('hex');

  const uploadUrl = env.s3Endpoint
    ? `${env.s3Endpoint.replace(/\/$/, '')}/${env.s3Bucket}/${objectKey}?X-LSU-Expires=${expiresEpoch}&X-LSU-Signature=${signature}`
    : `${env.appUrl.replace(/\/$/, '')}/api/v1/media/upload-target?key=${encodeURIComponent(objectKey)}&expires=${expiresEpoch}&sig=${signature}`;

  return {
    uploadUrl,
    objectKey,
    method: 'PUT',
    requiredHeaders: {
      'Content-Type': input.mimeType,
      'x-amz-meta-virus-scan': 'pending',
    },
    expiresAt: new Date(expiresEpoch * 1000).toISOString(),
  };
}

export function verifySignedObjectToken(key: string, expires: string, sig: string, method: 'GET' | 'PUT' = 'GET', mimeType = ''): boolean {
  const expNum = Number(expires);
  if (!Number.isFinite(expNum) || expNum < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const cleanKey = sanitizeObjectKey(key);
  const payload =
    method === 'GET'
      ? `GET:${env.s3Bucket}:${cleanKey}:${expNum}`
      : `PUT:${env.s3Bucket}:${cleanKey}:${mimeType}:${expNum}`;
  const expectedSig = crypto
    .createHmac('sha256', env.mediaSigningSecret)
    .update(payload)
    .digest('hex');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}
