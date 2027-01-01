export interface AdminSession {
  email: string;
  displayName: string;
  authenticatedAt: string;
  authMode: 'backend';
}

export interface LoginRequest {
  email: string;
  password: string;
  totp_code: string;
}

export interface LoginResponse {
  message?: string;
  user?: {
    user_id: number;
    email: string;
  };
  session: AdminSession;
}

export type OnboardingStep =
  | 'register'
  | 'verify_primary_email'
  | 'setup_totp'
  | 'verify_recovery_email'
  | 'complete';

export interface SetupStatusResponse {
  has_admin: boolean;
  setup_complete: boolean;
  next_step: OnboardingStep;
  email?: string;
}

export interface SetupTotpInitResponse {
  message: string;
  provisioning_uri: string;
  next_step: OnboardingStep;
}

export interface RecoveryRequestPayload {
  email: string;
  recovery_email: string;
}

export interface RecoveryVerifyPayload {
  email: string;
  recovery_email: string;
  code: string;
  new_password: string;
}
