import type { LowStockAlertItem } from './inventory';
import type { SaleRecord } from './sale';

export interface ReportSummary {
  total_revenue: number;
  total_cost: number;
  total_profit: number;
  total_items_sold: number;
  total_transactions?: number;
}

export interface CategoryBreakdownItem {
  category: string;
  revenue: number;
  profit: number;
  items_sold?: number;
}

export interface PaymentBreakdownItem {
  method: string;
  revenue: number;
  profit?: number;
  transactions: number;
}

export interface OverallReportResponse {
  summary: ReportSummary;
  low_stock_items: LowStockAlertItem[];
  sales_by_category: CategoryBreakdownItem[];
}

export interface DailyReportResponse {
  date: string;
  summary: ReportSummary;
  sales: SaleRecord[];
  payment_breakdown: PaymentBreakdownItem[];
}

export interface RangeReportRequest {
  start: string;
  end: string;
}

export interface RangeReportResponse {
  start_date: string;
  end_date: string;
  summary: ReportSummary;
  sales: SaleRecord[];
  category_breakdown: CategoryBreakdownItem[];
  payment_breakdown: PaymentBreakdownItem[];
}

export type ExportFormat = 'pdf' | 'excel';

export interface ExportReportRequest {
  format: ExportFormat;
  start?: string;
  end?: string;
}

export interface ExportReportResult {
  format: ExportFormat;
  filename: string;
  record_count: number;
  simulated: boolean;
  message: string;
}
