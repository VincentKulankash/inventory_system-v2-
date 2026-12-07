import { ArrowLeft, Package, PlusCircle, Warning } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ProductVariantsSection } from '../components/domain/ProductVariantsSection';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ErrorSummary, FormField, INPUT_BASE_CLASS } from '../components/ui/FormField';
import type { ValidationIssue } from '../components/ui/FormField';
import { LoadingState } from '../components/ui/LoadingState';
import { useToast } from '../hooks/useToast';
import { inventoryService } from '../services/inventoryService';
import { productService } from '../services/productService';
import type { Product } from '../types/product';

type CreateMode = 'new' | 'restock';

export function ProductFormPage() {
  const { productId: rawProductId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const editProductId = rawProductId ? Number.parseInt(rawProductId, 10) : null;
  const isEditMode = Boolean(editProductId && !Number.isNaN(editProductId));

  const initialMode: CreateMode =
    !isEditMode && searchParams.get('mode') === 'restock' ? 'restock' : 'new';
  const [mode, setMode] = useState<CreateMode>(initialMode);

  // Shared metadata
  const [categories, setCategories] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Product form state (Add / Edit)
  const [productName, setProductName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [buyingPrice, setBuyingPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [quantityInStock, setQuantityInStock] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [hasActiveVariants, setHasActiveVariants] = useState(false);
  const [productIssues, setProductIssues] = useState<ValidationIssue[]>([]);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Restock state
  const [restockProducts, setRestockProducts] = useState<Product[]>([]);
  const [restockProductId, setRestockProductId] = useState('');
  const [restockVariantId, setRestockVariantId] = useState('');
  const [restockQuantity, setRestockQuantity] = useState('');
  const [restockIssues, setRestockIssues] = useState<ValidationIssue[]>([]);
  const [isSubmittingRestock, setIsSubmittingRestock] = useState(false);

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      const [cats, activeProducts, existingProduct] = await Promise.all([
        productService.listCategories(),
        isEditMode ? Promise.resolve([]) : productService.listProducts(),
        isEditMode && editProductId ? productService.getProduct(editProductId) : Promise.resolve(null),
      ]);
      return { cats, activeProducts, existingProduct };
    };

    loadInitial()
      .then(({ cats, activeProducts, existingProduct }) => {
        if (!active) return;
        setCategories(cats);
        setRestockProducts(activeProducts);
        if (existingProduct) {
          setProductName(existingProduct.product_name);
          setDescription(existingProduct.description ?? '');
          setCategory(existingProduct.category);
          setBuyingPrice(String(existingProduct.buying_price));
          setSellingPrice(String(existingProduct.selling_price));
          setQuantityInStock(String(existingProduct.quantity_in_stock));
          setLowStockThreshold(String(existingProduct.low_stock_threshold));
          setHasActiveVariants(existingProduct.variants.some((v) => v.is_active));
        }
        setLoadError('');
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load product data.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [editProductId, isEditMode]);

  const handleModeChange = (nextMode: CreateMode) => {
    setMode(nextMode);
    setProductIssues([]);
    setRestockIssues([]);
    if (nextMode === 'restock') {
      setSearchParams({ mode: 'restock' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const selectedRestockProduct = useMemo(
    () => restockProducts.find((p) => p.product_id === Number(restockProductId)) ?? null,
    [restockProducts, restockProductId],
  );

  const restockProductVariants = useMemo(
    () =>
      selectedRestockProduct
        ? selectedRestockProduct.variants.filter((v) => v.is_active)
        : [],
    [selectedRestockProduct],
  );

  const selectedRestockVariant = useMemo(
    () =>
      restockProductVariants.find((v) => v.variant_id === Number(restockVariantId)) ?? null,
    [restockProductVariants, restockVariantId],
  );

  const handleActiveVariantCountChange = useCallback((count: number) => {
    setHasActiveVariants(count > 0);
  }, []);

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    const nextIssues: ValidationIssue[] = [];

    if (!productName.trim()) {
      nextIssues.push({ fieldId: 'product-name', message: 'Product name is required.' });
    }
    if (!category.trim()) {
      nextIssues.push({ fieldId: 'product-category', message: 'Category is required.' });
    }

    const buy = Number.parseFloat(buyingPrice);
    const sell = Number.parseFloat(sellingPrice);
    const qty = Number.parseInt(quantityInStock, 10);
    const threshold = Number.parseInt(lowStockThreshold, 10) || 5;

    if (!hasActiveVariants) {
      if (Number.isNaN(buy) || buy < 0) {
        nextIssues.push({ fieldId: 'product-buying-price', message: 'Enter a valid buying price.' });
      }
      if (Number.isNaN(sell) || sell < 0) {
        nextIssues.push({ fieldId: 'product-selling-price', message: 'Enter a valid selling price.' });
      }
      if (Number.isNaN(qty) || qty < 0) {
        nextIssues.push({ fieldId: 'product-stock', message: 'Enter a valid stock quantity (0 or more).' });
      }
    }

    setProductIssues(nextIssues);
    if (nextIssues.length > 0) return;

    setIsSavingProduct(true);
    try {
      const payload = {
        product_name: productName.trim(),
        description: description.trim() || null,
        category: category.trim(),
        buying_price: hasActiveVariants ? 0 : buy,
        selling_price: hasActiveVariants ? 0 : sell,
        quantity_in_stock: hasActiveVariants ? 0 : qty,
        low_stock_threshold: hasActiveVariants ? 5 : threshold,
      };

      if (isEditMode && editProductId) {
        await productService.updateProduct(editProductId, payload);
        showToast('Product updated.', 'success');
      } else {
        const created = await productService.createProduct(payload);
        showToast(
          `Product "${created.product_name}" added. You can add variants from its edit page.`,
          'success',
        );
        navigate('/inventory');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save product.', 'error');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleSubmitRestock = async (e: FormEvent) => {
    e.preventDefault();
    const nextIssues: ValidationIssue[] = [];
    const prodId = Number(restockProductId);
    const qtyAdded = Number.parseInt(restockQuantity, 10);

    if (!prodId) {
      nextIssues.push({ fieldId: 'restock-product', message: 'Please select a product to restock.' });
    }
    if (restockProductVariants.length > 0 && !restockVariantId) {
      nextIssues.push({
        fieldId: 'restock-variant',
        message: 'This product has variants — select which variant to restock.',
      });
    }
    if (Number.isNaN(qtyAdded) || qtyAdded <= 0) {
      nextIssues.push({
        fieldId: 'restock-quantity',
        message: 'Enter a restock quantity of at least 1 unit.',
      });
    }

    setRestockIssues(nextIssues);
    if (nextIssues.length > 0) return;

    setIsSubmittingRestock(true);
    try {
      const res = await inventoryService.restockItem({
        product_id: prodId,
        variant_id: restockVariantId ? Number(restockVariantId) : null,
        quantity_added: qtyAdded,
      });
      showToast(res.message, 'success');
      navigate('/inventory');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update stock.', 'error');
    } finally {
      setIsSubmittingRestock(false);
    }
  };

  if (isLoading) {
    return <LoadingState rows={5} label="Loading product form…" />;
  }

  if (loadError) {
    return (
      <Card className="p-6">
        <p role="alert" className="text-sm font-medium text-destructive">
          {loadError}
        </p>
        <Link to="/inventory" className="mt-3 inline-block">
          <Button variant="secondary" size="sm">
            Back to Inventory
          </Button>
        </Link>
      </Card>
    );
  }

  const parsedRestockQty = Number.parseInt(restockQuantity, 10);
  const currentRestockStock =
    restockProductVariants.length > 0
      ? selectedRestockVariant?.quantity_in_stock ?? null
      : selectedRestockProduct?.quantity_in_stock ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {isEditMode
              ? 'Edit Product & Variants'
              : mode === 'restock'
                ? 'Restock Existing Product'
                : 'Add New Product'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {isEditMode
              ? 'Update product details or manage size, colour, and material variants.'
              : 'Choose whether to register a brand-new product or add stock to an existing item.'}
          </p>
        </div>
        <Link to="/inventory">
          <Button variant="secondary" size="sm">
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Back to Inventory</span>
          </Button>
        </Link>
      </div>

      {/* Mode toggle matching Version 1's New vs Restock distinction */}
      {!isEditMode ? (
        <Card className="p-4">
          <p className="mb-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            What would you like to do?
          </p>
          <div className="flex flex-wrap gap-2.5" role="group" aria-label="Product action mode">
            <Button
              variant={mode === 'new' ? 'accent' : 'secondary'}
              aria-pressed={mode === 'new'}
              onClick={() => handleModeChange('new')}
            >
              <PlusCircle size={16} aria-hidden="true" />
              <span>Add New Product</span>
            </Button>
            <Button
              variant={mode === 'restock' ? 'accent' : 'secondary'}
              aria-pressed={mode === 'restock'}
              onClick={() => handleModeChange('restock')}
            >
              <Package size={16} aria-hidden="true" />
              <span>Restock Existing Product</span>
            </Button>
          </div>
        </Card>
      ) : null}

      {/* RESTOCK EXISTING PRODUCT */}
      {!isEditMode && mode === 'restock' ? (
        <Card className="p-5 sm:p-6">
          <form onSubmit={handleSubmitRestock} className="space-y-4" noValidate>
            <ErrorSummary issues={restockIssues} />

            <FormField
              id="restock-product"
              label="Select Product to Restock"
              required
              hint={
                selectedRestockProduct
                  ? restockProductVariants.length > 0
                    ? 'This product has variants — choose the specific variant below.'
                    : `Current stock: ${selectedRestockProduct.quantity_in_stock} units`
                  : undefined
              }
              error={restockIssues.find((i) => i.fieldId === 'restock-product')?.message}
            >
              <select
                id="restock-product"
                value={restockProductId}
                onChange={(e) => {
                  setRestockProductId(e.target.value);
                  setRestockVariantId('');
                }}
                className={INPUT_BASE_CLASS}
              >
                <option value="">-- Choose a product --</option>
                {restockProducts.map((p) => {
                  const hasV = p.variants.some((v) => v.is_active);
                  return (
                    <option key={p.product_id} value={p.product_id}>
                      {p.product_name}
                      {hasV ? ' (has variants)' : ` (Stock: ${p.quantity_in_stock})`}
                    </option>
                  );
                })}
              </select>
            </FormField>

            {restockProductVariants.length > 0 ? (
              <FormField
                id="restock-variant"
                label="Select Variant to Restock"
                required
                hint={
                  selectedRestockVariant
                    ? `Current variant stock: ${selectedRestockVariant.quantity_in_stock} units`
                    : undefined
                }
                error={restockIssues.find((i) => i.fieldId === 'restock-variant')?.message}
              >
                <select
                  id="restock-variant"
                  value={restockVariantId}
                  onChange={(e) => setRestockVariantId(e.target.value)}
                  className={INPUT_BASE_CLASS}
                >
                  <option value="">-- Choose a variant --</option>
                  {restockProductVariants.map((v) => (
                    <option key={v.variant_id} value={v.variant_id}>
                      {v.label} (Stock: {v.quantity_in_stock})
                    </option>
                  ))}
                </select>
              </FormField>
            ) : null}

            <FormField
              id="restock-quantity"
              label="Quantity to Add"
              required
              error={restockIssues.find((i) => i.fieldId === 'restock-quantity')?.message}
            >
              <input
                id="restock-quantity"
                type="number"
                min="1"
                value={restockQuantity}
                onChange={(e) => setRestockQuantity(e.target.value)}
                placeholder="e.g. 20"
                className={INPUT_BASE_CLASS}
              />
            </FormField>

            {currentRestockStock !== null && !Number.isNaN(parsedRestockQty) && parsedRestockQty > 0 ? (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-950">
                Stock will update from{' '}
                <strong className="font-data">{currentRestockStock}</strong> to{' '}
                <strong className="font-data">{currentRestockStock + parsedRestockQty}</strong> units.
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2.5 pt-2">
              <Button type="submit" variant="accent" isLoading={isSubmittingRestock}>
                {isSubmittingRestock ? 'Updating Stock…' : 'Update Stock'}
              </Button>
              <Link to="/inventory">
                <Button variant="secondary">Cancel</Button>
              </Link>
            </div>
          </form>
        </Card>
      ) : null}

      {/* ADD NEW / EDIT PRODUCT FORM */}
      {(isEditMode || mode === 'new') ? (
        <Card className="p-5 sm:p-6">
          <form onSubmit={handleSaveProduct} className="space-y-4" noValidate>
            <ErrorSummary issues={productIssues} />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id="product-name"
                label="Product Name"
                required
                error={productIssues.find((i) => i.fieldId === 'product-name')?.message}
              >
                <input
                  id="product-name"
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Classic Denim Jeans"
                  className={INPUT_BASE_CLASS}
                />
              </FormField>

              <FormField
                id="product-category"
                label="Category"
                required
                hint="Start typing to pick an existing category, or enter a new one."
                error={productIssues.find((i) => i.fieldId === 'product-category')?.message}
              >
                <input
                  id="product-category"
                  type="text"
                  list="product-category-datalist"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Trousers, Tops, Footwear"
                  className={INPUT_BASE_CLASS}
                />
                <datalist id="product-category-datalist">
                  {categories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </FormField>
            </div>

            <FormField id="product-description" label="Description">
              <textarea
                id="product-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional product notes"
                className={INPUT_BASE_CLASS}
              />
            </FormField>

            {hasActiveVariants ? (
              <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-950">
                <Warning size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                <p>
                  This product has active variants. Prices and stock are managed per variant below,
                  so product-level price and stock fields are disabled.
                </p>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField
                id="product-buying-price"
                label="Buying Price (KSh)"
                required={!hasActiveVariants}
                error={productIssues.find((i) => i.fieldId === 'product-buying-price')?.message}
              >
                <input
                  id="product-buying-price"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={hasActiveVariants}
                  value={buyingPrice}
                  onChange={(e) => setBuyingPrice(e.target.value)}
                  placeholder="0.00"
                  className={INPUT_BASE_CLASS}
                />
              </FormField>

              <FormField
                id="product-selling-price"
                label="Selling Price (KSh)"
                required={!hasActiveVariants}
                error={productIssues.find((i) => i.fieldId === 'product-selling-price')?.message}
              >
                <input
                  id="product-selling-price"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={hasActiveVariants}
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  placeholder="0.00"
                  className={INPUT_BASE_CLASS}
                />
              </FormField>

              <FormField
                id="product-stock"
                label="Quantity in Stock"
                required={!hasActiveVariants}
                error={productIssues.find((i) => i.fieldId === 'product-stock')?.message}
              >
                <input
                  id="product-stock"
                  type="number"
                  min="0"
                  disabled={hasActiveVariants}
                  value={quantityInStock}
                  onChange={(e) => setQuantityInStock(e.target.value)}
                  placeholder="0"
                  className={INPUT_BASE_CLASS}
                />
              </FormField>

              <FormField id="product-threshold" label="Low Stock Threshold">
                <input
                  id="product-threshold"
                  type="number"
                  min="1"
                  disabled={hasActiveVariants}
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <Button type="submit" variant="accent" isLoading={isSavingProduct}>
                {isSavingProduct ? 'Saving…' : 'Save Product'}
              </Button>
              <Link to="/inventory">
                <Button variant="secondary">Cancel</Button>
              </Link>
            </div>
          </form>
        </Card>
      ) : null}

      {/* VARIANTS MANAGEMENT SECTION (Edit mode only) */}
      {isEditMode && editProductId ? (
        <ProductVariantsSection
          productId={editProductId}
          onActiveVariantCountChange={handleActiveVariantCountChange}
        />
      ) : null}
    </div>
  );
}
