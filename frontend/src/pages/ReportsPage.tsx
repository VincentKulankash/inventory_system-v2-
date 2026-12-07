import {
  CurrencyCircleDollar,
  FilePdf,
  FileXls,
  Funnel,
  ShoppingBag,
  TrendUp,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CategoryBreakdownChart } from '../components/domain/CategoryBreakdownChart';
import { Button } from '../components/ui/Button';
import { Card, KpiCard } from '../components/ui/Card';
import { DataTable } from '../components/ui/DataTable';
import type { DataTableColumn } from '../components/ui/DataTable';
import { ErrorSummary, FormField, INPUT_BASE_CLASS } from '../components/ui/FormField';
import type { ValidationIssue } from '../components/ui/FormField';
import { LoadingState } from '../components/ui/LoadingState';
import { useToast } from '../hooks/useToast';
import { reportsService } from '../services/reportsService';
import type { LowStockAlertItem } from '../types/inventory';
import type {
  CategoryBreakdownItem,
  ExportFormat,
  ExportReportResult,
  OverallReportResponse,
  PaymentBreakdownItem,
  RangeReportResponse,
} from '../types/report';
import { formatCurrency } from '../utils/format';

export function ReportsPage() {
  const { showToast } = useToast();

  const [overall, setOverall] = useState<OverallReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  // Date range filter state
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [rangeIssues, setRangeIssues] = useState<ValidationIssue[]>([]);
  const [rangeResult, setRangeResult] = useState<RangeReportResponse | null>(null);
  const [isLoadingRange, setIsLoadingRange] = useState(false);

  // Simulated export state
  const [exportNotice, setExportNotice] = useState<ExportReportResult | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const retryLoad = useCallback(() => {
    setIsLoading(true);
    setLoadError('');
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    reportsService
      .getOverallReport()
      .then((data) => {
        if (!active) return;
        setOverall(data);
        setLoadError('');
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load reports.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleApplyRange = async (e: FormEvent) => {
    e.preventDefault();
    const nextIssues: ValidationIssue[] = [];
    if (!startDate) {
      nextIssues.push({ fieldId: 'report-start-date', message: 'Select a start date.' });
    }
    if (!endDate) {
      nextIssues.push({ fieldId: 'report-end-date', message: 'Select an end date.' });
    }
    if (startDate && endDate && startDate > endDate) {
      nextIssues.push({
        fieldId: 'report-start-date',
        message: 'Start date must be before or equal to end date.',
      });
    }
    setRangeIssues(nextIssues);
    if (nextIssues.length > 0) return;

    setIsLoadingRange(true);
    try {
      const data = await reportsService.getRangeReport({ start: startDate, end: endDate });
      setRangeResult(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to filter range report.', 'error');
      setRangeResult(null);
    } finally {
      setIsLoadingRange(false);
    }
  };

  const handleClearRange = () => {
    setStartDate('');
    setEndDate('');
    setRangeIssues([]);
    setRangeResult(null);
  };

  const handleExport = async (format: ExportFormat, scopedToRange: boolean) => {
    setIsExporting(true);
    try {
      const result = await reportsService.exportReport({
        format,
        start: scopedToRange && rangeResult ? rangeResult.start_date : undefined,
        end: scopedToRange && rangeResult ? rangeResult.end_date : undefined,
      });
      setExportNotice(result);
      showToast(result.message, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export request failed.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const categoryColumns: DataTableColumn<CategoryBreakdownItem>[] = [
    { key: 'category', header: 'Category', render: (c) => <span className="font-medium">{c.category}</span> },
    {
      key: 'revenue',
      header: 'Revenue',
      align: 'right',
      render: (c) => <span className="font-data">{formatCurrency(c.revenue)}</span>,
    },
    {
      key: 'profit',
      header: 'Profit',
      align: 'right',
      render: (c) => <span className="font-data font-semibold text-emerald-700">{formatCurrency(c.profit)}</span>,
    },
  ];

  const rangeCategoryColumns: DataTableColumn<CategoryBreakdownItem>[] = [
    ...categoryColumns,
    {
      key: 'items_sold',
      header: 'Items Sold',
      align: 'right',
      render: (c) => <span className="font-data">{c.items_sold ?? 0}</span>,
    },
  ];

  const paymentColumns: DataTableColumn<PaymentBreakdownItem>[] = [
    { key: 'method', header: 'Method', render: (p) => <span className="font-medium">{p.method}</span> },
    {
      key: 'revenue',
      header: 'Revenue',
      align: 'right',
      render: (p) => <span className="font-data">{formatCurrency(p.revenue)}</span>,
    },
    {
      key: 'transactions',
      header: 'Transactions',
      align: 'right',
      render: (p) => <span className="font-data">{p.transactions}</span>,
    },
  ];

  const lowStockColumns: DataTableColumn<LowStockAlertItem>[] = [
    {
      key: 'product',
      header: 'Product / Variant',
      render: (item) => (
        <div>
          <Link
            to={`/products/${item.product_id}/edit`}
            className="font-semibold text-foreground hover:underline"
          >
            {item.product_name}
          </Link>
          {item.variant_label ? (
            <p className="text-xs text-muted-foreground">{item.variant_label}</p>
          ) : null}
        </div>
      ),
    },
    { key: 'category', header: 'Category', render: (item) => item.category },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      render: (item) => (
        <span className="font-data font-semibold text-amber-700">{item.quantity_in_stock}</span>
      ),
    },
    {
      key: 'threshold',
      header: 'Threshold',
      align: 'right',
      render: (item) => <span className="font-data text-muted-foreground">{item.low_stock_threshold}</span>,
    },
  ];

  if (isLoading) {
    return <LoadingState rows={5} label="Loading reports dashboard…" />;
  }

  if (loadError || !overall) {
    return (
      <Card className="p-6">
        <p role="alert" className="text-sm font-medium text-destructive">
          {loadError || 'Unable to load reports.'}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={retryLoad}>
          Retry
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Reports &amp; Exports</h2>
        <p className="text-sm text-muted-foreground">
          Overall performance, date-range filtering, low-stock alerts, and PDF/Excel export
          interfaces.
        </p>
      </div>

      {/* Overall Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total Revenue"
          value={formatCurrency(overall.summary.total_revenue)}
          icon={<CurrencyCircleDollar size={20} aria-hidden="true" />}
        />
        <KpiCard
          label="Total Profit"
          value={formatCurrency(overall.summary.total_profit)}
          tone="accent"
          icon={<TrendUp size={20} aria-hidden="true" />}
        />
        <KpiCard
          label="Items Sold"
          value={overall.summary.total_items_sold}
          icon={<ShoppingBag size={20} aria-hidden="true" />}
        />
      </div>

      {exportNotice ? (
        <div
          role="status"
          className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-foreground"
        >
          <p className="font-semibold">
            Export Interface Preview ({exportNotice.format.toUpperCase()})
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{exportNotice.message}</p>
        </div>
      ) : null}

      {/* Date Range Filter */}
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <Funnel size={18} aria-hidden="true" className="text-primary" />
          <h3 className="text-base font-semibold text-foreground">Filter by Date Range</h3>
        </div>
        <form onSubmit={handleApplyRange} className="space-y-4" noValidate>
          <ErrorSummary issues={rangeIssues} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
            <FormField
              id="report-start-date"
              label="From"
              required
              error={rangeIssues.find((i) => i.fieldId === 'report-start-date')?.message}
            >
              <input
                id="report-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={INPUT_BASE_CLASS}
              />
            </FormField>
            <FormField
              id="report-end-date"
              label="To"
              required
              error={rangeIssues.find((i) => i.fieldId === 'report-end-date')?.message}
            >
              <input
                id="report-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={INPUT_BASE_CLASS}
              />
            </FormField>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="accent" isLoading={isLoadingRange}>
                {isLoadingRange ? 'Filtering…' : 'Apply Filter'}
              </Button>
              <Button variant="secondary" onClick={handleClearRange}>
                Clear
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {/* Filtered Range Results */}
      {rangeResult ? (
        <Card className="space-y-5 border-primary/30 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Range Results:{' '}
                <span className="font-data">
                  {rangeResult.start_date} → {rangeResult.end_date}
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">
                {rangeResult.summary.total_items_sold} units sold across{' '}
                {rangeResult.summary.total_transactions ?? 0} transactions
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                disabled={isExporting}
                onClick={() => handleExport('pdf', true)}
              >
                <FilePdf size={16} aria-hidden="true" />
                <span>Download PDF</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isExporting}
                onClick={() => handleExport('excel', true)}
              >
                <FileXls size={16} aria-hidden="true" />
                <span>Download Excel</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard label="Range Revenue" value={formatCurrency(rangeResult.summary.total_revenue)} />
            <KpiCard
              label="Range Profit"
              value={formatCurrency(rangeResult.summary.total_profit)}
              tone="accent"
            />
            <KpiCard
              label="Transactions"
              value={rangeResult.summary.total_transactions ?? 0}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-foreground">By Category</h4>
              <DataTable
                columns={rangeCategoryColumns}
                rows={rangeResult.category_breakdown}
                getRowKey={(c) => c.category}
                emptyTitle="No sales in this date range"
              />
            </div>
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-foreground">By Payment Method</h4>
              <DataTable
                columns={paymentColumns}
                rows={rangeResult.payment_breakdown}
                getRowKey={(p) => p.method}
                emptyTitle="No payment activity in this date range"
              />
            </div>
          </div>
        </Card>
      ) : null}

      {/* Export Full Records */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h3 className="text-base font-semibold text-foreground">Export Full Records</h3>
          <p className="text-sm text-muted-foreground">
            Export every recorded sale via the future Flask ReportLab (PDF) / OpenPyXL (Excel)
            endpoints.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="primary"
            disabled={isExporting}
            onClick={() => handleExport('pdf', false)}
          >
            <FilePdf size={17} aria-hidden="true" />
            <span>Download All as PDF</span>
          </Button>
          <Button
            variant="secondary"
            disabled={isExporting}
            onClick={() => handleExport('excel', false)}
          >
            <FileXls size={17} aria-hidden="true" />
            <span>Download All as Excel</span>
          </Button>
        </div>
      </Card>

      {/* Low Stock Alerts + Overall Sales by Category */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          <h3 className="text-base font-semibold text-foreground">Low Stock Alerts</h3>
          <DataTable
            columns={lowStockColumns}
            rows={overall.low_stock_items}
            getRowKey={(item) => item.key}
            emptyTitle="No low-stock items"
            emptyDescription="All active products and variants are above their low-stock thresholds."
          />
        </div>

        <div className="space-y-3 lg:col-span-6">
          <h3 className="text-base font-semibold text-foreground">Sales by Category</h3>
          <Card className="p-5">
            <CategoryBreakdownChart items={overall.sales_by_category} />
          </Card>
          <DataTable
            columns={categoryColumns}
            rows={overall.sales_by_category}
            getRowKey={(c) => c.category}
            emptyTitle="No category sales"
          />
        </div>
      </div>
    </div>
  );
}
