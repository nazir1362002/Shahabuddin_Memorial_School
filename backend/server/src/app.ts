import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { logger } from './lib/logger';
import { cors, parseOrigins } from './middleware/cors';
import { errorHandler } from './middleware/error-handler';
import { notFound } from './middleware/not-found';
import { requestId } from './middleware/request-id';
import { createApiRouter, type ApiOptions } from './routes';

/** Serves the built React app with an index.html fallback, so clean URLs keep working. */
export function mountSpa(
  app: express.Express,
  // server/ is one level above both src/ and dist/.
  distDir = path.resolve(__dirname, '..', env.CLIENT_DIST_DIR),
): void {
  const indexFile = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexFile)) return; // API-only mode (e.g. during local development)

  // Vite names built files with a content hash (/assets/index-3f9a1c.js), so they never change.
  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), {
      index: false,
      maxAge: '1h',
      setHeaders: (res, file) => {
        if (/-[A-Za-z0-9_]{8,}\.(js|css|woff2?)$/.test(file))
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    // A missing file (/assets/x.png) must 404, not return the app shell.
    if (path.extname(req.path)) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });
}

export function createApp(options: ApiOptions = {}): express.Express {
  const app = express();

  app.set('trust proxy', 1); // Render / Railway terminate TLS in front of us
  app.disable('x-powered-by');

  app.use(requestId);
  const origins = parseOrigins(env.CORS_ORIGIN);
  if (origins.length > 0) app.use('/api', cors(origins)); // only for a split deployment
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => String(res.getHeader('x-request-id')),
      autoLogging: { ignore: (req) => req.url === '/api/health' },
    }),
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          // The site loads Google Fonts; React sets some inline styles.
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          // Uploaded images/PDFs are served from Cloudinary.
          imgSrc: ["'self'", 'data:', 'https://res.cloudinary.com'],
          // Contact-page map embed and notice PDF preview.
          frameSrc: [
            "'self'",
            'https://www.google.com',
            'https://maps.google.com',
            'https://res.cloudinary.com',
          ],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'self'"],
          // Would break http://localhost during development.
          upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  // Long bilingual text (a Bangla leadership message can pass 100 KB), still far below abuse sizes.
  app.use(express.json({ limit: '512kb' }));

  // Offline development only: files written by the local storage driver are served from here.
  if (env.STORAGE_DRIVER === 'local')
    app.use('/uploads', express.static(path.resolve(env.STORAGE_LOCAL_DIR), { index: false }));

  // Admin answers hold personal data and tokens: never let a browser or proxy keep them.
  app.use('/api/admin', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use('/api', createApiRouter(options));
  app.use('/api', notFound); // unknown API paths get the JSON envelope, never the SPA

  mountSpa(app);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
