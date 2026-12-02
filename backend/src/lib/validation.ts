import { z } from 'zod';
import { AppError } from './errors.js';

const uuidSchema = z.string().uuid();

/** Validates a route parameter as a UUID, throwing a 400 AppError if invalid. */
export function parseUuidParam(value: string, label = 'id'): string {
  const result = uuidSchema.safeParse(value);
  if (!result.success) {
    throw AppError.badRequest(`Invalid ${label} format`);
  }
  return result.data;
}

/** Validates an image URL supplied by clients (HTTP/HTTPS only). */
export const imageUrlSchema = z
  .string()
  .trim()
  .min(1, 'An image is required')
  .max(2048)
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Image URL must be a valid HTTP or HTTPS URL' }
  );
