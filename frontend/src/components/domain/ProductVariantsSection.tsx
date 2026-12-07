import {
  Archive,
  ArrowCounterClockwise,
  Check,
  PencilSimple,
  Plus,
  X,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useToast } from '../../hooks/useToast';
import { variantService } from '../../services/variantService';
import type { ProductVariant } from '../../types/product';
import { formatCurrency, getVariantStockHealth } from '../../utils/format';
import { StockStatusBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DataTable } from '../ui/DataTable';
import type { DataTableColumn } from '../ui/DataTable';
import { ErrorSummary, FormField, INPUT_BASE_CLASS } from '../ui/FormField';
import type { ValidationIssue } from '../ui/FormField';

interface ProductVariantsSectionProps {
  productId: number;
  onActiveVariantCountChange: (count: number) => void;
}

interface VariantEditDraft {
  variantId: number;
  size: string;
  color: string;
  material: string;
  buyingPrice: string;
  sellingPrice: string;
  quantity: string;
  threshold: string;
}

export function ProductVariantsSection({
  productId,
  onActiveVariantCountChange,
}: ProductVariantsSectionProps) {
  const { showToast } = useToast();

  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  // Add variant form state
  const [vSize, setVSize] = useState('');
  const [vColor, setVColor] = useState('');
  const [vMaterial, setVMaterial] = useState('');
  const [vBuyingPrice, setVBuyingPrice] = useState('');
  const [vSellingPrice, setVSellingPrice] = useState('');
  const [vQuantity, setVQuantity] = useState('');
  const [vThreshold, setVThreshold] = useState('5');
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Edit & discontinue state
  const [editDraft, setEditDraft] = useState<VariantEditDraft | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [pendingDiscontinue, setPendingDiscontinue] = useState<ProductVariant | null>(null);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);

  const refreshVariants = useCallback(() => {
    setIsLoading(true);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    variantService
      .listVariants(productId, { includeDiscontinued: true })
      .then((list) => {
        if (!active) return;
        setVariants(list);
        onActiveVariantCountChange(list.filter((v) => v.is_active).length);
      })
      .catch((err) => {
        if (!active) return;
        showToast(err instanceof Error ? err.message : 'Failed to load variants.', 'error');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId, reloadTick, onActiveVariantCountChange, showToast]);

  const handleAddVariant = async (e: FormEvent) => {
    e.preventDefault();
    const buying = Number.parseFloat(vBuyingPrice);
    const selling = Number.parseFloat(vSellingPrice);
    const qty = Number.parseInt(vQuantity, 10);
    const threshold = Number.parseInt(vThreshold, 10) || 5;

    const nextIssues: ValidationIssue[] = [];
    if (Number.isNaN(buying) || buying <= 0) {
      nextIssues.push({ fieldId: 'variant-buying-price', message: 'Variant buying price must be greater than 0.' });
    }
    if (Number.isNaN(selling) || selling <= 0) {
      nextIssues.push({ fieldId: 'variant-selling-price', message: 'Variant selling price must be greater than 0.' });
    }
    if (Number.isNaN(qty) || qty < 0) {
      nextIssues.push({ fieldId: 'variant-quantity', message: 'Variant stock quantity must be 0 or greater.' });
    }
    setIssues(nextIssues);
    if (nextIssues.length > 0) return;

    setIsSubmitting(true);
    try {
      await variantService.createVariant(productId, {
        size: vSize.trim() || null,
        color: vColor.trim() || null,
        material: vMaterial.trim() || null,
        buying_price: buying,
        selling_price: selling,
        quantity_in_stock: qty,
        low_stock_threshold: threshold,
      });
      setVSize('');
      setVColor('');
      setVMaterial('');
      setVBuyingPrice('');
      setVSellingPrice('');
      setVQuantity('');
      setVThreshold('5');
      setIssues([]);
      showToast('Variant added.', 'success');
      refreshVariants();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add variant.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEdit = (v: ProductVariant) => {
    setEditDraft({
      variantId: v.variant_id,
      size: v.size ?? '',
      color: v.color ?? '',
      material: v.material ?? '',
      buyingPrice: String(v.buying_price),
      sellingPrice: String(v.selling_price),
      quantity: String(v.quantity_in_stock),
      threshold: String(v.low_stock_threshold),
    });
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editDraft) return;
    const buying = Number.parseFloat(editDraft.buyingPrice);
    const selling = Number.parseFloat(editDraft.sellingPrice);
    const qty = Number.parseInt(editDraft.quantity, 10);
    const threshold = Number.parseInt(editDraft.threshold, 10) || 5;

    if (Number.isNaN(buying) || buying <= 0 || Number.isNaN(selling) || selling <= 0 || Number.isNaN(qty) || qty < 0) {
      showToast('Enter valid positive prices and non-negative stock for the variant.', 'error');
      return;
    }

    setIsSavingEdit(true);
    try {
      await variantService.updateVariant(editDraft.variantId, {
        size: editDraft.size.trim() || null,
        color: editDraft.color.trim() || null,
        material: editDraft.material.trim() || null,
        buying_price: buying,
        selling_price: selling,
        quantity_in_stock: qty,
        low_stock_threshold: threshold,
      });
      setEditDraft(null);
      showToast('Variant updated.', 'success');
      refreshVariants();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update variant.', 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDiscontinue = async () => {
    if (!pendingDiscontinue) return;
    setIsTogglingStatus(true);
    try {
      await variantService.discontinueVariant(pendingDiscontinue.variant_id);
      showToast(`Variant "${pendingDiscontinue.label}" discontinued.`, 'warning');
      setPendingDiscontinue(null);
      refreshVariants();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to discontinue variant.', 'error');
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const handleRestore = async (v: ProductVariant) => {
    setIsTogglingStatus(true);
    try {
      await variantService.restoreVariant(v.variant_id);
      showToast(`Variant "${v.label}" restored.`, 'success');
      refreshVariants();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to restore variant.', 'error');
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const columns: DataTableColumn<ProductVariant>[] = [
    { key: 'size', header: 'Size', render: (v) => v.size || '—' },
    { key: 'color', header: 'Colour', render: (v) => v.color || '—' },
    { key: 'material', header: 'Material', render: (v) => v.material || '—' },
    {
      key: 'buying',
      header: 'Buying Price',
      align: 'right',
      render: (v) => <span className="font-data text-secondary">{formatCurrency(v.buying_price)}</span>,
    },
    {
      key: 'selling',
      header: 'Selling Price',
      align: 'right',
      render: (v) => <span className="font-data font-semibold">{formatCurrency(v.selling_price)}</span>,
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      render: (v) => (
        <span className="font-data">
          {v.quantity_in_stock}{' '}
          <span className="text-xs text-muted-foreground">/ {v.low_stock_threshold}</span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (v) => <StockStatusBadge health={getVariantStockHealth(v)} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (v) => (
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => startEdit(v)}>
            <PencilSimple size={14} aria-hidden="true" />
            <span>Edit</span>
          </Button>
          {v.is_active ? (
            <Button
              variant="warning"
              size="sm"
              disabled={isTogglingStatus}
              onClick={() => setPendingDiscontinue(v)}
            >
              <Archive size={14} aria-hidden="true" />
              <span>Discontinue</span>
            </Button>
          ) : (
            <Button
              variant="accent"
              size="sm"
              disabled={isTogglingStatus}
              onClick={() => handleRestore(v)}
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
      <div>
        <h3 className="text-base font-semibold text-foreground">Product Variants</h3>
        <p className="text-sm text-muted-foreground">
          Add size, colour, and material variants. Each active variant maintains its own price and
          stock count.
        </p>
      </div>

      <DataTable
        columns={columns}
        rows={variants}
        getRowKey={(v) => v.variant_id}
        isLoading={isLoading}
        emptyTitle="No variants added yet"
        emptyDescription="Use the form below to add a size, colour, or material variant."
        rowClassName={(v) => (!v.is_active ? 'opacity-65 bg-slate-50/70' : '')}
      />

      {editDraft ? (
        <Card className="border-primary/40 bg-slate-50/70 p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-foreground">
              Edit Variant #{editDraft.variantId}
            </h4>
            <button
              type="button"
              onClick={() => setEditDraft(null)}
              aria-label="Cancel variant edit"
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField id="edit-v-size" label="Size">
                <input
                  id="edit-v-size"
                  type="text"
                  value={editDraft.size}
                  onChange={(e) => setEditDraft({ ...editDraft, size: e.target.value })}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
              <FormField id="edit-v-color" label="Colour">
                <input
                  id="edit-v-color"
                  type="text"
                  value={editDraft.color}
                  onChange={(e) => setEditDraft({ ...editDraft, color: e.target.value })}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
              <FormField id="edit-v-material" label="Material">
                <input
                  id="edit-v-material"
                  type="text"
                  value={editDraft.material}
                  onChange={(e) => setEditDraft({ ...editDraft, material: e.target.value })}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <FormField id="edit-v-buy" label="Buying Price (KSh)" required>
                <input
                  id="edit-v-buy"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editDraft.buyingPrice}
                  onChange={(e) => setEditDraft({ ...editDraft, buyingPrice: e.target.value })}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
              <FormField id="edit-v-sell" label="Selling Price (KSh)" required>
                <input
                  id="edit-v-sell"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editDraft.sellingPrice}
                  onChange={(e) => setEditDraft({ ...editDraft, sellingPrice: e.target.value })}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
              <FormField id="edit-v-qty" label="Quantity in Stock" required>
                <input
                  id="edit-v-qty"
                  type="number"
                  min="0"
                  value={editDraft.quantity}
                  onChange={(e) => setEditDraft({ ...editDraft, quantity: e.target.value })}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
              <FormField id="edit-v-threshold" label="Low Stock Threshold">
                <input
                  id="edit-v-threshold"
                  type="number"
                  min="1"
                  value={editDraft.threshold}
                  onChange={(e) => setEditDraft({ ...editDraft, threshold: e.target.value })}
                  className={INPUT_BASE_CLASS}
                />
              </FormField>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditDraft(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent" isLoading={isSavingEdit}>
                <Check size={15} aria-hidden="true" />
                <span>{isSavingEdit ? 'Saving…' : 'Save Variant Changes'}</span>
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card className="p-5">
        <h4 className="mb-4 text-sm font-semibold text-foreground">Add New Variant</h4>
        <form onSubmit={handleAddVariant} className="space-y-4" noValidate>
          <ErrorSummary issues={issues} />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField id="variant-size" label="Size">
              <input
                id="variant-size"
                type="text"
                value={vSize}
                onChange={(e) => setVSize(e.target.value)}
                placeholder="e.g. 28, S, M, 42"
                className={INPUT_BASE_CLASS}
              />
            </FormField>
            <FormField id="variant-color" label="Colour">
              <input
                id="variant-color"
                type="text"
                value={vColor}
                onChange={(e) => setVColor(e.target.value)}
                placeholder="e.g. Blue, Black"
                className={INPUT_BASE_CLASS}
              />
            </FormField>
            <FormField id="variant-material" label="Material">
              <input
                id="variant-material"
                type="text"
                value={vMaterial}
                onChange={(e) => setVMaterial(e.target.value)}
                placeholder="e.g. Denim, Cotton"
                className={INPUT_BASE_CLASS}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <FormField
              id="variant-buying-price"
              label="Buying Price (KSh)"
              required
              error={issues.find((i) => i.fieldId === 'variant-buying-price')?.message}
            >
              <input
                id="variant-buying-price"
                type="number"
                step="0.01"
                min="0"
                value={vBuyingPrice}
                onChange={(e) => setVBuyingPrice(e.target.value)}
                placeholder="0.00"
                className={INPUT_BASE_CLASS}
              />
            </FormField>
            <FormField
              id="variant-selling-price"
              label="Selling Price (KSh)"
              required
              error={issues.find((i) => i.fieldId === 'variant-selling-price')?.message}
            >
              <input
                id="variant-selling-price"
                type="number"
                step="0.01"
                min="0"
                value={vSellingPrice}
                onChange={(e) => setVSellingPrice(e.target.value)}
                placeholder="0.00"
                className={INPUT_BASE_CLASS}
              />
            </FormField>
            <FormField
              id="variant-quantity"
              label="Quantity in Stock"
              required
              error={issues.find((i) => i.fieldId === 'variant-quantity')?.message}
            >
              <input
                id="variant-quantity"
                type="number"
                min="0"
                value={vQuantity}
                onChange={(e) => setVQuantity(e.target.value)}
                placeholder="0"
                className={INPUT_BASE_CLASS}
              />
            </FormField>
            <FormField id="variant-threshold" label="Low Stock Threshold">
              <input
                id="variant-threshold"
                type="number"
                min="1"
                value={vThreshold}
                onChange={(e) => setVThreshold(e.target.value)}
                className={INPUT_BASE_CLASS}
              />
            </FormField>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              <Plus size={15} weight="bold" aria-hidden="true" />
              <span>{isSubmitting ? 'Saving Variant…' : 'Save Variant'}</span>
            </Button>
          </div>
        </form>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingDiscontinue)}
        title="Discontinue Variant"
        description={
          pendingDiscontinue
            ? `Discontinue "${pendingDiscontinue.label}"? It will no longer appear in Record Sale until restored.`
            : ''
        }
        confirmLabel="Discontinue"
        tone="warning"
        isConfirming={isTogglingStatus}
        onConfirm={handleConfirmDiscontinue}
        onCancel={() => setPendingDiscontinue(null)}
      />
    </div>
  );
}
