import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../lib/config.js';
import { queryOne } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { authMiddleware } from '../middleware/auth.js';

const loginSchema = z.object({
  email: z.string().trim().email('A valid email is required'),
  password: z.string().min(1, 'Password is required')
});

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 25;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function rateLimitLogin(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return next();
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    return next(new AppError(429, 'Too many sign-in attempts. Please try again later.'));
  }
  entry.count += 1;
  if (loginAttempts.size > 5000) {
    for (const [k, v] of loginAttempts) {
      if (v.resetAt <= now) loginAttempts.delete(k);
    }
  }
  return next();
}

export const authRouter = Router();

authRouter.post('/login', rateLimitLogin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = loginSchema.parse(req.body);

    const user = await queryOne<{
      id: string;
      name: string;
      email: string;
      role: string;
      password_hash: string;
    }>(
      'SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = lower($1)',
      [email]
    );
    if (!user) throw AppError.unauthorized('Invalid email or password');

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) throw AppError.unauthorized('Invalid email or password');

    const token = jwt.sign(
      { sub: user.id, role: user.role, name: user.name },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
    );

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await queryOne<{ id: string; name: string; email: string; role: string }>(
      'SELECT id, name, email, role FROM users WHERE id = $1',
      [req.user!.id]
    );
    if (!user) throw AppError.unauthorized('Account no longer exists');
    res.json({ user });
  } catch (err) {
    next(err);
  }
});
