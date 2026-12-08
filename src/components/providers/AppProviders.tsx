"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import {
  fetchMe,
  getStoredAccessToken,
  loginUser,
  logoutUser,
  registerUser,
  setStoredAccessToken,
} from "@/lib/api";
import type { AuthTokenResponse, UserProfile } from "@/types/api";

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthTokenResponse>;
  register: (payload: {
    email: string;
    password: string;
    full_name?: string;
    default_currency?: string;
    timezone?: string;
  }) => Promise<AuthTokenResponse>;
  applyTokenSession: (token: string) => Promise<UserProfile>;
  refreshUser: () => Promise<UserProfile | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    const activeToken = getStoredAccessToken();
    if (!activeToken) {
      setToken(null);
      setUser(null);
      return null;
    }
    try {
      const profile = await fetchMe();
      setToken(activeToken);
      setUser(profile);
      return profile;
    } catch {
      setStoredAccessToken(null);
      setToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await refreshUser();
      if (mounted) {
        setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshUser]);

  const applyTokenSession = useCallback(async (newToken: string): Promise<UserProfile> => {
    setStoredAccessToken(newToken);
    setToken(newToken);
    const profile = await fetchMe();
    setUser(profile);
    return profile;
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await loginUser({ email, password });
    setStoredAccessToken(res.access_token);
    setToken(res.access_token);
    setUser(res.user);
    return res;
  }, []);

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      full_name?: string;
      default_currency?: string;
      timezone?: string;
    }) => {
      const res = await registerUser(payload);
      setStoredAccessToken(res.access_token);
      setToken(res.access_token);
      setUser(res.user);
      return res;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } catch {
      // Ignore network errors on stateless JWT clear
    }
    setStoredAccessToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated: Boolean(user && token),
      login,
      register,
      applyTokenSession,
      refreshUser,
      logout,
    }),
    [user, token, isLoading, login, register, applyTokenSession, refreshUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AppProviders");
  }
  return ctx;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
