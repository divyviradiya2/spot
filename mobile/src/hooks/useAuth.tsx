import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError, setOnUnauthorized } from '@/services/api';
import * as authStore from '@/services/auth';
import type { AuthState } from '@/types';

interface AuthContextValue {
  auth: AuthState | null;
  ready: boolean;
  signIn(email: string, password: string): Promise<AuthState>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [ready, setReady] = useState(false);

  const signOut = useCallback(async () => {
    setAuth(null);
    await authStore.clearAuth();
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      void signOut();
    });
    return () => setOnUnauthorized(null);
  }, [signOut]);

  useEffect(() => {
    let active = true;
    authStore
      .getAuth()
      .then((stored) => {
        if (!active) return;
        if (!stored) {
          setAuth(null);
          setReady(true);
          return;
        }
        setAuth(stored);
        setReady(true);

        // Validate session truly in background so splash screen never blocks on network.
        void (async () => {
          try {
            const fresh = await api.me(stored.token);
            if (!active) return;
            const updated: AuthState = { token: stored.token, user: fresh.user };
            setAuth(updated);
            await authStore.saveAuth(updated);
          } catch (err) {
            if (err instanceof ApiError && err.status === 401 && active) {
              setAuth(null);
              await authStore.clearAuth();
            }
          }
        })();
      })
      .catch(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await api.login(email, password);
    const next: AuthState = { token: result.token, user: result.user };
    await authStore.saveAuth(next);
    setAuth(next);
    return next;
  }, []);

  const value = useMemo(
    () => ({ auth, ready, signIn, signOut }),
    [auth, ready, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export { ApiError };
