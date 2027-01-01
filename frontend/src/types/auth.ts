export interface AdminSession {
  email: string;
  displayName: string;
  authenticatedAt: string;
  /** Clearly distinguishes simulated frontend auth from Flask backend sessions. */
  authMode: 'simulated' | 'backend';
}

export interface LoginRequest {
  email: string;
  password: string;
  totp_code?: string;
}

export interface LoginResponse {
  session: AdminSession;
}
