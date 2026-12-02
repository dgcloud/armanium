import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getCurrentUser,
  login as apiLogin,
  logout as apiLogout,
  restoreSession,
  type SessionUser,
} from '../api/auth';
import { httpStatus, onUnauthorized } from '../api/client';

interface AuthState {
  /** 'restore-failed': the stored session could not be checked (not rejected); it is kept for a retry. */
  status: 'restoring' | 'restore-failed' | 'anonymous' | 'authenticated';
  user: SessionUser | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  retryRestore: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthState['status']>('restoring');
  const [user, setUser] = useState<SessionUser | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const signedIn = useRef(false);
  signedIn.current = status === 'authenticated';
  // A session that ends leaves its place: the next one (maybe another user) starts at "/" and lands
  // by the normal rule. A link opened while signed out (no session ended) is kept for after login.
  const leave = useRef(() => {});
  leave.current = () => {
    if (signedIn.current) navigate('/', { replace: true });
  };

  const restore = useCallback(() => {
    setStatus('restoring');
    restoreSession()
      .then(async (username) => {
        if (username) {
          setUser(await getCurrentUser());
          setStatus('authenticated');
        } else {
          setStatus('anonymous');
        }
      })
      .catch((error) => setStatus(httpStatus(error) === 401 ? 'anonymous' : 'restore-failed'));
  }, []);

  useEffect(() => {
    onUnauthorized(() => {
      leave.current();
      setUser(null);
      setStatus('anonymous');
    });
    restore();
  }, [restore]);

  // After logout or a 401 (the next login may be another user) nothing cached may survive.
  // Cleared once the app has left the shell, so no mounted query refetches with a dead ticket.
  useEffect(() => {
    if (status === 'anonymous') queryClient.clear();
  }, [status, queryClient]);

  const login = useCallback(async (username: string, password: string) => {
    await apiLogin(username, password);
    setUser(await getCurrentUser());
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    leave.current();
    setUser(null);
    setStatus('anonymous');
  }, []);

  return (
    <AuthContext.Provider value={{ status, user, login, logout, retryRestore: restore }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
