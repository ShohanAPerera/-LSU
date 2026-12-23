import type { Request, Response, NextFunction } from 'express';
import { adminAuth, env } from '../config/env.ts';
import { store } from '../services/store.ts';
import { StaffRole, type StaffUserRecord } from '../types/domain.ts';
import { AppError } from './errorHandler.ts';

declare module 'express-serve-static-core' {
  interface Request {
    staff?: StaffUserRecord;
  }
}

/**
 * Verifies a Firebase IdP ID token (Google Sign-In), guarantees root admin access
 * for shoanuperera@gmail.com, enforces allowlist membership in StaffUser for other
 * emails, and rejects missing or blocked accounts with 403 Forbidden.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing Bearer authorization token.');
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Empty Bearer authorization token.');
    }

    let decoded: Awaited<ReturnType<typeof adminAuth.verifyIdToken>>;
    try {
      decoded = await adminAuth.verifyIdToken(token);
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired Google sign-in token.');
    }

    if (decoded.email_verified !== true || typeof decoded.email !== 'string' || !decoded.email.trim()) {
      throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'A verified Google email address is required.');
    }

    const normalizedEmail = decoded.email.trim().toLowerCase();
    const isRootAdmin = normalizedEmail === env.superAdminEmail.toLowerCase();
    let staffUser = store.findStaffByEmail(normalizedEmail);

    if (!staffUser && isRootAdmin) {
      const now = new Date().toISOString();
      staffUser = {
        id: 'staff_admin_1',
        email: env.superAdminEmail.toLowerCase(),
        name: typeof decoded.name === 'string' && decoded.name.trim() ? decoded.name.trim() : 'Shoanu Perera',
        role: StaffRole.ADMIN,
        isBlocked: false,
        createdAt: now,
        updatedAt: now,
      };
      store.staffUsers.set(staffUser.id, staffUser);
      store.persist();
    }

    if (!staffUser) {
      throw new AppError(
        403,
        'NOT_ALLOWLISTED',
        'Access denied. Your email has not been granted a role by the Root Administrator.',
      );
    }

    // Root admin can never be blocked or demoted
    if (isRootAdmin && (staffUser.isBlocked || staffUser.role !== StaffRole.ADMIN)) {
      staffUser.isBlocked = false;
      staffUser.role = StaffRole.ADMIN;
      staffUser.updatedAt = new Date().toISOString();
      store.persist();
    }

    if (staffUser.isBlocked) {
      throw new AppError(
        403,
        'STAFF_BLOCKED',
        'Access denied. Your staff access has been revoked by an administrator.',
      );
    }

    req.staff = staffUser;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Enforces staff role authorization against req.staff populated by requireAuth.
 */
export function requireRole(...allowedRoles: StaffRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.staff) {
      next(new AppError(401, 'UNAUTHORIZED', 'Staff authentication is required.'));
      return;
    }

    if (!allowedRoles.includes(req.staff.role)) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
      return;
    }

    next();
  };
}
