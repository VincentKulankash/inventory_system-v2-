import {
  ArrowRight,
  CalendarCheck,
  CurrencyCircleDollar,
  Package,
  PlusCircle,
  ShoppingBag,
  ShoppingCartSimple,
  TrendUp,
  Warning,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CategoryBreakdownChart } from '../components/domain/CategoryBreakdownChart';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, KpiCard } from '../components/ui/Card';
import { DataTable } from '../components/ui/DataTable';
import type { DataTableColumn } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { productService } from '../services/productService';
import { reportsService } from '../services/reportsService';
import { salesService } from '../services/salesService';
import type { LowStockAlertItem } from '../types/inventory';
import type { OverallReportResponse } from '../types/report';
import type { SaleRecord } from '../types/sale';
import { formatCurrency, formatLocalDateTime } from '../utils/format';

export function DashboardPage() {
  const [report, setReport] = useState<OverallReportResponse | null>(null);
  const [recentSales, setRecentSales] = useState<SaleRecord[]>([]);
  const [activeProductCount, setActiveProductCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [reloadTick, setReloadTick] = useState(0);

  const fetchDashboard = useCallback(async () => {
    const [overall, sales, products] = await Promise.all([
      reportsService.getOverallReport(),
      salesService.listSales(),
      productService.listProducts(),
    ]);
    return { overall, sales: sales.slice(0, 6), count: products.length };
  }, []);

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then((res) => {
        if (!active) return;
        setReport(res.overall);
        setRecentSales(res.sales);
        setActiveProductCount(res.count);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load dashboard overview.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchDashboard, reloadTick]);

  const handleRetry = () => {
    setIsLoading(true);
    setError('');
    setReloadTick((n) => n + 1);
  };

  const saleColumns: DataTableColumn<SaleRecord>[] = [
    {
      key: 'sale_id',
      header: 'ID',
      render: (s) => <span className="font-data text-xs text-muted-foreground">#{s.sale_id}</span>,
    },
    {
      key: 'product',
      header: 'Product',
      render: (s) => (
        <div>
          <p className="font-medium text-foreground">{s.product_name ?? 'Unknown'}</p>
          {s.variant ? <p className="text-xs text-muted-foreground">{s.variant}</p> : null}
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Qty',
      align: 'right',
      render: (s) => <span className="font-data">{s.quantity_sold}</span>,
    },
    {
      key: 'payment',
      header: 'Payment',
      render: (s) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="neutral">{s.payment_method ?? '—'}</Badge>
          {s.paybill ? <span className="text-xs text-muted-foreground">{s.paybill}</span> : null}
        </div>
      ),
    },
    {
      key: 'revenue',
      header: 'Revenue',
      align: 'right',
      render: (s) => <span className="font-data font-medium">{formatCurrency(s.total_revenue)}</span>,
    },
    {
      key: 'profit',
      header: 'Profit',
      align: 'right',
      render: (s) => (
        <span className="font-data font-semibold text-emerald-700">{formatCurrency(s.profit)}</span>
      ),
    },
    {
      key: 'date',
      header: 'Date & Time',
      render: (s) => (
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {formatLocalDateTime(s.sale_date)}
        </span>
      ),
    },
  ];

  const lowStockColumns: DataTableColumn<LowStockAlertItem>[] = [
    {
      key: 'item',
      header: 'Product / Variant',
      render: (item) => (
        <div>
          <Link
            to={`/products/${item.product_id}/edit`}
            className="font-medium text-foreground hover:underline"
          >
            {item.product_name}
          </Link>
          {item.variant_label ? (
            <p className="text-xs text-muted-foreground">{item.variant_label}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (item) => <span className="text-xs text-secondary">{item.category}</span>,
    },
    {
      key: 'stock',
      header: 'Stock / Threshold',
      align: 'right',
      render: (item) => (
        <span className="font-data text-xs font-semibold text-amber-800">
          {item.quantity_in_stock} / {item.low_stock_threshold}
        </span>
      ),
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <LoadingState rows={4} label="Loading dashboard metrics…" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <Card className="p-6">
        <p role="alert" className="text-sm font-medium text-destructive">
          {error || 'Unable to load dashboard.'}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={handleRetry}>
          Retry
        </Button>
      </Card>
    );
  }

  const lowStockCount = report.low_stock_items.length;

  return (
    <div className="space-y-6">
      {/* Quick operational shortcuts matching V1's core workflows */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Store Overview</h2>
          <p className="text-sm text-muted-foreground">
            {activeProductCount} active products tracked across inventory and sales.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/sales/new">
            <Button variant="accent" size="md">
              <ShoppingCartSimple size={17} weight="bold" aria-hidden="true" />
              <span>Record Sale</span>
            </Button>
          </Link>
          <Link to="/products/new">
            <Button variant="secondary" size="md">
              <PlusCircle size={17} aria-hidden="true" />
              <span>Add / Restock</span>
            </Button>
          </Link>
          <Link to="/reports/daily">
            <Button variant="secondary" size="md">
              <CalendarCheck size={17} aria-hidden="true" />
              <span>Daily Report</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Revenue"
          value={formatCurrency(report.summary.total_revenue)}
          hint="All recorded sales"
          icon={<CurrencyCircleDollar size={20} aria-hidden="true" />}
        />
        <KpiCard
          label="Total Profit"
          value={formatCurrency(report.summary.total_profit)}
          hint={`Cost: ${formatCurrency(report.summary.total_cost)}`}
          tone="accent"
          icon={<TrendUp size={20} aria-hidden="true" />}
        />
        <KpiCard
          label="Items Sold"
          value={report.summary.total_items_sold}
          hint="Units checked out"
          icon={<ShoppingBag size={20} aria-hidden="true" />}
        />
        <KpiCard
          label="Low Stock Alerts"
          value={lowStockCount}
          hint={lowStockCount > 0 ? 'Items at or below threshold' : 'All stock levels healthy'}
          tone={lowStockCount > 0 ? 'warning' : 'default'}
          icon={<Warning size={20} aria-hidden="true" />}
        />
      </div>

      {/* Middle grid: Sales by Category + Low Stock Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-foreground">Sales by Category</h3>
              <p className="text-xs text-muted-foreground">Revenue and profit contribution</p>
            </div>
            <Link
              to="/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>Full reports</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
          <CategoryBreakdownChart items={report.sales_by_category} />
        </Card>

        <div className="space-y-3 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-foreground">Low Stock Alerts</h3>
              <p className="text-xs text-muted-foreground">
                Active products and variants needing restock
              </p>
            </div>
            <Link
              to="/products/new?mode=restock"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>Restock now</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {report.low_stock_items.length === 0 ? (
            <EmptyState
              icon={<Package size={20} aria-hidden="true" />}
              title="No low-stock items"
              description="Every active product and variant is above its reorder threshold."
            />
          ) : (
            <DataTable
              columns={lowStockColumns}
              rows={report.low_stock_items}
              getRowKey={(item) => item.key}
            />
          )}
        </div>
      </div>

      {/* Recent Sales */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-foreground">Recent Sales</h3>
            <p className="text-xs text-muted-foreground">Latest completed line items</p>
          </div>
          <Link
            to="/reports/daily"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <span>Today&apos;s breakdown</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>

        <DataTable
          columns={saleColumns}
          rows={recentSales}
          getRowKey={(s) => s.sale_id}
          emptyTitle="No sales recorded yet"
          emptyDescription="Use Record Sale to ring up your first transaction."
        />
      </div>
    </div>
  );
}
