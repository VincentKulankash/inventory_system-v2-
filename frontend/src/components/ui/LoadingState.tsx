export function LoadingState({ rows = 4, label = 'Loading data…' }: { rows?: number; label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="space-y-2.5 rounded-lg border border-border bg-card p-4"
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-9 w-full animate-pulse rounded bg-muted"
        />
      ))}
    </div>
  );
}
