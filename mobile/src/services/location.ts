import { Linking, Platform } from 'react-native';
import * as ExpoLocation from 'expo-location';
import type { GpsCapture } from '@/types';

const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Calculates great-circle distance in meters (matches backend Haversine). */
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
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export type GpsReadResult =
  | { ok: true; gps: GpsCapture }
  | { ok: false; code: 'permission_denied' | 'services_disabled' | 'unavailable'; message: string };

/** Requests foreground location permission and captures a high-accuracy GPS fix. */
export async function captureCurrentGps(): Promise<GpsReadResult> {
  try {
    const servicesEnabled = await ExpoLocation.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return {
        ok: false,
        code: 'services_disabled',
        message: 'Location services (GPS) are turned off. Enable GPS and tap Retry.'
      };
    }

    const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        ok: false,
        code: 'permission_denied',
        message: 'Location permission is required to verify your position. Allow access in Settings and retry.'
      };
    }

    const pos = await ExpoLocation.getCurrentPositionAsync({
      accuracy: ExpoLocation.Accuracy.High
    });

    return {
      ok: true,
      gps: {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracyM: pos.coords.accuracy ?? 999,
        capturedAt: new Date(pos.timestamp || Date.now()).toISOString()
      }
    };
  } catch (err) {
    return {
      ok: false,
      code: 'unavailable',
      message:
        err instanceof Error && err.message
          ? `Could not read GPS (${err.message}). Move to an open area and retry.`
          : 'Could not read GPS signal. Move to an open area and retry.'
    };
  }
}

/** Opens turn-by-turn directions to the exact student-reported coordinates. */
export async function openDirections(
  latitude: number | string | null | undefined,
  longitude: number | string | null | undefined,
  label?: string
): Promise<boolean> {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;

  const dest = `${lat},${lng}`;
  const encodedLabel = label ? encodeURIComponent(label) : '';

  const url =
    Platform.OS === 'ios'
      ? `maps://?daddr=${dest}&dirflg=w`
      : `google.navigation:q=${dest}&mode=w`;

  const webFallback = `https://www.google.com/maps/dir/?api=1&destination=${dest}${
    encodedLabel ? `&destination_place_id=${encodedLabel}` : ''
  }&travelmode=walking`;

  try {
    const supported = await Linking.canOpenURL(url);
    await Linking.openURL(supported ? url : webFallback);
    return true;
  } catch {
    try {
      await Linking.openURL(webFallback);
      return true;
    } catch {
      return false;
    }
  }
}
