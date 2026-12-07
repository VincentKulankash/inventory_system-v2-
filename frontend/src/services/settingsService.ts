import { mockDb } from '../mocks/mockStore';
import { ApiClientError } from '../types/api';
import type {
  CreatePaybillRequest,
  CreatePaymentMethodRequest,
  Paybill,
  PaymentMethod,
} from '../types/settings';
import { API_CONFIG, API_ENDPOINTS, httpRequest, simulateLatency } from './api';

export const settingsService = {
  async listPaymentMethods(): Promise<PaymentMethod[]> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<PaymentMethod[]>(API_ENDPOINTS.settings.paymentMethods);
    }

    await simulateLatency(80);
    return mockDb.paymentMethods.map((m) => ({ ...m }));
  },

  async createPaymentMethod(payload: CreatePaymentMethodRequest): Promise<PaymentMethod> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<PaymentMethod>(API_ENDPOINTS.settings.paymentMethods, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await simulateLatency();
    const name = payload.method_name.trim();
    if (!name) {
      throw new ApiClientError('Please enter a payment method name.', 400);
    }
    const exists = mockDb.paymentMethods.some(
      (m) => m.method_name.toLowerCase() === name.toLowerCase(),
    );
    if (exists) {
      throw new ApiClientError(`Payment method "${name}" already exists.`, 409);
    }

    const created: PaymentMethod = {
      payment_method_id: mockDb.nextPaymentMethodId++,
      method_name: name,
    };
    mockDb.paymentMethods.push(created);
    return { ...created };
  },

  async deletePaymentMethod(methodId: number): Promise<void> {
    if (API_CONFIG.mode === 'http') {
      await httpRequest<void>(API_ENDPOINTS.settings.paymentMethodDetail(methodId), {
        method: 'DELETE',
      });
      return;
    }

    await simulateLatency();
    const method = mockDb.paymentMethods.find((m) => m.payment_method_id === methodId);
    if (!method) throw new ApiClientError('Payment method not found.', 404);

    const hasSales = mockDb.sales.some((s) => s.payment_method_id === methodId);
    if (hasSales) {
      throw new ApiClientError(
        `Cannot delete "${method.method_name}" — it has sales records attached.`,
        409,
      );
    }

    mockDb.paybills = mockDb.paybills.filter((p) => p.payment_method_id !== methodId);
    mockDb.paymentMethods = mockDb.paymentMethods.filter(
      (m) => m.payment_method_id !== methodId,
    );
  },

  async listPaybills(): Promise<Paybill[]> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<Paybill[]>(API_ENDPOINTS.settings.paybills);
    }

    await simulateLatency(80);
    return mockDb.paybills.map((p) => ({ ...p }));
  },

  async createPaybill(payload: CreatePaybillRequest): Promise<Paybill> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<Paybill>(API_ENDPOINTS.settings.paybills, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await simulateLatency();
    const name = payload.paybill_name.trim();
    const number = payload.paybill_number.trim();
    if (!name || !number) {
      throw new ApiClientError('Please enter both the business name and number.', 400);
    }

    const created: Paybill = {
      paybill_id: mockDb.nextPaybillId++,
      paybill_name: name,
      paybill_number: number,
      payment_method_id: payload.payment_method_id,
    };
    mockDb.paybills.push(created);
    return { ...created };
  },

  async deletePaybill(paybillId: number): Promise<void> {
    if (API_CONFIG.mode === 'http') {
      await httpRequest<void>(API_ENDPOINTS.settings.paybillDetail(paybillId), {
        method: 'DELETE',
      });
      return;
    }

    await simulateLatency();
    const paybill = mockDb.paybills.find((p) => p.paybill_id === paybillId);
    if (!paybill) throw new ApiClientError('Paybill not found.', 404);

    const hasSales = mockDb.sales.some((s) => s.paybill_id === paybillId);
    if (hasSales) {
      throw new ApiClientError(
        `Cannot remove "${paybill.paybill_name}" — it has sales records attached.`,
        409,
      );
    }

    mockDb.paybills = mockDb.paybills.filter((p) => p.paybill_id !== paybillId);
  },
};
