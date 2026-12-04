import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import multer from 'multer';
import { ZodError } from 'zod';
import { config } from './lib/config.js';
import { AppError } from './lib/errors.js';
import { authRouter } from './routes/auth.js';
import { studentRouter } from './routes/student.js';
import { contractorRouter } from './routes/contractor.js';
import { workerRouter } from './routes/worker.js';
import { imageRouter, publicImagesRouter } from './routes/image.js';

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(cors({ origin: config.corsOrigins ?? true }));
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'campus-cleaning-api' });
});

app.use('/auth', authRouter);
app.use('/students', studentRouter);
app.use('/contractors', contractorRouter);
app.use('/workers', workerRouter);
app.use('/auth/image', imageRouter);
app.use('/images', publicImagesRouter);

// 404 for anything unmatched.
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: { message: 'Not found' } });
});

// Centralized error handler.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { message: err.message, details: err.details } });
  }
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 10 MB or smaller' : err.message;
    return res.status(status).json({ error: { message } });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        message: err.errors[0]?.message ?? 'Invalid request',
        details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message }))
      }
    });
  }
  console.error(err);
  res.status(500).json({ error: { message: 'Internal server error' } });
});

// Only listen when run directly as the server entry point.
const isDirectRun =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop() ?? '');
if (isDirectRun || process.env.NODE_ENV !== 'test') {
  app.listen(config.port, () => {
    console.log('Campus Cleaning API listening on http://localhost:' + config.port);
  });
}
