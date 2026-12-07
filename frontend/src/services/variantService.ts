import { mockDb } from '../mocks/mockStore';
import { ApiClientError } from '../types/api';
import type {
  CreateVariantRequest,
  ProductVariant,
  UpdateVariantRequest,
} from '../types/product';
import { buildVariantLabel } from '../utils/format';
import { API_CONFIG, API_ENDPOINTS, httpRequest, simulateLatency } from './api';

export const variantService = {
  async listVariants(
    productId: number,
    options: { includeDiscontinued?: boolean } = {},
  ): Promise<ProductVariant[]> {
    if (API_CONFIG.mode === 'http') {
      const qs = options.includeDiscontinued ? '?include_discontinued=true' : '';
      return httpRequest<ProductVariant[]>(
        `${API_ENDPOINTS.variants.byProduct(productId)}${qs}`,
      );
    }

    await simulateLatency(80);
    const product = mockDb.products.find((p) => p.product_id === productId);
    if (!product) throw new ApiClientError('Product not found.', 404);

    return product.variants
      .filter((v) => (options.includeDiscontinued ? true : v.is_active))
      .map((v) => ({ ...v }));
  },

  async createVariant(
    productId: number,
    payload: CreateVariantRequest,
  ): Promise<ProductVariant> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<ProductVariant>(API_ENDPOINTS.variants.byProduct(productId), {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await simulateLatency();
    const product = mockDb.products.find((p) => p.product_id === productId);
    if (!product) throw new ApiClientError('Product not found.', 404);

    if (payload.buying_price <= 0 || payload.selling_price <= 0) {
      throw new ApiClientError('Variant buying and selling prices must be greater than 0.', 400);
    }
    if (payload.quantity_in_stock < 0) {
      throw new ApiClientError('Variant stock cannot be negative.', 400);
    }

    const size = payload.size?.trim() || null;
    const color = payload.color?.trim() || null;
    const material = payload.material?.trim() || null;

    const created: ProductVariant = {
      variant_id: mockDb.nextVariantId++,
      product_id: productId,
      product_name: product.product_name,
      size,
      color,
      material,
      buying_price: payload.buying_price,
      selling_price: payload.selling_price,
      quantity_in_stock: payload.quantity_in_stock,
      low_stock_threshold: payload.low_stock_threshold || 5,
      is_active: true,
      label: buildVariantLabel(size, color, material),
      created_at: new Date().toISOString(),
    };

    product.variants.push(created);
    product.updated_at = new Date().toISOString();
    return { ...created };
  },

  async updateVariant(
    variantId: number,
    payload: UpdateVariantRequest,
  ): Promise<ProductVariant> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<ProductVariant>(API_ENDPOINTS.variants.detail(variantId), {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }

    await simulateLatency();
    for (const product of mockDb.products) {
      const variant = product.variants.find((v) => v.variant_id === variantId);
      if (!variant) continue;

      if (payload.size !== undefined) variant.size = payload.size?.trim() || null;
      if (payload.color !== undefined) variant.color = payload.color?.trim() || null;
      if (payload.material !== undefined) variant.material = payload.material?.trim() || null;
      if (payload.buying_price !== undefined) variant.buying_price = payload.buying_price;
      if (payload.selling_price !== undefined) variant.selling_price = payload.selling_price;
      if (payload.quantity_in_stock !== undefined) variant.quantity_in_stock = payload.quantity_in_stock;
      if (payload.low_stock_threshold !== undefined) variant.low_stock_threshold = payload.low_stock_threshold;
      variant.label = buildVariantLabel(variant.size, variant.color, variant.material);
      product.updated_at = new Date().toISOString();
      return { ...variant };
    }

    throw new ApiClientError('Variant not found.', 404);
  },

  async discontinueVariant(variantId: number): Promise<ProductVariant> {
    if (API_CONFIG.mode === 'http') {
      const res = await httpRequest<{ variant: ProductVariant }>(
        API_ENDPOINTS.variants.discontinue(variantId),
        { method: 'PUT' },
      );
      return res.variant;
    }

    await simulateLatency();
    for (const product of mockDb.products) {
      const variant = product.variants.find((v) => v.variant_id === variantId);
      if (!variant) continue;
      variant.is_active = false;
      product.updated_at = new Date().toISOString();
      return { ...variant };
    }

    throw new ApiClientError('Variant not found.', 404);
  },

  async restoreVariant(variantId: number): Promise<ProductVariant> {
    if (API_CONFIG.mode === 'http') {
      const res = await httpRequest<{ variant: ProductVariant }>(
        API_ENDPOINTS.variants.restore(variantId),
        { method: 'PUT' },
      );
      return res.variant;
    }

    await simulateLatency();
    for (const product of mockDb.products) {
      const variant = product.variants.find((v) => v.variant_id === variantId);
      if (!variant) continue;
      variant.is_active = true;
      product.updated_at = new Date().toISOString();
      return { ...variant };
    }

    throw new ApiClientError('Variant not found.', 404);
  },
};
