import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { config, hasCloudinaryConfig } from '../lib/config.js';
import { AppError } from '../lib/errors.js';
import { authMiddleware } from '../middleware/auth.js';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const SAFE_FILENAME_RE = /^[a-f0-9-]{36}\.(jpg|png|webp)$/;

const MIME_TO_EXT: Record<string, 'jpg' | 'png' | 'webp'> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
};

/** Inspects file header magic bytes to confirm actual image format. */
function detectImageType(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WebP: RIFF....WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'webp';
  }
  return null;
}

function signFilename(filename: string): string {
  return crypto.createHmac('sha256', config.jwtSecret).update(filename).digest('hex').slice(0, 32);
}

function verifySignature(filename: string, sig: string): boolean {
  const expected = signFilename(filename);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const normalized = file.mimetype.toLowerCase();
    if (!MIME_TO_EXT[normalized]) {
      cb(AppError.badRequest('Only JPEG, PNG, or WebP images are accepted'));
      return;
    }
    cb(null, true);
  }
});

export const imageRouter = Router();

/**
 * Uploads a photo and returns its URL. Uses Cloudinary when configured, or
 * stores the file on disk outside PostgreSQL with an HMAC-signed URL otherwise.
 */
imageRouter.post(
  '/upload',
  authMiddleware,
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('image')(req, res, next);
  },
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const file = req.file;
      if (!file || !file.buffer) {
        throw AppError.badRequest('An image file is required (multipart field "image")');
      }

      const detected = detectImageType(file.buffer);
      if (!detected) {
        throw AppError.badRequest('File contents do not match a valid JPEG, PNG, or WebP image');
      }

      if (hasCloudinaryConfig()) {
        cloudinary.config({
          cloud_name: config.cloudinary.cloudName,
          api_key: config.cloudinary.apiKey,
          api_secret: config.cloudinary.apiSecret
        });
        const mime = EXT_TO_MIME[detected];
        const base64 = `data:${mime};base64,${file.buffer.toString('base64')}`;
        const result = await cloudinary.uploader.upload(base64, {
          folder: 'campus-cleaning',
          transformation: [{ width: 1600, height: 1600, crop: 'limit' }, { quality: 'auto:good' }]
        });
        return res.json({ imageUrl: result.secure_url });
      }

      await fs.mkdir(UPLOADS_DIR, { recursive: true });
      const filename = `${crypto.randomUUID()}.${detected}`;
      await fs.writeFile(path.join(UPLOADS_DIR, filename), file.buffer);

      const sig = signFilename(filename);
      const host = req.get('host');
      const base = host ? `${req.protocol}://${host}` : '';
      const imageUrl = `${base}/images/${filename}?sig=${sig}`;

      res.json({ imageUrl });
    } catch (err) {
      next(err);
    }
  }
);

export const publicImagesRouter = Router();

/**
 * Serves locally stored images only when accompanied by a valid HMAC signature.
 * Prevents unauthorized enumeration or scraping of uploaded images.
 */
publicImagesRouter.get('/:filename', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filename = req.params.filename;
    const sig = typeof req.query.sig === 'string' ? req.query.sig : '';

    if (!SAFE_FILENAME_RE.test(filename) || !sig || !verifySignature(filename, sig)) {
      throw AppError.forbidden('Invalid or missing image signature');
    }

    const filePath = path.join(UPLOADS_DIR, filename);
    try {
      await fs.access(filePath);
    } catch {
      throw AppError.notFound('Image not found');
    }

    const ext = filename.split('.').pop() ?? 'jpg';
    res.setHeader('Content-Type', EXT_TO_MIME[ext] ?? 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});
