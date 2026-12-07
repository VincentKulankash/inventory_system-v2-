import {
  CalendarCheck,
  CaretDown,
  CaretRight,
  CurrencyCircleDollar,
  Receipt,
  TrendUp,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, KpiCard } from '../components/ui/Card';
import { DataTable } from '../components/ui/DataTable';
import type { DataTableColumn } from '../components/ui/DataTable';
import { LoadingState } from '../components/ui/LoadingState';
import { reportsService } from '../services/reportsService';
import type { DailyReportResponse, PaymentBreakdownItem } from '../types/report';
import type { SaleRecord } from '../types/sale';
import { formatCurrency, formatLocalTime } from '../utils/format';

export function DailyReportPage() {
  const [report, setReport] = useState<DailyReportResponse | null>(null);
  const [expandedMethods, setExpandedMethods] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const retryLoad = useCallback(() => {
    setIsLoading(true);
    setError('');
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    reportsService
      .getDailyReport()
      .then((data) => {
        if (!active) return;
        setReport(data);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load daily report.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const salesByMethod = useMemo(() => {
    const map = new Map<string, SaleRecord[]>();
    if (!report) return map;
    for (const sale of report.sales) {
      const key = sale.payment_method ?? 'Unknown';
      const list = map.get(key) ?? [];
      list.push(sale);
      map.set(key, list);
    }
    return map;
  }, [report]);

  const toggleMethod = (method: string) => {
    setExpandedMethods((prev) => {
      const next = new Set(prev);
      if (next.has(method)) next.delete(method);
      else next.add(method);
      return next;
    });
  };

  const paymentColumns: DataTableColumn<PaymentBreakdownItem>[] = [
    {
      key: 'expand',
      header: '',
      widthClass: 'w-10',
      render: (p) => {
        const isOpen = expandedMethods.has(p.method);
        return (
          <button
            type="button"
            onClick={() => toggleMethod(p.method)}
            aria-expanded={isOpen}
            aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${p.method} transactions`}
            className="rounded p-1 text-secondary hover:bg-muted hover:text-foreground"
          >
            {isOpen ? (
              <CaretDown size={15} weight="bold" aria-hidden="true" />
            ) : (
              <CaretRight size={15} weight="bold" aria-hidden="true" />
            )}
          </button>
        );
      },
    },
    {
      key: 'method',
      header: 'Payment Method',
      render: (p) => <span className="font-semibold text-foreground">{p.method}</span>,
    },
    {
      key: 'revenue',
      header: 'Revenue',
      align: 'right',
      render: (p) => <span className="font-data font-medium">{formatCurrency(p.revenue)}</span>,
    },
    {
      key: 'profit',
      header: 'Profit',
      align: 'right',
      render: (p) => (
        <span className="font-data font-semibold text-emerald-700">
          {formatCurrency(p.profit ?? 0)}
        </span>
      ),
    },
    {
      key: 'transactions',
      header: 'Transactions',
      align: 'right',
      render: (p) => <span className="font-data">{p.transactions}</span>,
    },
  ];

  const saleColumns: DataTableColumn<SaleRecord>[] = [
    {
      key: 'sale_id',
      header: 'Sale ID',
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
      key: 'time',
      header: 'Time',
      render: (s) => (
        <span className="font-data text-xs text-muted-foreground">
          {formatLocalTime(s.sale_date)}
        </span>
      ),
    },
  ];

  if (isLoading) {
    return <LoadingState rows={5} label="Loading daily report…" />;
  }

  if (error || !report) {
    return (
      <Card className="p-6">
        <p role="alert" className="text-sm font-medium text-destructive">
          {error || 'Unable to load daily report.'}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={retryLoad}>
          Retry
        </Button>
      </Card>
    );
  }

  const totalTx = report.payment_breakdown.reduce((sum, item) => sum + item.transactions, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CalendarCheck size={22} aria-hidden="true" className="text-primary" />
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Daily Report — <span className="font-data">{report.date}</span>
            </h2>
            <p className="text-sm text-muted-foreground">
              Today&apos;s revenue, profit, payment method totals, and individual sales.
            </p>
          </div>
        </div>
        <Link to="/sales/new">
          <Button variant="accent">Record Sale</Button>
        </Link>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Today's Revenue"
          value={formatCurrency(report.summary.total_revenue)}
          icon={<CurrencyCircleDollar size={20} aria-hidden="true" />}
        />
        <KpiCard
          label="Today's Profit"
          value={formatCurrency(report.summary.total_profit)}
          tone="accent"
          icon={<TrendUp size={20} aria-hidden="true" />}
        />
        <KpiCard
          label="Transactions"
          value={totalTx}
          hint={`${report.summary.total_items_sold} items sold today`}
          icon={<Receipt size={20} aria-hidden="true" />}
        />
      </div>

      {/* Expandable Payment Breakdown */}
      <div className="space-y-2.5">
        <div>
          <h3 className="text-base font-semibold text-foreground">Payment Breakdown</h3>
          <p className="text-xs text-muted-foreground">
            Expand a payment method to inspect every transaction made through it today.
          </p>
        </div>

        <DataTable
          columns={paymentColumns}
          rows={report.payment_breakdown}
          getRowKey={(p) => p.method}
          emptyTitle="No payments recorded today"
          emptyDescription="Completed sales today will appear grouped by payment method."
          isRowExpanded={(p) => expandedMethods.has(p.method)}
          renderExpandedRow={(p) => {
            const methodSales = salesByMethod.get(p.method) ?? [];
            return (
              <div className="overflow-hidden rounded-md border border-border bg-white">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-slate-100 text-secondary">
                      <th className="px-3 py-2 text-left font-semibold">Sale ID</th>
                      <th className="px-3 py-2 text-left font-semibold">Product</th>
                      <th className="px-3 py-2 text-right font-semibold">Qty</th>
                      <th className="px-3 py-2 text-right font-semibold">Revenue</th>
                      <th className="px-3 py-2 text-right font-semibold">Profit</th>
                      <th className="px-3 py-2 text-left font-semibold">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {methodSales.map((s) => (
                      <tr key={s.sale_id}>
                        <td className="px-3 py-2 font-data text-muted-foreground">#{s.sale_id}</td>
                        <td className="px-3 py-2 font-medium text-foreground">
                          {s.product_name}
                          {s.variant ? ` (${s.variant})` : ''}
                        </td>
                        <td className="px-3 py-2 text-right font-data">{s.quantity_sold}</td>
                        <td className="px-3 py-2 text-right font-data">
                          {formatCurrency(s.total_revenue)}
                        </td>
                        <td className="px-3 py-2 text-right font-data font-medium text-emerald-700">
                          {formatCurrency(s.profit)}
                        </td>
                        <td className="px-3 py-2 font-data text-muted-foreground">
                          {formatLocalTime(s.sale_date)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }}
        />
      </div>

      {/* Today's Sales */}
      <div className="space-y-2.5">
        <h3 className="text-base font-semibold text-foreground">Today&apos;s Sales</h3>
        <DataTable
          columns={saleColumns}
          rows={report.sales}
          getRowKey={(s) => s.sale_id}
          emptyTitle="No sales recorded today"
          emptyDescription="Use Record Sale to ring up today's first transaction."
        />
      </div>
    </div>
  );
}
