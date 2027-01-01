export interface AdminSession {
  email: string;
  displayName: string;
  authenticatedAt: string;
  /** Clearly distinguishes simulated frontend auth from future Flask backend sessions. */
  authMode: 'simulated';
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  session: AdminSession;
}
