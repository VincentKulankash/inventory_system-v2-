import { Archive, CheckCircle, Warning, XCircle } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { StockHealth } from '../../utils/format';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'slate';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-slate-200 bg-slate-100 text-slate-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  danger: 'border-red-200 bg-red-50 text-red-800',
  slate: 'border-slate-300 bg-slate-200/70 text-slate-700',
};

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

const STOCK_HEALTH_META: Record<
  StockHealth,
  { tone: BadgeTone; label: string; icon: typeof CheckCircle }
> = {
  'in-stock': { tone: 'success', label: 'In Stock', icon: CheckCircle },
  'low-stock': { tone: 'warning', label: 'Low Stock', icon: Warning },
  'out-of-stock': { tone: 'danger', label: 'Out of Stock', icon: XCircle },
  discontinued: { tone: 'slate', label: 'Discontinued', icon: Archive },
};

export function StockStatusBadge({ health }: { health: StockHealth }) {
  const meta = STOCK_HEALTH_META[health];
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone}>
      <Icon size={13} weight="bold" aria-hidden="true" className="shrink-0" />
      <span>{meta.label}</span>
    </Badge>
  );
}
