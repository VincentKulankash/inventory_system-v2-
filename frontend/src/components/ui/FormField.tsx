import type { ReactNode } from 'react';

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export const INPUT_BASE_CLASS =
  'w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-foreground placeholder:text-slate-400 transition-colors duration-150 focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground';

export function FormField({
  id,
  label,
  required = false,
  hint,
  error,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
        {required ? (
          <span className="ml-0.5 text-destructive" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface ValidationIssue {
  fieldId: string;
  message: string;
}

export function ErrorSummary({
  title = 'Please check the following fields:',
  issues,
}: {
  title?: string;
  issues: ValidationIssue[];
}) {
  if (issues.length === 0) return null;
  return (
    <div
      role="alert"
      tabIndex={-1}
      className="rounded-md border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
    >
      <p className="font-semibold">{title}</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5">
        {issues.map((issue) => (
          <li key={`${issue.fieldId}-${issue.message}`}>
            <a href={`#${issue.fieldId}`} className="underline hover:text-red-700">
              {issue.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
