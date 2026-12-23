import type { Request, Response, NextFunction } from 'express';
import type { LocaleCode } from '../types/domain.ts';

declare module 'express-serve-static-core' {
  interface Request {
    locale: LocaleCode;
    requestId: string;
    rawBody?: Buffer;
  }
}

export function resolveLocaleMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const queryLang = typeof req.query.lang === 'string' ? req.query.lang.toLowerCase() : '';
  const headerLang = typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'].toLowerCase() : '';

  if (queryLang === 'si' || (!queryLang && headerLang.startsWith('si'))) {
    req.locale = 'si';
  } else if (queryLang === 'ta' || (!queryLang && headerLang.startsWith('ta'))) {
    req.locale = 'ta';
  } else {
    req.locale = 'en';
  }
  next();
}
