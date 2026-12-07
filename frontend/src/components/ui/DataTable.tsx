import { Fragment } from 'react';
import type { ReactNode } from 'react';
import { EmptyState } from './EmptyState';
import { LoadingState } from './LoadingState';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  widthClass?: string;
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string | number;
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  isRowExpanded?: (row: T) => boolean;
  renderExpandedRow?: (row: T) => ReactNode;
  rowClassName?: (row: T) => string;
}

const ALIGN_CLASSES: Record<'left' | 'right' | 'center', string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  isLoading = false,
  emptyTitle = 'No records found',
  emptyDescription,
  isRowExpanded,
  renderExpandedRow,
  rowClassName,
}: DataTableProps<T>) {
  if (isLoading) {
    return <LoadingState rows={5} />;
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-slate-50 text-xs font-semibold tracking-wide text-secondary uppercase">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-3.5 py-2.5 whitespace-nowrap ${ALIGN_CLASSES[col.align ?? 'left']} ${col.widthClass ?? ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const key = getRowKey(row);
              const expanded = isRowExpanded ? isRowExpanded(row) : false;
              const extraRowClass = rowClassName ? rowClassName(row) : '';
              return (
                <Fragment key={key}>
                  <tr className={`transition-colors duration-100 hover:bg-slate-50/80 ${extraRowClass}`}>
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-3.5 py-2.5 align-middle ${ALIGN_CLASSES[col.align ?? 'left']}`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                  {expanded && renderExpandedRow ? (
                    <tr className="bg-slate-50/70">
                      <td colSpan={columns.length} className="px-4 py-3">
                        {renderExpandedRow(row)}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
