import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../lib/config.js';
import { AppError } from '../lib/errors.js';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: string; name: string };
    }
  }
}

const uuidSchema = z.string().uuid();

/**
 * Authentication middleware. Expects `Authorization: Bearer <token>`
 * and attaches `req.user = { id, role, name }` on success.
 */
export function authMiddleware(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(AppError.unauthorized());
  }

  const token = header.slice(7).trim();
  if (!token) {
    return next(AppError.unauthorized());
  }

  let payload: { sub?: string; role?: string; name?: string };
  try {
    payload = jwt.verify(token, config.jwtSecret) as typeof payload;
  } catch {
    return next(AppError.unauthorized('Session expired. Please sign in again.'));
  }

  if (!payload.sub || !uuidSchema.safeParse(payload.sub).success || !payload.role || !payload.name) {
    return next(AppError.unauthorized('Invalid session token. Please sign in again.'));
  }

  req.user = { id: payload.sub, role: payload.role, name: payload.name };
  next();
}

/**
 * Role guard. Rejects the request unless the authenticated user has one of
 * the given roles.
 */
export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(AppError.forbidden('This action requires a ' + roles.join(' or ') + ' account'));
    }
    next();
  };
}
