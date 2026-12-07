export interface RestockRequest {
  product_id: number;
  variant_id?: number | null;
  quantity_added: number;
}

export interface RestockResponse {
  message: string;
  product_id: number;
  variant_id: number | null;
  previous_stock: number;
  new_quantity_in_stock: number;
}

export interface LowStockAlertItem {
  key: string;
  product_id: number;
  variant_id: number | null;
  product_name: string;
  variant_label: string | null;
  category: string;
  quantity_in_stock: number;
  low_stock_threshold: number;
}
