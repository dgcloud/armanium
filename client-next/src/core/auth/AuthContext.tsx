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
import { useLocation, useNavigate } from 'react-router-dom';
import {
  getCurrentUser,
  login as apiLogin,
  logout as apiLogout,
  restoreSession,
  type SessionUser,
} from '../api/auth';
import { endRestores } from '../actions/restoring';
import { httpStatus, onUnauthorized } from '../api/client';
import { getConfig } from '../config/config';
import { dropDraft } from '../forms/draft';
import { setLeaveGuard } from '../forms/leaveGuard';
import { endProviderSession, finishLogin, startLogin, withoutProviderParams } from './oidc';

interface AuthState {
  /** 'restore-failed': the stored session could not be checked (not rejected); it is kept for a retry. */
  status: 'restoring' | 'restore-failed' | 'anonymous' | 'authenticated';
  user: SessionUser | null;
  login: (username: string, password: string) => Promise<void>;
  /** OpenID Connect mode: goes to the provider's sign-in page; the current page is opened after the sign-in. */
  loginWithSso: () => Promise<void>;
  /** Why the sign-in the provider has just returned from failed (an `OidcError` or another error), or null. */
  loginError: unknown;
  logout: () => Promise<void>;
  retryRestore: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

// Module level: StrictMode runs the start effect twice in development, and a code can be redeemed only once.
let oidcReturn: ReturnType<typeof finishLogin> | null = null;

/**
 * A session ends or another user signs in: nothing of an unsaved form is asked about or kept (on a 401 it goes
 * unasked), so the next session starts with no question pending and no draft to take over.
 */
function forgetForms() {
  setLeaveGuard(null);
  dropDraft();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthState['status']>('restoring');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loginError, setLoginError] = useState<unknown>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // The login page is shown at the address the user opened, so that is where the sign-in returns to.
  const location = useLocation();
  const here = useRef('/');
  here.current = location.pathname + location.search + location.hash;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const signedIn = useRef(false);
  signedIn.current = status === 'authenticated';
  // A session that ends leaves its place: the next one (maybe another user) starts at "/" and lands
  // by the normal rule. A link opened while signed out (no session ended) is kept for after login.
  const leave = useRef(() => {});
  leave.current = () => {
    if (!signedIn.current) return;
    forgetForms();
    navigate('/', { replace: true });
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
    if (getConfig().auth.type !== 'oidc') return restore();
    // Last resort: the helpers only return in-app paths, but a path the router refuses (it throws for another origin)
    // or a helper that throws must not keep the app on "Loading…"; the status is set before this runs.
    const go = (path: () => string) => {
      try {
        navigateRef.current(path(), { replace: true });
      } catch {
        navigateRef.current('/', { replace: true });
      }
    };
    const start = here.current;
    (oidcReturn ??= finishLogin()).then(
      (done) => {
        restore();
        if (done) {
          forgetForms();
          go(() => done.returnTo);
        }
      },
      (error) => {
        setLoginError(error);
        setStatus('anonymous');
        // The address bar is already clean; the router still has the provider's parameters.
        go(() => withoutProviderParams(start));
      },
    );
  }, [restore]);

  // After logout or a 401 (the next login may be another user) nothing cached may survive.
  // Cleared once the app has left the shell, so no mounted query refetches with a dead ticket.
  useEffect(() => {
    if (status === 'anonymous') {
      queryClient.clear();
      endRestores();
    }
  }, [status, queryClient]);

  const login = useCallback(async (username: string, password: string) => {
    await apiLogin(username, password);
    forgetForms();
    setUser(await getCurrentUser());
    setStatus('authenticated');
  }, []);

  const loginWithSso = useCallback(() => {
    setLoginError(null);
    return startLogin(here.current);
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    leave.current();
    setUser(null);
    setStatus('anonymous');
    await endProviderSession();
  }, []);

  return (
    <AuthContext.Provider value={{ status, user, login, loginWithSso, loginError, logout, retryRestore: restore }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
