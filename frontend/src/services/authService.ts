
import { ApiClientError } from '../types/api';
import type { AdminSession, LoginRequest, LoginResponse } from '../types/auth';
import { API_CONFIG, API_ENDPOINTS, clearCsrfToken, httpRequest, simulateLatency } from './api';

const SIMULATED_SESSION_KEY = 'mbogo_v2_simulated_session';

/**
 * Simulated single-administrator credentials for frontend-only prototyping.
 * Real password hashing and session management will be handled by the Flask backend.
 */
export const SIMULATED_ADMIN_HINT = {
  email: 'admin@example.com',
  password: 'password123',
} as const;

export const authService = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    if (API_CONFIG.mode === 'http') {
      const email = payload.email.trim().toLowerCase();

      const res = await httpRequest<LoginResponse>(API_ENDPOINTS.auth.login, {
        method: 'POST',
        body: JSON.stringify({
          email,
          password: payload.password,
          totp_code: payload.totp_code?.trim() ?? '',
        }),
      });
      clearCsrfToken();
      return res;
    }

    await simulateLatency(180);

    const email = payload.email.trim().toLowerCase();
    const password = payload.password;

    if (!email || !password) {
      throw new ApiClientError('Please enter both email and password.', 400);
    }

    if (
      email !== SIMULATED_ADMIN_HINT.email ||
      password.length < 4
    ) {
      throw new ApiClientError(
        'Invalid administrator credentials. Use the configured email for the frontend prototype.',
        401,
      );
    }

    const session: AdminSession = {
      email,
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
      clearCsrfToken();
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
