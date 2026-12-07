import { cloneProduct, mockDb } from '../mocks/mockStore';
import { ApiClientError } from '../types/api';
import type {
  CreateProductRequest,
  ListProductsParams,
  Product,
  UpdateProductRequest,
} from '../types/product';
import { API_CONFIG, API_ENDPOINTS, httpRequest, simulateLatency } from './api';

export const productService = {
  async listProducts(params: ListProductsParams = {}): Promise<Product[]> {
    if (API_CONFIG.mode === 'http') {
      const qs = new URLSearchParams();
      if (params.show_discontinued) qs.set('show_discontinued', 'true');
      if (params.category) qs.set('category', params.category);
      if (params.search) qs.set('search', params.search);
      const query = qs.toString();
      return httpRequest<Product[]>(`${API_ENDPOINTS.products.list}${query ? `?${query}` : ''}`);
    }

    await simulateLatency();
    const showDiscontinued = Boolean(params.show_discontinued);
    const category = params.category?.trim().toLowerCase() ?? '';
    const search = params.search?.trim().toLowerCase() ?? '';

    return mockDb.products
      .filter((p) => (showDiscontinued ? true : p.is_active))
      .filter((p) => (category ? p.category.toLowerCase().includes(category) : true))
      .filter((p) => (search ? p.product_name.toLowerCase().includes(search) : true))
      .map(cloneProduct);
  },

  async getProduct(productId: number): Promise<Product> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<Product>(API_ENDPOINTS.products.detail(productId));
    }

    await simulateLatency();
    const found = mockDb.products.find((p) => p.product_id === productId);
    if (!found) {
      throw new ApiClientError('Product not found.', 404);
    }
    return cloneProduct(found);
  },

  async listCategories(): Promise<string[]> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<string[]>(API_ENDPOINTS.products.categories);
    }

    await simulateLatency(50);
    const set = new Set(
      mockDb.products.filter((p) => p.is_active).map((p) => p.category.trim()).filter(Boolean),
    );
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  },

  async createProduct(payload: CreateProductRequest): Promise<Product> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<Product>(API_ENDPOINTS.products.list, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await simulateLatency();
    const name = payload.product_name.trim();
    const category = payload.category.trim();
    if (!name || !category) {
      throw new ApiClientError('Product name and category are required.', 400);
    }
    if (payload.buying_price < 0 || payload.selling_price < 0 || payload.quantity_in_stock < 0) {
      throw new ApiClientError('Prices and stock quantity cannot be negative.', 400);
    }

    const now = new Date().toISOString();
    const created: Product = {
      product_id: mockDb.nextProductId++,
      product_name: name,
      description: payload.description?.trim() || null,
      category,
      buying_price: payload.buying_price,
      selling_price: payload.selling_price,
      quantity_in_stock: payload.quantity_in_stock,
      low_stock_threshold: payload.low_stock_threshold || 5,
      image_path: payload.image_path ?? null,
      is_active: true,
      created_at: now,
      updated_at: now,
      variants: [],
    };
    mockDb.products.push(created);
    return cloneProduct(created);
  },

  async updateProduct(productId: number, payload: UpdateProductRequest): Promise<Product> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<Product>(API_ENDPOINTS.products.detail(productId), {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }

    await simulateLatency();
    const target = mockDb.products.find((p) => p.product_id === productId);
    if (!target) {
      throw new ApiClientError('Product not found.', 404);
    }

    if (payload.product_name !== undefined) target.product_name = payload.product_name.trim();
    if (payload.description !== undefined) target.description = payload.description?.trim() || null;
    if (payload.category !== undefined) target.category = payload.category.trim();
    if (payload.buying_price !== undefined) target.buying_price = payload.buying_price;
    if (payload.selling_price !== undefined) target.selling_price = payload.selling_price;
    if (payload.quantity_in_stock !== undefined) target.quantity_in_stock = payload.quantity_in_stock;
    if (payload.low_stock_threshold !== undefined) target.low_stock_threshold = payload.low_stock_threshold;
    target.updated_at = new Date().toISOString();

    target.variants.forEach((v) => {
      v.product_name = target.product_name;
    });

    return cloneProduct(target);
  },

  async discontinueProduct(productId: number): Promise<Product> {
    if (API_CONFIG.mode === 'http') {
      const res = await httpRequest<{ product: Product }>(
        API_ENDPOINTS.products.discontinue(productId),
        { method: 'PUT' },
      );
      return res.product;
    }

    await simulateLatency();
    const target = mockDb.products.find((p) => p.product_id === productId);
    if (!target) throw new ApiClientError('Product not found.', 404);
    target.is_active = false;
    target.updated_at = new Date().toISOString();
    return cloneProduct(target);
  },

  async restoreProduct(productId: number): Promise<Product> {
    if (API_CONFIG.mode === 'http') {
      const res = await httpRequest<{ product: Product }>(
        API_ENDPOINTS.products.restore(productId),
        { method: 'PUT' },
      );
      return res.product;
    }

    await simulateLatency();
    const target = mockDb.products.find((p) => p.product_id === productId);
    if (!target) throw new ApiClientError('Product not found.', 404);
    target.is_active = true;
    target.updated_at = new Date().toISOString();
    return cloneProduct(target);
  },
};
