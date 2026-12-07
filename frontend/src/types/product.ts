export interface ProductVariant {
  variant_id: number;
  product_id: number;
  product_name?: string | null;
  size: string | null;
  color: string | null;
  material: string | null;
  selling_price: number;
  buying_price: number;
  quantity_in_stock: number;
  low_stock_threshold: number;
  is_active: boolean;
  label: string;
  created_at?: string | null;
}

export interface Product {
  product_id: number;
  product_name: string;
  description: string | null;
  category: string;
  selling_price: number;
  buying_price: number;
  quantity_in_stock: number;
  low_stock_threshold: number;
  image_path: string | null;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
  variants: ProductVariant[];
}

export interface ListProductsParams {
  show_discontinued?: boolean;
  category?: string;
  search?: string;
}

export interface CreateProductRequest {
  product_name: string;
  description?: string | null;
  category: string;
  selling_price: number;
  buying_price: number;
  quantity_in_stock: number;
  low_stock_threshold: number;
  image_path?: string | null;
}

export interface UpdateProductRequest {
  product_name?: string;
  description?: string | null;
  category?: string;
  selling_price?: number;
  buying_price?: number;
  quantity_in_stock?: number;
  low_stock_threshold?: number;
}

export interface CreateVariantRequest {
  size?: string | null;
  color?: string | null;
  material?: string | null;
  selling_price: number;
  buying_price: number;
  quantity_in_stock: number;
  low_stock_threshold: number;
}

export interface UpdateVariantRequest {
  size?: string | null;
  color?: string | null;
  material?: string | null;
  selling_price?: number;
  buying_price?: number;
  quantity_in_stock?: number;
  low_stock_threshold?: number;
}
