import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, setApiAccessToken } from '../services/api';
import { useToast } from './ToastContext';
import type { AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  needsBootstrap: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  registerStudent: (payload: {
    name: string;
    email: string;
    password: string;
    studentId: string;
    department: string;
    course: string;
    semester: number;
    phone: string;
  }) => Promise<AuthUser>;
  bootstrapAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    createSampleAccounts: boolean;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  socket: Socket | null;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const connectSocket = useCallback(
    (token: string) => {
      const s = io({
        path: '/socket.io',
        auth: { token },
        transports: ['websocket', 'polling'],
      });
      s.on('notification:new', (payload: { title?: string }) => {
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        if (payload?.title) {
          showToast(payload.title, 'info');
        }
      });
      s.on('registration:updated', () => {
        queryClient.invalidateQueries({ queryKey: ['events'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
      });
      s.on('event:updated', () => {
        queryClient.invalidateQueries({ queryKey: ['events'] });
      });
      s.on('attendance:checked_in', () => {
        queryClient.invalidateQueries({ queryKey: ['attendance'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
      });
      s.on('approval:requested', () => {
        queryClient.invalidateQueries({ queryKey: ['approvals'] });
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
      });
      setSocket(s);
      return s;
    },
    [queryClient, showToast]
  );

  useEffect(() => {
    let mounted = true;
    let activeSocket: Socket | null = null;

    async function initSession() {
      let hasCookie = false;
      try {
        const boot = await apiFetch<{ needsBootstrap: boolean; hasSessionCookie?: boolean }>(
          '/api/auth/bootstrap-status',
          { skipAuthRefresh: true }
        );
        if (mounted) setNeedsBootstrap(boot.needsBootstrap);
        hasCookie = Boolean(boot.hasSessionCookie);
      } catch {
        // ignore
      }

      if (hasCookie) {
        try {
          const res = await fetch('/api/auth/refresh', {
            method: 'POST',
            credentials: 'include',
            headers: { 'X-Requested-With': 'QuadraSPA' },
          });
          if (res.ok) {
            const data = await res.json();
            if (mounted && data.accessToken && data.user) {
              setApiAccessToken(data.accessToken);
              setUser(data.user);
              activeSocket = connectSocket(data.accessToken);
            }
          }
        } catch {
          // Not signed in yet
        }
      }

      if (mounted) setIsLoading(false);
    }

    initSession();
    return () => {
      mounted = false;
      activeSocket?.disconnect();
    };
  }, [connectSocket]);

  const handleAuthSuccess = (data: { accessToken: string; user: AuthUser }) => {
    setApiAccessToken(data.accessToken);
    setUser(data.user);
    socket?.disconnect();
    connectSocket(data.accessToken);
    queryClient.invalidateQueries();
    return data.user;
  };

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{ accessToken: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRefresh: true,
    });
    return handleAuthSuccess(data);
  };

  const registerStudent = async (payload: {
    name: string;
    email: string;
    password: string;
    studentId: string;
    department: string;
    course: string;
    semester: number;
    phone: string;
  }) => {
    const data = await apiFetch<{ accessToken: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRefresh: true,
    });
    return handleAuthSuccess(data);
  };

  const bootstrapAdmin = async (payload: {
    name: string;
    email: string;
    password: string;
    createSampleAccounts: boolean;
  }) => {
    const data = await apiFetch<{ accessToken: string; user: AuthUser }>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRefresh: true,
    });
    setNeedsBootstrap(false);
    return handleAuthSuccess(data);
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // ignore
    }
    setApiAccessToken(null);
    setUser(null);
    socket?.disconnect();
    setSocket(null);
    queryClient.clear();
  };

  const refreshProfile = async () => {
    const data = await apiFetch<{ user: AuthUser }>('/api/auth/me');
    setUser(data.user);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        needsBootstrap,
        login,
        registerStudent,
        bootstrapAdmin,
        logout,
        refreshProfile,
        socket,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
