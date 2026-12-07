import { mockDb } from '../mocks/mockStore';
import { ApiClientError } from '../types/api';
import type { LowStockAlertItem, RestockRequest, RestockResponse } from '../types/inventory';
import { API_CONFIG, API_ENDPOINTS, httpRequest, simulateLatency } from './api';

export function computeLowStockAlerts(): LowStockAlertItem[] {
  const alerts: LowStockAlertItem[] = [];

  for (const product of mockDb.products) {
    if (!product.is_active) continue;

    const activeVariants = product.variants.filter((v) => v.is_active);
    if (activeVariants.length > 0) {
      for (const variant of activeVariants) {
        if (variant.quantity_in_stock <= variant.low_stock_threshold) {
          alerts.push({
            key: `v_${variant.variant_id}`,
            product_id: product.product_id,
            variant_id: variant.variant_id,
            product_name: product.product_name,
            variant_label: variant.label,
            category: product.category,
            quantity_in_stock: variant.quantity_in_stock,
            low_stock_threshold: variant.low_stock_threshold,
          });
        }
      }
    } else if (product.quantity_in_stock <= product.low_stock_threshold) {
      alerts.push({
        key: `p_${product.product_id}`,
        product_id: product.product_id,
        variant_id: null,
        product_name: product.product_name,
        variant_label: null,
        category: product.category,
        quantity_in_stock: product.quantity_in_stock,
        low_stock_threshold: product.low_stock_threshold,
      });
    }
  }

  return alerts.sort((a, b) => a.quantity_in_stock - b.quantity_in_stock);
}

export const inventoryService = {
  async restockItem(payload: RestockRequest): Promise<RestockResponse> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<RestockResponse>(API_ENDPOINTS.inventory.restock, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await simulateLatency();
    if (!Number.isInteger(payload.quantity_added) || payload.quantity_added <= 0) {
      throw new ApiClientError('Restock quantity must be at least 1 unit.', 400);
    }

    const product = mockDb.products.find((p) => p.product_id === payload.product_id);
    if (!product || !product.is_active) {
      throw new ApiClientError('Selected product was not found or is discontinued.', 404);
    }

    const activeVariants = product.variants.filter((v) => v.is_active);
    if (activeVariants.length > 0) {
      if (!payload.variant_id) {
        throw new ApiClientError('Please select which variant to restock.', 400);
      }
      const variant = activeVariants.find((v) => v.variant_id === payload.variant_id);
      if (!variant) {
        throw new ApiClientError('Selected variant was not found for this product.', 404);
      }
      const previous = variant.quantity_in_stock;
      variant.quantity_in_stock += payload.quantity_added;
      product.updated_at = new Date().toISOString();
      return {
        message: `Restocked ${product.product_name} (${variant.label}) to ${variant.quantity_in_stock} units.`,
        product_id: product.product_id,
        variant_id: variant.variant_id,
        previous_stock: previous,
        new_quantity_in_stock: variant.quantity_in_stock,
      };
    }

    const previous = product.quantity_in_stock;
    product.quantity_in_stock += payload.quantity_added;
    product.updated_at = new Date().toISOString();
    return {
      message: `Restocked ${product.product_name} to ${product.quantity_in_stock} units.`,
      product_id: product.product_id,
      variant_id: null,
      previous_stock: previous,
      new_quantity_in_stock: product.quantity_in_stock,
    };
  },

  async listLowStockAlerts(): Promise<LowStockAlertItem[]> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<LowStockAlertItem[]>(API_ENDPOINTS.inventory.lowStock);
    }

    await simulateLatency(80);
    return computeLowStockAlerts();
  },
};
