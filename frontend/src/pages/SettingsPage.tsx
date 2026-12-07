import { CreditCard, DeviceMobile, Plus, Trash } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DataTable } from '../components/ui/DataTable';
import type { DataTableColumn } from '../components/ui/DataTable';
import { FormField, INPUT_BASE_CLASS } from '../components/ui/FormField';
import { LoadingState } from '../components/ui/LoadingState';
import { useToast } from '../hooks/useToast';
import { settingsService } from '../services/settingsService';
import type { Paybill, PaymentMethod } from '../types/settings';

type PendingDelete =
  | { kind: 'method'; item: PaymentMethod }
  | { kind: 'paybill'; item: Paybill }
  | null;

export function SettingsPage() {
  const { showToast } = useToast();

  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [paybills, setPaybills] = useState<Paybill[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  // Add payment method state
  const [showMethodForm, setShowMethodForm] = useState(false);
  const [newMethodName, setNewMethodName] = useState('');
  const [methodError, setMethodError] = useState('');
  const [isAddingMethod, setIsAddingMethod] = useState(false);

  // Add paybill state
  const [showPaybillForm, setShowPaybillForm] = useState(false);
  const [newPaybillName, setNewPaybillName] = useState('');
  const [newPaybillNumber, setNewPaybillNumber] = useState('');
  const [paybillError, setPaybillError] = useState('');
  const [isAddingPaybill, setIsAddingPaybill] = useState(false);

  // Delete confirmation dialog state
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const refreshSettings = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      settingsService.listPaymentMethods(),
      settingsService.listPaybills(),
    ])
      .then(([loadedMethods, loadedPaybills]) => {
        if (!active) return;
        setMethods(loadedMethods);
        setPaybills(loadedPaybills);
        setLoadError('');
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load settings.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const mpesaMethod = useMemo(
    () => methods.find((m) => m.method_name.trim().toLowerCase() === 'mpesa') ?? null,
    [methods],
  );

  const mpesaPaybills = useMemo(() => {
    if (!mpesaMethod) return [];
    return paybills.filter((p) => p.payment_method_id === mpesaMethod.payment_method_id);
  }, [paybills, mpesaMethod]);

  const handleAddMethod = async (e: FormEvent) => {
    e.preventDefault();
    setMethodError('');
    if (!newMethodName.trim()) {
      setMethodError('Please enter a method name.');
      return;
    }

    setIsAddingMethod(true);
    try {
      const created = await settingsService.createPaymentMethod({ method_name: newMethodName.trim() });
      setNewMethodName('');
      setShowMethodForm(false);
      showToast(`"${created.method_name}" added.`, 'success');
      refreshSettings();
    } catch (err) {
      setMethodError(err instanceof Error ? err.message : 'Failed to add payment method.');
    } finally {
      setIsAddingMethod(false);
    }
  };

  const handleAddPaybill = async (e: FormEvent) => {
    e.preventDefault();
    setPaybillError('');
    if (!mpesaMethod) return;
    if (!newPaybillName.trim() || !newPaybillNumber.trim()) {
      setPaybillError('Please fill in both the business name and number.');
      return;
    }

    setIsAddingPaybill(true);
    try {
      const created = await settingsService.createPaybill({
        paybill_name: newPaybillName.trim(),
        paybill_number: newPaybillNumber.trim(),
        payment_method_id: mpesaMethod.payment_method_id,
      });
      setNewPaybillName('');
      setNewPaybillNumber('');
      setShowPaybillForm(false);
      showToast(`"${created.paybill_name}" added.`, 'success');
      refreshSettings();
    } catch (err) {
      setPaybillError(err instanceof Error ? err.message : 'Failed to add business number.');
    } finally {
      setIsAddingPaybill(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      if (pendingDelete.kind === 'method') {
        await settingsService.deletePaymentMethod(pendingDelete.item.payment_method_id);
        showToast(`"${pendingDelete.item.method_name}" deleted.`, 'warning');
      } else {
        await settingsService.deletePaybill(pendingDelete.item.paybill_id);
        showToast(`"${pendingDelete.item.paybill_name}" removed.`, 'warning');
      }
      setPendingDelete(null);
      refreshSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete item.', 'error');
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const methodColumns: DataTableColumn<PaymentMethod>[] = [
    {
      key: 'id',
      header: 'ID',
      render: (m) => <span className="font-data text-xs text-muted-foreground">#{m.payment_method_id}</span>,
    },
    {
      key: 'name',
      header: 'Method Name',
      render: (m) => <span className="font-semibold text-foreground">{m.method_name}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (m) => (
        <Button
          variant="danger"
          size="sm"
          onClick={() => setPendingDelete({ kind: 'method', item: m })}
        >
          <Trash size={14} aria-hidden="true" />
          <span>Delete</span>
        </Button>
      ),
    },
  ];

  const paybillColumns: DataTableColumn<Paybill>[] = [
    {
      key: 'name',
      header: 'Business Name',
      render: (p) => <span className="font-semibold text-foreground">{p.paybill_name}</span>,
    },
    {
      key: 'number',
      header: 'Paybill / Till Number',
      render: (p) => <span className="font-data text-foreground">{p.paybill_number}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <Button
          variant="danger"
          size="sm"
          onClick={() => setPendingDelete({ kind: 'paybill', item: p })}
        >
          <Trash size={14} aria-hidden="true" />
          <span>Remove</span>
        </Button>
      ),
    },
  ];

  if (isLoading) {
    return <LoadingState rows={4} label="Loading settings…" />;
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
            refreshSettings();
          }}
        >
          Retry
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Settings</h2>
        <p className="text-sm text-muted-foreground">
          Configure payment methods and M-Pesa business numbers available during checkout.
        </p>
      </div>

      {/* Payment Methods Section */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard size={19} aria-hidden="true" className="text-primary" />
            <h3 className="text-base font-semibold text-foreground">Payment Methods</h3>
          </div>
          {!showMethodForm ? (
            <Button variant="accent" size="sm" onClick={() => setShowMethodForm(true)}>
              <Plus size={15} weight="bold" aria-hidden="true" />
              <span>Add Method</span>
            </Button>
          ) : null}
        </div>

        {showMethodForm ? (
          <form
            onSubmit={handleAddMethod}
            className="rounded-md border border-border bg-slate-50 p-4"
            noValidate
          >
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[220px] flex-1">
                <FormField id="new-method-name" label="Method Name" required error={methodError}>
                  <input
                    id="new-method-name"
                    type="text"
                    value={newMethodName}
                    onChange={(e) => setNewMethodName(e.target.value)}
                    placeholder="e.g. Bank Transfer"
                    className={INPUT_BASE_CLASS}
                  />
                </FormField>
              </div>
              <div className="flex gap-2">
                <Button type="submit" variant="accent" isLoading={isAddingMethod}>
                  Save
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowMethodForm(false);
                    setNewMethodName('');
                    setMethodError('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </form>
        ) : null}

        <DataTable
          columns={methodColumns}
          rows={methods}
          getRowKey={(m) => m.payment_method_id}
          emptyTitle="No payment methods configured"
        />
      </Card>

      {/* M-Pesa Paybills Section (shown when Mpesa exists, preserving V1 behavior) */}
      {mpesaMethod ? (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <DeviceMobile size={19} aria-hidden="true" className="text-primary" />
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  M-Pesa Business Numbers
                </h3>
                <p className="text-xs text-muted-foreground">
                  Till and Paybill numbers selectable when recording M-Pesa sales.
                </p>
              </div>
            </div>
            {!showPaybillForm ? (
              <Button variant="accent" size="sm" onClick={() => setShowPaybillForm(true)}>
                <Plus size={15} weight="bold" aria-hidden="true" />
                <span>Add Paybill</span>
              </Button>
            ) : null}
          </div>

          {showPaybillForm ? (
            <form
              onSubmit={handleAddPaybill}
              className="space-y-3 rounded-md border border-border bg-slate-50 p-4"
              noValidate
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField id="new-paybill-name" label="Business Name" required>
                  <input
                    id="new-paybill-name"
                    type="text"
                    value={newPaybillName}
                    onChange={(e) => setNewPaybillName(e.target.value)}
                    placeholder="e.g. Shop Till"
                    className={INPUT_BASE_CLASS}
                  />
                </FormField>
                <FormField id="new-paybill-number" label="Paybill / Till Number" required>
                  <input
                    id="new-paybill-number"
                    type="text"
                    value={newPaybillNumber}
                    onChange={(e) => setNewPaybillNumber(e.target.value)}
                    placeholder="e.g. 542910"
                    className={INPUT_BASE_CLASS}
                  />
                </FormField>
              </div>
              {paybillError ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {paybillError}
                </p>
              ) : null}
              <div className="flex gap-2">
                <Button type="submit" variant="accent" isLoading={isAddingPaybill}>
                  Save
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowPaybillForm(false);
                    setNewPaybillName('');
                    setNewPaybillNumber('');
                    setPaybillError('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : null}

          <DataTable
            columns={paybillColumns}
            rows={mpesaPaybills}
            getRowKey={(p) => p.paybill_id}
            emptyTitle="No business numbers added yet"
            emptyDescription="Add an M-Pesa Till or Paybill number to select it at checkout."
          />
        </Card>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.kind === 'method'
            ? 'Delete Payment Method'
            : 'Remove M-Pesa Business Number'
        }
        description={
          pendingDelete
            ? pendingDelete.kind === 'method'
              ? `Delete "${pendingDelete.item.method_name}"? Methods with existing sales records cannot be deleted.`
              : `Remove "${pendingDelete.item.paybill_name}" (${pendingDelete.item.paybill_number})?`
            : ''
        }
        confirmLabel={pendingDelete?.kind === 'method' ? 'Delete' : 'Remove'}
        tone="danger"
        isConfirming={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
