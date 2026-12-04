import { AppError } from './errors.js';

export const WORKER_VERIFICATION_RADIUS_M = 10;
export const MAX_STUDENT_GPS_ACCURACY_M = 100;
export const MAX_WORKER_GPS_ACCURACY_M = 50;
export const MAX_GPS_AGE_MS = 2 * 60 * 1000;
export const MAX_GPS_FUTURE_SKEW_MS = 60 * 1000;

export type GpsCapture = {
  latitude: number;
  longitude: number;
  accuracyM: number;
  capturedAt: string;
};

const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Calculates great-circle distance in meters using the Haversine formula. */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/** Validates GPS accuracy and timestamp freshness before distance checks. */
export function assertReliableGps(gps: GpsCapture, maxAccuracyM: number): Date {
  if (!Number.isFinite(gps.latitude) || !Number.isFinite(gps.longitude)) {
    throw AppError.badRequest('Invalid GPS coordinates');
  }
  if (!Number.isFinite(gps.accuracyM) || gps.accuracyM < 0) {
    throw AppError.badRequest('Invalid GPS accuracy');
  }
  if (gps.accuracyM > maxAccuracyM) {
    throw AppError.badRequest(
      `GPS accuracy is too low (${Math.round(gps.accuracyM)}m). Move to an open area and retry until accuracy is within ${maxAccuracyM}m.`
    );
  }
  const captured = new Date(gps.capturedAt);
  if (Number.isNaN(captured.getTime())) {
    throw AppError.badRequest('Invalid GPS capture timestamp');
  }
  const ageMs = Date.now() - captured.getTime();
  if (ageMs > MAX_GPS_AGE_MS) {
    throw AppError.badRequest('GPS reading is stale. Capture a fresh location reading and retry.');
  }
  if (ageMs < -MAX_GPS_FUTURE_SKEW_MS) {
    throw AppError.badRequest('GPS capture timestamp is in the future');
  }
  return captured;
}
