import { ApiClientError } from '../types/api';
import type { ApiErrorPayload, ApiMode } from '../types/api';

/**
 * Centralized API configuration & proposed Version 2 Flask REST contract.
 *
 * Current mode is `'mock'` (in-memory mock store for Stage 2/3 frontend prototype).
 * Once the Python Flask backend is built, switch `mode` to `'http'` (or read from env)
 * and every service module will route requests to `VITE_API_BASE_URL`.
 */
export const API_CONFIG: {
  baseUrl: string;
  mode: ApiMode;
  mockDelayMs: number;
} = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000/api',
  mode: 'mock',
  mockDelayMs: 120,
};

/**
 * Proposed Flask backend endpoint map (for reference and future HTTP integration).
 */
export const API_ENDPOINTS = {
  auth: {
    login: '/auth/login',
    logout: '/auth/logout',
    me: '/auth/me',
  },
  products: {
    list: '/products',
    detail: (id: number) => `/products/${id}`,
    discontinue: (id: number) => `/products/${id}/discontinue`,
    restore: (id: number) => `/products/${id}/restore`,
    categories: '/categories',
  },
  variants: {
    byProduct: (productId: number) => `/products/${productId}/variants`,
    detail: (variantId: number) => `/variants/${variantId}`,
    discontinue: (variantId: number) => `/variants/${variantId}/discontinue`,
    restore: (variantId: number) => `/variants/${variantId}/restore`,
  },
  inventory: {
    restock: '/inventory/restock',
    lowStock: '/inventory/low-stock',
  },
  sales: {
    list: '/sales',
    checkout: '/sales',
  },
  reports: {
    overall: '/reports',
    daily: '/reports/daily',
    range: '/reports/range',
    export: '/reports/export',
  },
  settings: {
    paymentMethods: '/payment-methods',
    paymentMethodDetail: (id: number) => `/payment-methods/${id}`,
    paybills: '/paybills',
    paybillDetail: (id: number) => `/paybills/${id}`,
  },
} as const;

export async function simulateLatency(ms = API_CONFIG.mockDelayMs): Promise<void> {
  if (ms <= 0) return;
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function httpRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${API_CONFIG.baseUrl}${path}`;
  const response = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const body = isJson ? ((await response.json()) as unknown) : null;

  if (!response.ok) {
    const errPayload = body as Partial<ApiErrorPayload> | null;
    throw new ApiClientError(
      errPayload?.error || `Request failed with status ${response.status}`,
      response.status,
      errPayload?.details,
    );
  }

  return body as T;
}
