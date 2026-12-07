import { ApiClientError } from '../types/api';
import type { AdminSession, LoginRequest, LoginResponse } from '../types/auth';
import { API_CONFIG, API_ENDPOINTS, httpRequest, simulateLatency } from './api';

const SIMULATED_SESSION_KEY = 'mbogo_v2_simulated_session';

/**
 * Simulated single-administrator credentials for frontend-only prototyping.
 * Real password hashing and session management will be handled by the future Flask backend.
 */
export const SIMULATED_ADMIN_HINT = {
  username: 'admin',
  password: 'password123',
} as const;

export const authService = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<LoginResponse>(API_ENDPOINTS.auth.login, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await simulateLatency(180);

    const username = payload.username.trim();
    const password = payload.password;

    if (!username || !password) {
      throw new ApiClientError('Please enter both username and password.', 400);
    }

    if (username.toLowerCase() !== SIMULATED_ADMIN_HINT.username || password.length < 4) {
      throw new ApiClientError(
        'Invalid administrator credentials. Use username "admin" for the frontend prototype.',
        401,
      );
    }

    const session: AdminSession = {
      username: 'admin',
      displayName: 'Store Administrator',
      authenticatedAt: new Date().toISOString(),
      authMode: 'simulated',
    };

    sessionStorage.setItem(SIMULATED_SESSION_KEY, JSON.stringify(session));
    return { session };
  },

  async logout(): Promise<void> {
    if (API_CONFIG.mode === 'http') {
      await httpRequest<void>(API_ENDPOINTS.auth.logout, { method: 'POST' });
      return;
    }

    await simulateLatency(60);
    sessionStorage.removeItem(SIMULATED_SESSION_KEY);
  },

  async getSession(): Promise<AdminSession | null> {
    if (API_CONFIG.mode === 'http') {
      try {
        const res = await httpRequest<LoginResponse>(API_ENDPOINTS.auth.me);
        return res.session;
      } catch {
        return null;
      }
    }

    const raw = sessionStorage.getItem(SIMULATED_SESSION_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AdminSession;
    } catch {
      sessionStorage.removeItem(SIMULATED_SESSION_KEY);
      return null;
    }
  },
};
