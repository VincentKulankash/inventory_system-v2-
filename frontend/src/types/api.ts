export type ApiMode = 'mock' | 'http';

export interface ApiErrorPayload {
  error: string;
  details?: Record<string, string>;
}

/**
 * Typed HTTP/service error thrown by the centralized API client and mock services.
 */
export class ApiClientError extends Error {
  status: number;
  details?: Record<string, string>;

  constructor(message: string, status = 400, details?: Record<string, string>) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.details = details;
  }
}
