import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, refreshAccessToken, setAccessToken, setSessionExpiredHandler } from '../api/client';
import type { SessionUser } from '../api/types';
import { hasPermission } from '../utils/permissions';

interface AuthState {
  user: SessionUser | null;
  /** True until the initial silent refresh finishes. */
  initializing: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** For flows that return a session directly (e.g. accepting an invitation). */
  startSession: (session: { accessToken: string; user: SessionUser }) => void;
  logout: () => Promise<void>;
  reloadUser: () => Promise<void>;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [initializing, setInitializing] = useState(true);
  const queryClient = useQueryClient();

  const clear = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const reloadUser = useCallback(async () => {
    const { data } = await api.get<{ user: SessionUser }>('/auth/me');
    setUser(data.user);
  }, []);

  // Restore the session from the refresh cookie on page load.
  useEffect(() => {
    setSessionExpiredHandler(clear);
    refreshAccessToken()
      .then(reloadUser)
      .catch(() => setUser(null))
      .finally(() => setInitializing(false));
  }, [clear, reloadUser]);

  const startSession = useCallback((session: { accessToken: string; user: SessionUser }) => {
    setAccessToken(session.accessToken);
    setUser(session.user);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<{ accessToken: string; user: SessionUser }>('/auth/login', { email, password });
      startSession(data);
    },
    [startSession],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      clear();
    }
  }, [clear]);

  const value = useMemo<AuthState>(
    () => ({ user, initializing, login, startSession, logout, reloadUser, can: (p) => hasPermission(user?.permissions, p) }),
    [user, initializing, login, startSession, logout, reloadUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
