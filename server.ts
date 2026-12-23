import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './src/server/config/env.ts';
import { errorHandler } from './src/server/middleware/errorHandler.ts';
import { v1Router } from './src/server/routes/v1.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function bootstrap() {
  const app = express();

  // Trust reverse proxy (Cloud Run / Nginx) for secure cookies & rate limiting
  app.set('trust proxy', 1);

  // Security Headers (allow AI Studio iframe embedding & Firebase Auth popups)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: false,
    }),
  );

  // CORS for API routes (always allow same-origin & hosted domains; never block static assets)
  const allowedOrigins = new Set(
    [env.appUrl, 'http://localhost:3000', 'http://127.0.0.1:3000'].map((o) => o.replace(/\/$/, '')),
  );
  app.use(
    '/api',
    cors((req, callback) => {
      const origin = req.headers.origin;
      if (!origin) {
        callback(null, { origin: true, credentials: true });
        return;
      }

      const normalized = origin.replace(/\/$/, '');
      const rawHost = req.headers['x-forwarded-host'] || req.headers.host || '';
      const requestHost = String(rawHost).split(',')[0].trim();
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = '';
      }

      const isAllowed =
        (Boolean(requestHost) && originHost === requestHost) ||
        allowedOrigins.has(normalized) ||
        normalized.endsWith('.ai.studio') ||
        normalized.endsWith('.run.app') ||
        normalized.endsWith('.web.app') ||
        normalized.endsWith('.firebaseapp.com') ||
        normalized.endsWith('.googleusercontent.com') ||
        normalized.endsWith('.google.com');

      callback(null, { origin: isAllowed, credentials: true });
    }),
  );

  // Global API Rate Limiting
  app.use(
    '/api/v1',
    rateLimit({
      windowMs: 60 * 1000,
      max: 180,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  // Request Correlation ID
  app.use((req, res, next) => {
    const reqId = (req.headers['x-request-id'] as string) || crypto.randomUUID();
    req.requestId = reqId;
    res.setHeader('X-Request-Id', reqId);
    next();
  });

  // Body & Cookie Parsers (preserve rawBody and support base64 image & PDF uploads)
  app.use(
    express.json({
      limit: '30mb',
      verify: (req, _res, buf) => {
        (req as Request).rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: true, limit: '30mb' }));
  app.use(cookieParser());

  // Safe static serving for staff-uploaded article & product images
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use(
    '/uploads',
    express.static(uploadsDir, {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  // Mount REST API v1
  app.use('/api/v1', v1Router);

  // Standardized JSON 404 for unknown API routes
  app.use('/api', (req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Endpoint ${req.method} ${req.originalUrl} not found`,
        requestId: req.requestId,
      },
    });
  });

  // Error Envelope Handler
  app.use(errorHandler);

  // Serve Vite Dev Middleware or Built SPA
  const distPath = fs.existsSync(path.resolve(__dirname, 'dist'))
    ? path.resolve(__dirname, 'dist')
    : path.resolve(process.cwd(), 'dist');

  const isProductionRuntime =
    env.nodeEnv === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    (Boolean(process.env.K_SERVICE) && fs.existsSync(distPath));

  if (!isProductionRuntime) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    app.get('*', (_req, res) => {
      res.status(503).send('Application build not found. Run npm run build first.');
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`LSU Sri Lanka server listening on http://0.0.0.0:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start LSU Sri Lanka server:', err);
  process.exit(1);
});
