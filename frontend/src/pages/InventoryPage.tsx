import {
  Archive,
  ArrowCounterClockwise,
  CaretDown,
  CaretRight,
  Eye,
  EyeSlash,
  MagnifyingGlass,
  PencilSimple,
  PlusCircle,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { StockStatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DataTable } from '../components/ui/DataTable';
import type { DataTableColumn } from '../components/ui/DataTable';
import { INPUT_BASE_CLASS } from '../components/ui/FormField';
import { useToast } from '../hooks/useToast';
import { productService } from '../services/productService';
import type { Product } from '../types/product';
import {
  formatCurrency,
  formatPriceRange,
  getProductStockSummary,
  getVariantStockHealth,
} from '../utils/format';

export function InventoryPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [showDiscontinued, setShowDiscontinued] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [pendingDiscontinue, setPendingDiscontinue] = useState<Product | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  const refreshInventory = useCallback(() => {
    setIsLoading(true);
    setError('');
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      productService.listProducts({ show_discontinued: showDiscontinued }),
      productService.listCategories(),
    ])
      .then(([fetchedProducts, fetchedCategories]) => {
        if (!active) return;
        setProducts(fetchedProducts);
        setCategories(fetchedCategories);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load inventory.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showDiscontinued, reloadTick]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cat = categoryFilter.trim().toLowerCase();
    return products.filter((p) => {
      const matchesName = q ? p.product_name.toLowerCase().includes(q) : true;
      const matchesCategory = cat ? p.category.toLowerCase().includes(cat) : true;
      return matchesName && matchesCategory;
    });
  }, [products, search, categoryFilter]);

  const toggleExpand = (productId: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const handleToggleDiscontinued = () => {
    setIsLoading(true);
    setShowDiscontinued((prev) => !prev);
    setSearch('');
    setCategoryFilter('');
  };

  const handleConfirmDiscontinue = async () => {
    if (!pendingDiscontinue) return;
    setIsUpdatingStatus(true);
    try {
      await productService.discontinueProduct(pendingDiscontinue.product_id);
      showToast(`"${pendingDiscontinue.product_name}" has been discontinued.`, 'warning');
      setPendingDiscontinue(null);
      refreshInventory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to discontinue product.', 'error');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleRestore = async (product: Product) => {
    setIsUpdatingStatus(true);
    try {
      await productService.restoreProduct(product.product_id);
      showToast(`"${product.product_name}" has been restored.`, 'success');
      refreshInventory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to restore product.', 'error');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const columns: DataTableColumn<Product>[] = [
    {
      key: 'expand',
      header: '',
      widthClass: 'w-10',
      render: (product) => {
        const hasVariants = product.variants.some((v) => v.is_active);
        if (!hasVariants) return null;
        const isOpen = expandedIds.has(product.product_id);
        return (
          <button
            type="button"
            onClick={() => toggleExpand(product.product_id)}
            aria-expanded={isOpen}
            aria-label={`${isOpen ? 'Collapse' : 'Expand'} variants for ${product.product_name}`}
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
      key: 'id',
      header: 'ID',
      render: (p) => <span className="font-data text-xs text-muted-foreground">#{p.product_id}</span>,
    },
    {
      key: 'name',
      header: 'Product',
      render: (p) => (
        <div className="min-w-0">
          <p className="font-semibold text-foreground">{p.product_name}</p>
          {p.description ? (
            <p className="max-w-xs truncate text-xs text-muted-foreground">{p.description}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (p) => <span className="text-secondary">{p.category}</span>,
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      render: (p) => {
        const summary = getProductStockSummary(p);
        const lowOrOut =
          p.is_active && (summary.health === 'low-stock' || summary.health === 'out-of-stock');
        return (
          <div className="font-data">
            <span className={lowOrOut ? 'font-bold text-amber-700' : 'font-medium text-foreground'}>
              {summary.totalStock}
            </span>
            {summary.hasVariants ? (
              <span className="ml-1.5 font-sans text-xs text-muted-foreground">
                ({summary.activeVariants.length} variant
                {summary.activeVariants.length > 1 ? 's' : ''})
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'buying_price',
      header: 'Buying Price',
      align: 'right',
      render: (p) => {
        const summary = getProductStockSummary(p);
        return (
          <span className="font-data text-secondary">
            {summary.hasVariants
              ? formatPriceRange(summary.activeVariants.map((v) => v.buying_price))
              : formatCurrency(p.buying_price)}
          </span>
        );
      },
    },
    {
      key: 'selling_price',
      header: 'Selling Price',
      align: 'right',
      render: (p) => {
        const summary = getProductStockSummary(p);
        return (
          <span className="font-data font-semibold text-foreground">
            {summary.hasVariants
              ? formatPriceRange(summary.activeVariants.map((v) => v.selling_price))
              : formatCurrency(p.selling_price)}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => {
        const summary = getProductStockSummary(p);
        return <StockStatusBadge health={summary.health} />;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/products/${p.product_id}/edit`)}
          >
            <PencilSimple size={14} aria-hidden="true" />
            <span>Edit</span>
          </Button>
          {p.is_active ? (
            <Button
              variant="warning"
              size="sm"
              disabled={isUpdatingStatus}
              onClick={() => setPendingDiscontinue(p)}
            >
              <Archive size={14} aria-hidden="true" />
              <span>Discontinue</span>
            </Button>
          ) : (
            <Button
              variant="accent"
              size="sm"
              disabled={isUpdatingStatus}
              onClick={() => handleRestore(p)}
            >
              <ArrowCounterClockwise size={14} aria-hidden="true" />
              <span>Restore</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header & primary action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Product Inventory</h2>
          <p className="text-sm text-muted-foreground">
            Search, filter, inspect variants, edit pricing, or discontinue products.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/products/new?mode=restock">
            <Button variant="secondary">Restock Existing</Button>
          </Link>
          <Link to="/products/new">
            <Button variant="accent">
              <PlusCircle size={17} weight="bold" aria-hidden="true" />
              <span>Add Product</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Filters bar (preserving V1 search + category filter + show discontinued) */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-center">
          <div className="relative md:col-span-5">
            <MagnifyingGlass
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              aria-label="Search by product name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name…"
              className={`${INPUT_BASE_CLASS} pl-9`}
            />
          </div>

          <div className="md:col-span-4">
            <input
              type="text"
              list="inventory-category-options"
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              placeholder="Filter by category…"
              className={INPUT_BASE_CLASS}
            />
            <datalist id="inventory-category-options">
              {categories.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 md:col-span-3">
            <Button
              variant={showDiscontinued ? 'primary' : 'secondary'}
              onClick={handleToggleDiscontinued}
              aria-pressed={showDiscontinued}
            >
              {showDiscontinued ? (
                <EyeSlash size={16} aria-hidden="true" />
              ) : (
                <Eye size={16} aria-hidden="true" />
              )}
              <span>{showDiscontinued ? 'Hide Discontinued' : 'Show Discontinued'}</span>
            </Button>
          </div>
        </div>
      </Card>

      {error ? (
        <Card className="p-5">
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={refreshInventory}>
            Retry
          </Button>
        </Card>
      ) : (
        <DataTable
          columns={columns}
          rows={filteredProducts}
          getRowKey={(p) => p.product_id}
          isLoading={isLoading}
          emptyTitle="No matching products"
          emptyDescription="Adjust your search or category filter, or add a new product."
          rowClassName={(p) => (!p.is_active ? 'opacity-65 bg-slate-50/70' : '')}
          isRowExpanded={(p) => expandedIds.has(p.product_id)}
          renderExpandedRow={(p) => {
            const activeVariants = p.variants.filter((v) => v.is_active);
            return (
              <div className="overflow-hidden rounded-md border border-border bg-white">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-slate-100 text-secondary">
                      <th className="px-3 py-2 text-left font-semibold">Variant</th>
                      <th className="px-3 py-2 text-right font-semibold">Stock</th>
                      <th className="px-3 py-2 text-right font-semibold">Threshold</th>
                      <th className="px-3 py-2 text-right font-semibold">Buying Price</th>
                      <th className="px-3 py-2 text-right font-semibold">Selling Price</th>
                      <th className="px-3 py-2 text-left font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {activeVariants.map((variant) => {
                      const health = getVariantStockHealth(variant);
                      return (
                        <tr key={variant.variant_id}>
                          <td className="px-3 py-2 font-medium text-foreground">{variant.label}</td>
                          <td className="px-3 py-2 text-right font-data font-medium">
                            {variant.quantity_in_stock}
                          </td>
                          <td className="px-3 py-2 text-right font-data text-muted-foreground">
                            {variant.low_stock_threshold}
                          </td>
                          <td className="px-3 py-2 text-right font-data text-secondary">
                            {formatCurrency(variant.buying_price)}
                          </td>
                          <td className="px-3 py-2 text-right font-data font-semibold text-foreground">
                            {formatCurrency(variant.selling_price)}
                          </td>
                          <td className="px-3 py-2">
                            <StockStatusBadge health={health} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(pendingDiscontinue)}
        title="Discontinue Product"
        description={
          pendingDiscontinue
            ? `Discontinue "${pendingDiscontinue.product_name}"? It will be hidden from active inventory and Record Sale until restored.`
            : ''
        }
        confirmLabel="Discontinue"
        tone="warning"
        isConfirming={isUpdatingStatus}
        onConfirm={handleConfirmDiscontinue}
        onCancel={() => setPendingDiscontinue(null)}
      />
    </div>
  );
}
