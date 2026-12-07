import type { CategoryBreakdownItem } from '../../types/report';
import { formatCurrency } from '../../utils/format';
import { EmptyState } from '../ui/EmptyState';

interface CategoryBreakdownChartProps {
  items: CategoryBreakdownItem[];
}

const BAR_COLORS = [
  '#334155',
  '#047857',
  '#475569',
  '#0369A1',
  '#D97706',
  '#64748B',
];

export function CategoryBreakdownChart({ items }: CategoryBreakdownChartProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="No category sales yet"
        description="Completed sales will appear here grouped by product category."
      />
    );
  }

  const sorted = [...items].sort((a, b) => b.revenue - a.revenue);
  const maxRevenue = Math.max(...sorted.map((item) => item.revenue), 1);

  return (
    <div className="space-y-3" role="region" aria-label="Sales by category comparison">
      {sorted.map((item, idx) => {
        const widthPct = Math.max(4, Math.round((item.revenue / maxRevenue) * 100));
        const fill = BAR_COLORS[idx % BAR_COLORS.length];
        return (
          <div key={item.category} className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-foreground">{item.category}</span>
              <span className="font-data text-muted-foreground">
                {formatCurrency(item.revenue)} rev ·{' '}
                <span className="font-medium text-emerald-700">
                  {formatCurrency(item.profit)} profit
                </span>
                {typeof item.items_sold === 'number' ? ` · ${item.items_sold} sold` : ''}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{ width: `${widthPct}%`, backgroundColor: fill }}
                aria-hidden="true"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
