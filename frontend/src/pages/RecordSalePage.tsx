import {
  CheckCircle,
  MagnifyingGlass,
  Minus,
  Plus,
  ShoppingCartSimple,
  Trash,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorSummary, FormField, INPUT_BASE_CLASS } from '../components/ui/FormField';
import type { ValidationIssue } from '../components/ui/FormField';
import { LoadingState } from '../components/ui/LoadingState';
import { useToast } from '../hooks/useToast';
import { productService } from '../services/productService';
import { salesService } from '../services/salesService';
import { settingsService } from '../services/settingsService';
import type { Product } from '../types/product';
import type { CartItem } from '../types/sale';
import type { Paybill, PaymentMethod } from '../types/settings';
import { formatCurrency, formatPriceRange } from '../utils/format';

export function RecordSalePage() {
  const { showToast } = useToast();

  // Loaded catalog & payment options
  const [products, setProducts] = useState<Product[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [paybills, setPaybills] = useState<Paybill[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  // Left-panel item selection
  const [categoryFilter, setCategoryFilter] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantityInput, setQuantityInput] = useState('1');
  const [itemError, setItemError] = useState('');

  // Right-panel cart & payment
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState<string>('');
  const [selectedPaybillId, setSelectedPaybillId] = useState<string>('');
  const [checkoutIssues, setCheckoutIssues] = useState<ValidationIssue[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const refreshCatalog = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      productService.listProducts(),
      settingsService.listPaymentMethods(),
      settingsService.listPaybills(),
    ])
      .then(([prods, methods, bills]) => {
        if (!active) return;
        setProducts(prods);
        setPaymentMethods(methods);
        setPaybills(bills);
        setLoadError('');
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load POS data.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const categories = useMemo(() => {
    return Array.from(new Set(products.map((p) => p.category))).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [products]);

  const filteredProducts = useMemo(() => {
    const cat = categoryFilter.trim().toLowerCase();
    const search = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat = cat ? p.category.toLowerCase().includes(cat) : true;
      const matchesSearch = search ? p.product_name.toLowerCase().includes(search) : true;
      return matchesCat && matchesSearch;
    });
  }, [products, categoryFilter, productSearch]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.product_id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const activeVariants = useMemo(
    () => (selectedProduct ? selectedProduct.variants.filter((v) => v.is_active) : []),
    [selectedProduct],
  );

  const selectedVariant = useMemo(
    () => activeVariants.find((v) => v.variant_id === Number(selectedVariantId)) ?? null,
    [activeVariants, selectedVariantId],
  );

  const selectedPaymentMethod = useMemo(
    () => paymentMethods.find((m) => m.payment_method_id === Number(selectedMethodId)) ?? null,
    [paymentMethods, selectedMethodId],
  );

  const isMpesaSelected =
    selectedPaymentMethod?.method_name.trim().toLowerCase() === 'mpesa';

  const mpesaPaybills = useMemo(() => {
    if (!selectedPaymentMethod) return [];
    return paybills.filter(
      (b) => b.payment_method_id === selectedPaymentMethod.payment_method_id,
    );
  }, [paybills, selectedPaymentMethod]);

  const cartTotals = useMemo(() => {
    return cart.reduce(
      (acc, item) => {
        acc.revenue += item.quantity * item.selling_price;
        acc.cost += item.quantity * item.buying_price;
        acc.profit += item.quantity * (item.selling_price - item.buying_price);
        acc.units += item.quantity;
        return acc;
      },
      { revenue: 0, cost: 0, profit: 0, units: 0 },
    );
  }, [cart]);

  const handleSelectProduct = (product: Product) => {
    setSelectedProductId(product.product_id);
    setSelectedVariantId('');
    setQuantityInput('1');
    setItemError('');
  };

  const handleAddToCart = () => {
    setItemError('');

    if (!selectedProduct) {
      setItemError('Select a product from the catalog first.');
      return;
    }

    const qty = Number.parseInt(quantityInput, 10);
    if (Number.isNaN(qty) || qty <= 0) {
      setItemError('Enter a valid quantity of at least 1.');
      return;
    }

    const requiresVariant = activeVariants.length > 0;
    if (requiresVariant && !selectedVariant) {
      setItemError('This product has variants. Select a variant before adding to cart.');
      return;
    }

    const variantId = requiresVariant && selectedVariant ? selectedVariant.variant_id : null;
    const sellingPrice = selectedVariant ? selectedVariant.selling_price : selectedProduct.selling_price;
    const buyingPrice = selectedVariant ? selectedVariant.buying_price : selectedProduct.buying_price;
    const availableStock = selectedVariant
      ? selectedVariant.quantity_in_stock
      : selectedProduct.quantity_in_stock;
    const variantLabel = selectedVariant ? selectedVariant.label : null;
    const cartKey = variantId ? `v_${variantId}` : `p_${selectedProduct.product_id}`;

    const existing = cart.find((item) => item.cartKey === cartKey);
    const alreadyInCart = existing ? existing.quantity : 0;
    const remaining = availableStock - alreadyInCart;

    if (qty > remaining) {
      setItemError(
        remaining <= 0
          ? `No more units available for ${selectedProduct.product_name}${variantLabel ? ` (${variantLabel})` : ''}.`
          : `Only ${remaining} unit(s) remaining for ${selectedProduct.product_name}${variantLabel ? ` (${variantLabel})` : ''}.`,
      );
      return;
    }

    setCart((prev) => {
      if (existing) {
        return prev.map((item) =>
          item.cartKey === cartKey ? { ...item, quantity: item.quantity + qty } : item,
        );
      }
      return [
        ...prev,
        {
          cartKey,
          product_id: selectedProduct.product_id,
          variant_id: variantId,
          product_name: selectedProduct.product_name,
          variant_label: variantLabel,
          selling_price: sellingPrice,
          buying_price: buyingPrice,
          available_stock: availableStock,
          quantity: qty,
        },
      ];
    });

    // Reset item picker (preserving V1's clean post-add reset)
    setSelectedProductId(null);
    setSelectedVariantId('');
    setQuantityInput('1');
    setProductSearch('');
    setCategoryFilter('');
    setCheckoutIssues([]);
  };

  const handleStepCartQuantity = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev.flatMap((item) => {
        if (item.cartKey !== cartKey) return [item];
        const nextQty = item.quantity + delta;
        if (nextQty <= 0) return [];
        if (nextQty > item.available_stock) {
          showToast(`Only ${item.available_stock} unit(s) in stock.`, 'warning');
          return [item];
        }
        return [{ ...item, quantity: nextQty }];
      }),
    );
  };

  const handleRemoveCartItem = (cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  };

  const handleClearCartConfirmed = () => {
    setCart([]);
    setCheckoutIssues([]);
    setConfirmClearOpen(false);
  };

  const handleCompleteSale = async (e: FormEvent) => {
    e.preventDefault();
    const nextIssues: ValidationIssue[] = [];

    if (cart.length === 0) {
      nextIssues.push({
        fieldId: 'pos-product-search',
        message: 'Add at least one item to the sale cart.',
      });
    }

    const methodId = Number(selectedMethodId);
    if (!methodId) {
      nextIssues.push({
        fieldId: 'pos-payment-method',
        message: 'Select a payment method.',
      });
    }

    const paybillId = selectedPaybillId ? Number(selectedPaybillId) : null;
    if (isMpesaSelected && !paybillId) {
      nextIssues.push({
        fieldId: 'pos-paybill',
        message: 'Select an M-Pesa business number.',
      });
    }

    setCheckoutIssues(nextIssues);
    if (nextIssues.length > 0) return;

    setIsSubmitting(true);
    try {
      const result = await salesService.createSaleCheckout({
        items: cart.map((item) => ({
          product_id: item.product_id,
          variant_id: item.variant_id,
          quantity_sold: item.quantity,
        })),
        payment_method_id: methodId,
        paybill_id: isMpesaSelected ? paybillId : null,
      });

      showToast(
        `${result.message} Revenue: ${formatCurrency(result.total_revenue)}`,
        'success',
      );

      setCart([]);
      setSelectedMethodId('');
      setSelectedPaybillId('');
      setSelectedProductId(null);
      setSelectedVariantId('');
      setQuantityInput('1');
      setCategoryFilter('');
      setProductSearch('');
      setCheckoutIssues([]);
      refreshCatalog();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to record sale.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <LoadingState rows={5} label="Loading POS catalog…" />;
  }

  if (loadError) {
    return (
      <Card className="p-6">
        <p role="alert" className="text-sm font-medium text-destructive">
          {loadError}
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-3"
          onClick={() => {
            setIsLoading(true);
            refreshCatalog();
          }}
        >
          Retry
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Record a Sale (POS)</h2>
        <p className="text-sm text-muted-foreground">
          Filter by category, pick products or variants, build the cart, and select Cash or M-Pesa.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT PANEL: Catalog Filter & Item Selection */}
        <div className="space-y-4 lg:col-span-7">
          <Card className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField id="pos-category-filter" label="Filter by Category">
                <select
                  id="pos-category-filter"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setSelectedProductId(null);
                    setSelectedVariantId('');
                  }}
                  className={INPUT_BASE_CLASS}
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField id="pos-product-search" label="Search Product">
                <div className="relative">
                  <MagnifyingGlass
                    size={16}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                  />
                  <input
                    id="pos-product-search"
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Type product name…"
                    className={`${INPUT_BASE_CLASS} pl-9`}
                  />
                </div>
              </FormField>
            </div>

            {/* Product Picker List */}
            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Select Product ({filteredProducts.length})
              </p>
              {filteredProducts.length === 0 ? (
                <EmptyState
                  title="No matching active products"
                  description="Clear the category or search filter to view available items."
                />
              ) : (
                <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {filteredProducts.map((product) => {
                    const variants = product.variants.filter((v) => v.is_active);
                    const hasVariants = variants.length > 0;
                    const totalStock = hasVariants
                      ? variants.reduce((sum, v) => sum + v.quantity_in_stock, 0)
                      : product.quantity_in_stock;
                    const priceText = hasVariants
                      ? formatPriceRange(variants.map((v) => v.selling_price))
                      : formatCurrency(product.selling_price);
                    const isSelected = selectedProductId === product.product_id;

                    return (
                      <button
                        key={product.product_id}
                        type="button"
                        onClick={() => handleSelectProduct(product)}
                        aria-pressed={isSelected}
                        className={`flex flex-col justify-between rounded-md border p-3 text-left transition-colors duration-150 ${
                          isSelected
                            ? 'border-primary bg-slate-100 ring-1 ring-primary'
                            : 'border-border bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {product.product_name}
                          </span>
                          <Badge tone={totalStock > 0 ? 'neutral' : 'danger'}>
                            {totalStock} left
                          </Badge>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                          <span>{product.category}</span>
                          <span className="font-data font-semibold text-foreground">
                            {priceText}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected Product / Variant + Quantity */}
            {selectedProduct ? (
              <div className="space-y-4 rounded-md border border-border bg-slate-50/80 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {selectedProduct.product_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {activeVariants.length > 0
                        ? selectedVariant
                          ? `${selectedVariant.label} · Stock: ${selectedVariant.quantity_in_stock} · ${formatCurrency(selectedVariant.selling_price)}`
                          : 'Choose a variant below to view unit price & stock'
                        : `Price: ${formatCurrency(selectedProduct.selling_price)} · Stock: ${selectedProduct.quantity_in_stock}`}
                    </p>
                  </div>
                </div>

                {activeVariants.length > 0 ? (
                  <FormField id="pos-variant-select" label="Select Variant" required>
                    <select
                      id="pos-variant-select"
                      value={selectedVariantId}
                      onChange={(e) => {
                        setSelectedVariantId(e.target.value);
                        setItemError('');
                      }}
                      className={INPUT_BASE_CLASS}
                    >
                      <option value="">-- Select variant --</option>
                      {activeVariants.map((v) => (
                        <option key={v.variant_id} value={v.variant_id}>
                          {v.label} (Stock: {v.quantity_in_stock} | {formatCurrency(v.selling_price)})
                        </option>
                      ))}
                    </select>
                  </FormField>
                ) : null}

                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-32">
                    <FormField id="pos-quantity" label="Quantity" required>
                      <input
                        id="pos-quantity"
                        type="number"
                        min="1"
                        value={quantityInput}
                        onChange={(e) => setQuantityInput(e.target.value)}
                        className={INPUT_BASE_CLASS}
                      />
                    </FormField>
                  </div>
                  <Button variant="primary" onClick={handleAddToCart}>
                    <Plus size={16} weight="bold" aria-hidden="true" />
                    <span>Add to Cart</span>
                  </Button>
                </div>

                {itemError ? (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {itemError}
                  </p>
                ) : null}
              </div>
            ) : itemError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {itemError}
              </p>
            ) : null}
          </Card>
        </div>

        {/* RIGHT PANEL: Shopping Cart, Live Preview & Checkout */}
        <div className="lg:col-span-5">
          <Card className="p-5">
            <form onSubmit={handleCompleteSale} className="space-y-5" noValidate>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingCartSimple size={18} aria-hidden="true" className="text-primary" />
                  <h3 className="text-base font-semibold text-foreground">
                    Items in this Sale ({cartTotals.units})
                  </h3>
                </div>
                {cart.length > 0 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmClearOpen(true)}
                  >
                    Clear Cart
                  </Button>
                ) : null}
              </div>

              <ErrorSummary issues={checkoutIssues} />

              {cart.length === 0 ? (
                <EmptyState
                  title="Cart is empty"
                  description="Select a product on the left and click Add to Cart."
                />
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {cart.map((item) => {
                    const lineTotal = item.quantity * item.selling_price;
                    return (
                      <div key={item.cartKey} className="flex items-center justify-between gap-3 p-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.product_name}
                          </p>
                          {item.variant_label ? (
                            <p className="truncate text-xs text-muted-foreground">
                              {item.variant_label}
                            </p>
                          ) : null}
                          <p className="mt-0.5 font-data text-xs text-muted-foreground">
                            {formatCurrency(item.selling_price)} each
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStepCartQuantity(item.cartKey, -1)}
                            aria-label={`Decrease quantity for ${item.product_name}`}
                            className="flex h-7 w-7 items-center justify-center rounded border border-border bg-white text-secondary hover:bg-muted"
                          >
                            <Minus size={12} aria-hidden="true" />
                          </button>
                          <span className="w-7 text-center font-data text-xs font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleStepCartQuantity(item.cartKey, 1)}
                            aria-label={`Increase quantity for ${item.product_name}`}
                            className="flex h-7 w-7 items-center justify-center rounded border border-border bg-white text-secondary hover:bg-muted"
                          >
                            <Plus size={12} aria-hidden="true" />
                          </button>
                        </div>

                        <div className="text-right">
                          <p className="font-data text-sm font-semibold text-foreground">
                            {formatCurrency(lineTotal)}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleRemoveCartItem(item.cartKey)}
                            aria-label={`Remove ${item.product_name} from cart`}
                            className="mt-0.5 inline-flex items-center gap-1 text-xs text-destructive hover:underline"
                          >
                            <Trash size={12} aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Payment Method + Conditional M-Pesa Business Number */}
              <div className="space-y-4 border-t border-border pt-4">
                <FormField
                  id="pos-payment-method"
                  label="Payment Method"
                  required
                  error={checkoutIssues.find((i) => i.fieldId === 'pos-payment-method')?.message}
                >
                  <select
                    id="pos-payment-method"
                    value={selectedMethodId}
                    onChange={(e) => {
                      setSelectedMethodId(e.target.value);
                      setSelectedPaybillId('');
                    }}
                    className={INPUT_BASE_CLASS}
                  >
                    <option value="">-- Select payment method --</option>
                    {paymentMethods.map((m) => (
                      <option key={m.payment_method_id} value={m.payment_method_id}>
                        {m.method_name}
                      </option>
                    ))}
                  </select>
                </FormField>

                {isMpesaSelected ? (
                  <FormField
                    id="pos-paybill"
                    label="M-Pesa Business Number"
                    required
                    hint={
                      mpesaPaybills.length === 0
                        ? 'No business numbers configured yet. Add one in Settings.'
                        : undefined
                    }
                    error={checkoutIssues.find((i) => i.fieldId === 'pos-paybill')?.message}
                  >
                    <select
                      id="pos-paybill"
                      value={selectedPaybillId}
                      onChange={(e) => setSelectedPaybillId(e.target.value)}
                      className={INPUT_BASE_CLASS}
                    >
                      <option value="">-- Select business number --</option>
                      {mpesaPaybills.map((b) => (
                        <option key={b.paybill_id} value={b.paybill_id}>
                          {b.paybill_name} ({b.paybill_number})
                        </option>
                      ))}
                    </select>
                  </FormField>
                ) : null}
              </div>

              {/* Sale Preview matching V1's revenue & profit preview */}
              <div className="rounded-md border border-emerald-200 bg-emerald-50/80 p-4">
                <p className="text-xs font-semibold tracking-wide text-emerald-900 uppercase">
                  Sale Preview
                </p>
                <div className="mt-2 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-950">Revenue</span>
                    <span className="font-data text-base font-bold text-emerald-950">
                      {formatCurrency(cartTotals.revenue)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-900">Estimated Profit</span>
                    <span className="font-data font-semibold text-emerald-800">
                      {formatCurrency(cartTotals.profit)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="submit"
                  variant="accent"
                  size="lg"
                  className="flex-1"
                  isLoading={isSubmitting}
                >
                  <CheckCircle size={18} weight="bold" aria-hidden="true" />
                  <span>{isSubmitting ? 'Completing Sale…' : 'Complete Sale'}</span>
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  disabled={cart.length === 0 || isSubmitting}
                  onClick={() => setConfirmClearOpen(true)}
                >
                  Clear
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear Sale Cart"
        description="Remove all items currently in this sale cart?"
        confirmLabel="Clear Cart"
        tone="danger"
        onConfirm={handleClearCartConfirmed}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
