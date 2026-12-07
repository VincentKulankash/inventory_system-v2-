import { mockDb } from '../mocks/mockStore';
import { ApiClientError } from '../types/api';
import type {
  CategoryBreakdownItem,
  DailyReportResponse,
  ExportReportRequest,
  ExportReportResult,
  OverallReportResponse,
  PaymentBreakdownItem,
  RangeReportRequest,
  RangeReportResponse,
} from '../types/report';
import type { SaleRecord } from '../types/sale';
import { getLocalIsoDate } from '../utils/format';
import { API_CONFIG, API_ENDPOINTS, httpRequest, simulateLatency } from './api';
import { computeLowStockAlerts } from './inventoryService';

function aggregateCategoryBreakdown(sales: SaleRecord[]): CategoryBreakdownItem[] {
  const productCategoryMap = new Map<number, string>();
  for (const p of mockDb.products) {
    productCategoryMap.set(p.product_id, p.category);
  }

  const byCategory = new Map<string, CategoryBreakdownItem>();
  for (const sale of sales) {
    const category = productCategoryMap.get(sale.product_id) ?? 'Uncategorized';
    const current = byCategory.get(category) ?? {
      category,
      revenue: 0,
      profit: 0,
      items_sold: 0,
    };
    current.revenue += sale.total_revenue;
    current.profit += sale.profit;
    current.items_sold = (current.items_sold ?? 0) + sale.quantity_sold;
    byCategory.set(category, current);
  }

  return Array.from(byCategory.values()).sort((a, b) => b.revenue - a.revenue);
}

function aggregatePaymentBreakdown(sales: SaleRecord[]): PaymentBreakdownItem[] {
  const byMethod = new Map<string, PaymentBreakdownItem>();
  for (const sale of sales) {
    const method = sale.payment_method ?? 'Unknown';
    const current = byMethod.get(method) ?? {
      method,
      revenue: 0,
      profit: 0,
      transactions: 0,
    };
    current.revenue += sale.total_revenue;
    current.profit = (current.profit ?? 0) + sale.profit;
    current.transactions += 1;
    byMethod.set(method, current);
  }
  return Array.from(byMethod.values()).sort((a, b) => b.revenue - a.revenue);
}

export const reportsService = {
  async getOverallReport(): Promise<OverallReportResponse> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<OverallReportResponse>(API_ENDPOINTS.reports.overall);
    }

    await simulateLatency();
    const allSales = mockDb.sales;
    const summary = allSales.reduce(
      (acc, sale) => {
        acc.total_revenue += sale.total_revenue;
        acc.total_cost += sale.total_cost;
        acc.total_profit += sale.profit;
        acc.total_items_sold += sale.quantity_sold;
        return acc;
      },
      { total_revenue: 0, total_cost: 0, total_profit: 0, total_items_sold: 0 },
    );

    return {
      summary,
      low_stock_items: computeLowStockAlerts(),
      sales_by_category: aggregateCategoryBreakdown(allSales),
    };
  },

  async getDailyReport(): Promise<DailyReportResponse> {
    if (API_CONFIG.mode === 'http') {
      return httpRequest<DailyReportResponse>(API_ENDPOINTS.reports.daily);
    }

    await simulateLatency();
    const todayIso = getLocalIsoDate();
    const salesToday = mockDb.sales
      .filter((s) => getLocalIsoDate(new Date(s.sale_date)) === todayIso)
      .sort((a, b) => new Date(b.sale_date).getTime() - new Date(a.sale_date).getTime())
      .map((s) => ({ ...s }));

    const summary = salesToday.reduce(
      (acc, sale) => {
        acc.total_revenue += sale.total_revenue;
        acc.total_cost += sale.total_cost;
        acc.total_profit += sale.profit;
        acc.total_items_sold += sale.quantity_sold;
        acc.total_transactions = (acc.total_transactions ?? 0) + 1;
        return acc;
      },
      {
        total_revenue: 0,
        total_cost: 0,
        total_profit: 0,
        total_items_sold: 0,
        total_transactions: 0,
      },
    );

    return {
      date: todayIso,
      summary,
      sales: salesToday,
      payment_breakdown: aggregatePaymentBreakdown(salesToday),
    };
  },

  async getRangeReport(params: RangeReportRequest): Promise<RangeReportResponse> {
    if (API_CONFIG.mode === 'http') {
      const qs = new URLSearchParams({ start: params.start, end: params.end });
      return httpRequest<RangeReportResponse>(`${API_ENDPOINTS.reports.range}?${qs.toString()}`);
    }

    await simulateLatency();
    if (!params.start || !params.end) {
      throw new ApiClientError('Both start and end dates are required.', 400);
    }
    if (params.start > params.end) {
      throw new ApiClientError('Start date must be before or equal to end date.', 400);
    }

    const inRange = mockDb.sales
      .filter((s) => {
        const day = getLocalIsoDate(new Date(s.sale_date));
        return day >= params.start && day <= params.end;
      })
      .sort((a, b) => new Date(a.sale_date).getTime() - new Date(b.sale_date).getTime())
      .map((s) => ({ ...s }));

    const summary = inRange.reduce(
      (acc, sale) => {
        acc.total_revenue += sale.total_revenue;
        acc.total_cost += sale.total_cost;
        acc.total_profit += sale.profit;
        acc.total_items_sold += sale.quantity_sold;
        acc.total_transactions = (acc.total_transactions ?? 0) + 1;
        return acc;
      },
      {
        total_revenue: 0,
        total_cost: 0,
        total_profit: 0,
        total_items_sold: 0,
        total_transactions: 0,
      },
    );

    return {
      start_date: params.start,
      end_date: params.end,
      summary,
      sales: inRange,
      category_breakdown: aggregateCategoryBreakdown(inRange),
      payment_breakdown: aggregatePaymentBreakdown(inRange),
    };
  },

  /**
   * Placeholder export interface.
   * In HTTP mode this will trigger the Flask backend's ReportLab (PDF) / OpenPyXL (Excel) download.
   * In mock mode it reports simulated status honestly without claiming backend file generation.
   */
  async exportReport(params: ExportReportRequest): Promise<ExportReportResult> {
    if (API_CONFIG.mode === 'http') {
      const qs = new URLSearchParams({ format: params.format });
      if (params.start && params.end) {
        qs.set('start', params.start);
        qs.set('end', params.end);
      }
      window.open(`${API_CONFIG.baseUrl}${API_ENDPOINTS.reports.export}?${qs.toString()}`, '_blank');
      return {
        format: params.format,
        filename: `sales_report.${params.format === 'excel' ? 'xlsx' : 'pdf'}`,
        record_count: 0,
        simulated: false,
        message: 'Export requested from backend.',
      };
    }

    await simulateLatency(150);
    const matching =
      params.start && params.end
        ? mockDb.sales.filter((s) => {
            const day = getLocalIsoDate(new Date(s.sale_date));
            return day >= params.start! && day <= params.end!;
          })
        : mockDb.sales;

    const rangeLabel = params.start && params.end ? `${params.start}_to_${params.end}` : 'all_time';
    const ext = params.format === 'excel' ? 'xlsx' : 'pdf';
    const filename = `sales_report_${rangeLabel}.${ext}`;

    return {
      format: params.format,
      filename,
      record_count: matching.length,
      simulated: true,
      message: `Simulated ${params.format.toUpperCase()} export (${filename}, ${matching.length} records). Real ${ext.toUpperCase()} generation will run on the Flask backend.`,
    };
  },
};
