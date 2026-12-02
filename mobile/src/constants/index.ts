const DEFAULT_API_URL = 'https://campus-cleaning-api.onrender.com';

function resolveApiUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  return DEFAULT_API_URL;
}

export const API_URL = resolveApiUrl();

export const AppName = 'Campus Clean';
