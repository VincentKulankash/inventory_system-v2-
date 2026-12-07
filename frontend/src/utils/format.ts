import type { Product, ProductVariant } from '../types/product';

const kshFormatter = new Intl.NumberFormat('en-KE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(amount: number): string {
  return `KSh ${kshFormatter.format(amount)}`;
}

export function formatPriceRange(prices: number[]): string {
  if (prices.length === 0) return formatCurrency(0);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return formatCurrency(min);
  return `${formatCurrency(min)} – ${formatCurrency(max)}`;
}

export function buildVariantLabel(
  size: string | null | undefined,
  color: string | null | undefined,
  material: string | null | undefined,
): string {
  const parts = [size, color, material].filter((p): p is string => Boolean(p && p.trim()));
  return parts.length > 0 ? parts.join(' — ') : 'Default';
}

export function formatLocalTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatLocalDateTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getLocalIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export type StockHealth = 'in-stock' | 'low-stock' | 'out-of-stock' | 'discontinued';

export function getVariantStockHealth(variant: ProductVariant): StockHealth {
  if (!variant.is_active) return 'discontinued';
  if (variant.quantity_in_stock <= 0) return 'out-of-stock';
  if (variant.quantity_in_stock <= variant.low_stock_threshold) return 'low-stock';
  return 'in-stock';
}

export function getProductStockSummary(product: Product): {
  totalStock: number;
  hasVariants: boolean;
  activeVariants: ProductVariant[];
  health: StockHealth;
} {
  const activeVariants = product.variants.filter((v) => v.is_active);
  const hasVariants = activeVariants.length > 0;

  if (!product.is_active) {
    return {
      totalStock: hasVariants
        ? activeVariants.reduce((sum, v) => sum + v.quantity_in_stock, 0)
        : product.quantity_in_stock,
      hasVariants,
      activeVariants,
      health: 'discontinued',
    };
  }

  if (hasVariants) {
    const totalStock = activeVariants.reduce((sum, v) => sum + v.quantity_in_stock, 0);
    const anyOut = activeVariants.some((v) => v.quantity_in_stock <= 0);
    const anyLow = activeVariants.some((v) => v.quantity_in_stock <= v.low_stock_threshold);
    return {
      totalStock,
      hasVariants: true,
      activeVariants,
      health: anyOut && totalStock === 0 ? 'out-of-stock' : anyLow ? 'low-stock' : 'in-stock',
    };
  }

  const health: StockHealth =
    product.quantity_in_stock <= 0
      ? 'out-of-stock'
      : product.quantity_in_stock <= product.low_stock_threshold
        ? 'low-stock'
        : 'in-stock';

  return {
    totalStock: product.quantity_in_stock,
    hasVariants: false,
    activeVariants: [],
    health,
  };
}
