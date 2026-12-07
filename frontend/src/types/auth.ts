export interface AdminSession {
  username: string;
  displayName: string;
  authenticatedAt: string;
  /** Clearly distinguishes simulated frontend auth from future Flask backend sessions. */
  authMode: 'simulated';
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  session: AdminSession;
}
