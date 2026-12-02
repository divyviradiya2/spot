import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthState } from '@/types';

const KEY = 'campus-clean.auth';

export async function getAuth(): Promise<AuthState | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AuthState) : null;
  } catch {
    return null;
  }
}

export async function saveAuth(auth: AuthState) {
  await AsyncStorage.setItem(KEY, JSON.stringify(auth));
}

export async function clearAuth() {
  await AsyncStorage.removeItem(KEY);
}
