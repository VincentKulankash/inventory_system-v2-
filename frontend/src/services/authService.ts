import type {
  AdminSession,
  LoginRequest,
  LoginResponse,
  RecoveryRequestPayload,
  RecoveryVerifyPayload,
  SetupStatusResponse,
  SetupTotpInitResponse,
} from '../types/auth';
import { API_ENDPOINTS, clearCsrfToken, httpRequest } from './api';

export const authService = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    const email = payload.email.trim().toLowerCase();
    const res = await httpRequest<LoginResponse>(API_ENDPOINTS.auth.login, {
      method: 'POST',
      body: JSON.stringify({
        email,
        password: payload.password,
        totp_code: payload.totp_code.trim(),
      }),
    });
    clearCsrfToken();
    return res;
  },

  async logout(): Promise<void> {
    await httpRequest<void>(API_ENDPOINTS.auth.logout, { method: 'POST' });
    clearCsrfToken();
  },

  async getSession(): Promise<AdminSession | null> {
    try {
      const res = await httpRequest<LoginResponse>(API_ENDPOINTS.auth.me, {
        headers: { 'X-Background-Poll': 'true' },
      });
      return res.session;
    } catch {
      return null;
    }
  },

  async getSetupStatus(): Promise<SetupStatusResponse> {
    return httpRequest<SetupStatusResponse>(API_ENDPOINTS.auth.setupStatus);
  },

  async registerFirstAdmin(email: string, password: string): Promise<{ message: string; next_step: string }> {
    const res = await httpRequest<{ message: string; next_step: string }>(
      API_ENDPOINTS.auth.setupRegister,
      {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      },
    );
    clearCsrfToken();
    return res;
  },

  async verifyPrimaryEmail(code: string, email?: string): Promise<{ message: string; next_step: string }> {
    return httpRequest(API_ENDPOINTS.auth.setupVerifyPrimary, {
      method: 'POST',
      body: JSON.stringify({ code: code.trim(), email }),
    });
  },

  async initTotpSetup(email?: string): Promise<SetupTotpInitResponse> {
    return httpRequest<SetupTotpInitResponse>(API_ENDPOINTS.auth.setupTotpInit, {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async confirmTotpSetup(totpCode: string, email?: string): Promise<{ message: string; setup_complete: boolean }> {
    return httpRequest(API_ENDPOINTS.auth.setupTotpConfirm, {
      method: 'POST',
      body: JSON.stringify({ totp_code: totpCode.trim(), email }),
    });
  },

  async setRecoveryEmail(recoveryEmail: string, email?: string): Promise<{ message: string; next_step: string }> {
    return httpRequest(API_ENDPOINTS.auth.setupRecoveryEmail, {
      method: 'POST',
      body: JSON.stringify({ recovery_email: recoveryEmail.trim().toLowerCase(), email }),
    });
  },

  async verifyRecoveryEmail(code: string, email?: string): Promise<{ message: string; setup_complete: boolean }> {
    return httpRequest(API_ENDPOINTS.auth.setupVerifyRecovery, {
      method: 'POST',
      body: JSON.stringify({ code: code.trim(), email }),
    });
  },

  async requestAccountRecovery(payload: RecoveryRequestPayload): Promise<{ message: string }> {
    return httpRequest(API_ENDPOINTS.auth.recoveryRequest, {
      method: 'POST',
      body: JSON.stringify({
        email: payload.email.trim().toLowerCase(),
        recovery_email: payload.recovery_email.trim().toLowerCase(),
      }),
    });
  },

  async completeAccountRecovery(payload: RecoveryVerifyPayload): Promise<{ message: string; next_step: string }> {
    const res = await httpRequest<{ message: string; next_step: string }>(
      API_ENDPOINTS.auth.recoveryVerify,
      {
        method: 'POST',
        body: JSON.stringify({
          email: payload.email.trim().toLowerCase(),
          recovery_email: payload.recovery_email.trim().toLowerCase(),
          code: payload.code.trim(),
          new_password: payload.new_password,
        }),
      },
    );
    clearCsrfToken();
    return res;
  },
};
