import { mockDb } from '../mocks/mockStore';
import { ApiClientError } from '../types/api';
import type {
  CreateSaleCheckoutRequest,
  CreateSaleCheckoutResponse,
  SaleRecord,
} from '../types/sale';
import { API_CONFIG, API_ENDPOINTS, httpRequest, simulateLatency } from './api';

export const salesService = {
  async listSales(): Promise<SaleRecord[]> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<SaleRecord[]>(API_ENDPOINTS.sales.list);
    }

    await simulateLatency();
    return [...mockDb.sales]
      .sort((a, b) => new Date(b.sale_date).getTime() - new Date(a.sale_date).getTime())
      .map((s) => ({ ...s }));
  },

  async createSaleCheckout(
    payload: CreateSaleCheckoutRequest,
  ): Promise<CreateSaleCheckoutResponse> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<CreateSaleCheckoutResponse>(API_ENDPOINTS.sales.checkout, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await simulateLatency(180);

    if (!payload.items || payload.items.length === 0) {
      throw new ApiClientError('Please add at least one item to complete the sale.', 400);
    }

    const paymentMethod = mockDb.paymentMethods.find(
      (m) => m.payment_method_id === payload.payment_method_id,
    );
    if (!paymentMethod) {
      throw new ApiClientError('Please select a valid payment method.', 400);
    }

    let paybill = null;
    if (paymentMethod.method_name.toLowerCase() === 'mpesa') {
      if (!payload.paybill_id) {
        throw new ApiClientError('Please select an M-Pesa business number.', 400);
      }
      paybill = mockDb.paybills.find(
        (p) =>
          p.paybill_id === payload.paybill_id &&
          p.payment_method_id === paymentMethod.payment_method_id,
      );
      if (!paybill) {
        throw new ApiClientError('Selected M-Pesa business number is invalid.', 400);
      }
    }

    // Validate entire cart before mutating stock (atomic checkout semantics)
    const plannedDeductions: Array<{
      productId: number;
      variantId: number | null;
      productName: string;
      variantLabel: string | null;
      quantity: number;
      sellingPrice: number;
      buyingPrice: number;
    }> = [];

    const reservedByKey = new Map<string, number>();

    for (const line of payload.items) {
      if (!Number.isInteger(line.quantity_sold) || line.quantity_sold <= 0) {
        throw new ApiClientError('Sale quantity must be at least 1.', 400);
      }

      const product = mockDb.products.find((p) => p.product_id === line.product_id);
      if (!product || !product.is_active) {
        throw new ApiClientError('One of the selected products is unavailable.', 400);
      }

      const activeVariants = product.variants.filter((v) => v.is_active);
      if (activeVariants.length > 0 && !line.variant_id) {
        throw new ApiClientError(
          `Product "${product.product_name}" requires selecting a variant.`,
          400,
        );
      }

      if (line.variant_id) {
        const variant = activeVariants.find((v) => v.variant_id === line.variant_id);
        if (!variant) {
          throw new ApiClientError(
            `Selected variant for "${product.product_name}" is unavailable.`,
            400,
          );
        }
        const key = `v_${variant.variant_id}`;
        const alreadyReserved = reservedByKey.get(key) ?? 0;
        if (variant.quantity_in_stock - alreadyReserved < line.quantity_sold) {
          throw new ApiClientError(
            `Insufficient stock for ${product.product_name} (${variant.label}).`,
            400,
          );
        }
        reservedByKey.set(key, alreadyReserved + line.quantity_sold);
        plannedDeductions.push({
          productId: product.product_id,
          variantId: variant.variant_id,
          productName: product.product_name,
          variantLabel: variant.label,
          quantity: line.quantity_sold,
          sellingPrice: variant.selling_price,
          buyingPrice: variant.buying_price,
        });
      } else {
        const key = `p_${product.product_id}`;
        const alreadyReserved = reservedByKey.get(key) ?? 0;
        if (product.quantity_in_stock - alreadyReserved < line.quantity_sold) {
          throw new ApiClientError(
            `Insufficient stock for ${product.product_name}.`,
            400,
          );
        }
        reservedByKey.set(key, alreadyReserved + line.quantity_sold);
        plannedDeductions.push({
          productId: product.product_id,
          variantId: null,
          productName: product.product_name,
          variantLabel: null,
          quantity: line.quantity_sold,
          sellingPrice: product.selling_price,
          buyingPrice: product.buying_price,
        });
      }
    }

    // Apply all stock deductions and append immutable sale snapshots
    const saleTimestamp = new Date().toISOString();
    const createdSales: SaleRecord[] = [];
    let totalRevenue = 0;
    let totalCost = 0;
    let totalProfit = 0;

    for (const item of plannedDeductions) {
      const product = mockDb.products.find((p) => p.product_id === item.productId)!;
      if (item.variantId) {
        const variant = product.variants.find((v) => v.variant_id === item.variantId)!;
        variant.quantity_in_stock -= item.quantity;
      } else {
        product.quantity_in_stock -= item.quantity;
      }
      product.updated_at = saleTimestamp;

      const lineRevenue = item.quantity * item.sellingPrice;
      const lineCost = item.quantity * item.buyingPrice;
      const lineProfit = lineRevenue - lineCost;

      const record: SaleRecord = {
        sale_id: mockDb.nextSaleId++,
        product_id: item.productId,
        variant_id: item.variantId,
        product_name: item.productName,
        variant: item.variantLabel,
        quantity_sold: item.quantity,
        selling_price_at_sale: item.sellingPrice,
        buying_price_at_sale: item.buyingPrice,
        total_revenue: lineRevenue,
        total_cost: lineCost,
        profit: lineProfit,
        payment_method_id: paymentMethod.payment_method_id,
        payment_method: paymentMethod.method_name,
        paybill_id: paybill ? paybill.paybill_id : null,
        paybill: paybill ? paybill.paybill_name : null,
        sale_date: saleTimestamp,
      };
      mockDb.sales.push(record);
      createdSales.push({ ...record });

      totalRevenue += lineRevenue;
      totalCost += lineCost;
      totalProfit += lineProfit;
    }

    return {
      message: `Sale completed (${createdSales.length} line item${createdSales.length > 1 ? 's' : ''}).`,
      sales: createdSales,
      total_revenue: totalRevenue,
      total_cost: totalCost,
      total_profit: totalProfit,
    };
  },
};
