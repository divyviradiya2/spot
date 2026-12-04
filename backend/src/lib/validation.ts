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

export const gpsCaptureSchema = z.object({
  latitude: z.number().finite().min(-90, 'Latitude must be >= -90').max(90, 'Latitude must be <= 90'),
  longitude: z.number().finite().min(-180, 'Longitude must be >= -180').max(180, 'Longitude must be <= 180'),
  accuracyM: z.number().finite().min(0, 'GPS accuracy must be >= 0').max(10000),
  capturedAt: z.string().datetime({ message: 'Valid ISO GPS timestamp is required' })
});

export const locationUpsertSchema = z.object({
  name: z.string().trim().min(2, 'Location name must be at least 2 characters').max(120),
  description: z.string().trim().max(500).nullable().optional(),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  allowedRadiusM: z.number().int().min(5, 'Minimum radius is 5m').max(5000, 'Maximum radius is 5000m')
});
