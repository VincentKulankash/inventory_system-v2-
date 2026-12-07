import { createContext, useContext } from 'react';
import type { AdminSession, LoginRequest } from '../types/auth';

export interface AuthContextValue {
  session: AdminSession | null;
  isLoading: boolean;
  login: (payload: LoginRequest) => Promise<AdminSession>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
