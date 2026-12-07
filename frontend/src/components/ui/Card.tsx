import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <section
      className={`rounded-lg border border-border bg-card text-card-foreground ${className}`}
    >
      {children}
    </section>
  );
}

interface KpiCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  tone?: 'default' | 'accent' | 'warning' | 'danger';
}

const VALUE_TONE_CLASSES: Record<NonNullable<KpiCardProps['tone']>, string> = {
  default: 'text-foreground',
  accent: 'text-emerald-700',
  warning: 'text-amber-700',
  danger: 'text-red-700',
};

export function KpiCard({ label, value, hint, icon, tone = 'default' }: KpiCardProps) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {label}
          </p>
          <p
            className={`mt-1.5 text-2xl font-bold tracking-tight tabular-nums ${VALUE_TONE_CLASSES[tone]}`}
          >
            {value}
          </p>
          {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        {icon ? (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted/60 text-primary">
            {icon}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
