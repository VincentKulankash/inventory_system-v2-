export interface CartItem {
  cartKey: string;
  product_id: number;
  variant_id: number | null;
  product_name: string;
  variant_label: string | null;
  selling_price: number;
  buying_price: number;
  available_stock: number;
  quantity: number;
}

export interface SaleLineInput {
  product_id: number;
  variant_id?: number | null;
  quantity_sold: number;
}

/**
 * Proposed V2 checkout payload for atomic multi-item cart recording.
 */
export interface CreateSaleCheckoutRequest {
  items: SaleLineInput[];
  payment_method_id: number;
  paybill_id?: number | null;
}

export interface SaleRecord {
  sale_id: number;
  product_id: number;
  variant_id: number | null;
  product_name: string | null;
  variant: string | null;
  quantity_sold: number;
  selling_price_at_sale: number;
  buying_price_at_sale: number;
  total_revenue: number;
  total_cost: number;
  profit: number;
  payment_method_id: number;
  payment_method: string | null;
  paybill_id: number | null;
  paybill: string | null;
  sale_date: string;
}

export interface CreateSaleCheckoutResponse {
  message: string;
  sales: SaleRecord[];
  total_revenue: number;
  total_cost: number;
  total_profit: number;
}
