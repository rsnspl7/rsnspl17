import { Loader2, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateInvoice,
  formatInr,
  formatInrSmart,
  formatQty,
  formatRateClean,
  suggestNextBillNo,
} from '../data/gstCalculator';
import type { MonthSummary, SaleEntry } from '../data/models';
import { CompactOneLineSummaryStrip } from './CompactOneLineSummaryStrip';
import { ConfirmDialog } from './ConfirmDialog';

const QUICK_WEIGHTS_KG = ['10', '20', '26', '30', '38', '52', '60'];
const QUICK_RATES_INR = ['160', '180', '200', '220', '360', '560'];

interface SaleEditorSheetProps {
  editingEntry: SaleEntry | null;
  monthSummary: MonthSummary;
  defaultDate: string;
  suggestedBillNo: string;
  billPrefix: string;
  fyExistingEntries?: Pick<SaleEntry, 'billNo'>[];
  defaultRate: number;
  isSaving: boolean;
  onDismiss: () => void;
  onSave: (
    date: string,
    billNo: string,
    buyerName: string,
    qtyKg: number,
    rate: number,
    keepOpenForNext: boolean,
    onError: (msg: string) => void,
  ) => void;
  onDelete?: (entry: SaleEntry) => void;
}

export function SaleEditorSheet({
  editingEntry,
  monthSummary,
  defaultDate,
  suggestedBillNo,
  billPrefix,
  fyExistingEntries,
  defaultRate,
  isSaving,
  onDismiss,
  onSave,
  onDelete,
}: SaleEditorSheetProps) {
  const qtyRef = useRef<HTMLInputElement>(null);
  const rateRef = useRef<HTMLInputElement>(null);

  const [date, setDate] = useState(editingEntry?.date ?? defaultDate);
  const [billNo, setBillNo] = useState(editingEntry?.billNo ?? suggestedBillNo);
  const [isEditingBillNo, setIsEditingBillNo] = useState(editingEntry !== null);
  const [buyerName, setBuyerName] = useState(editingEntry?.buyerName ?? '');
  const [qtyText, setQtyText] = useState(
    editingEntry ? formatQty(editingEntry.qtyKg).replace(/,/g, '') : '',
  );
  const [rateText, setRateText] = useState(() => {
    if (editingEntry) return formatRateClean(editingEntry.rate).replace(/,/g, '');
    if (defaultRate > 0) return formatRateClean(defaultRate).replace(/,/g, '');
    return '';
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Sync initial fields when editingEntry changes
  useEffect(() => {
    setDate(editingEntry?.date ?? defaultDate);
    setBillNo(editingEntry?.billNo ?? suggestedBillNo);
    setIsEditingBillNo(editingEntry !== null);
    setBuyerName(editingEntry?.buyerName ?? '');
    setQtyText(editingEntry ? formatQty(editingEntry.qtyKg).replace(/,/g, '') : '');
    setRateText(
      editingEntry
        ? formatRateClean(editingEntry.rate).replace(/,/g, '')
        : defaultRate > 0
          ? formatRateClean(defaultRate).replace(/,/g, '')
          : '',
    );
    setFormError(null);
    if (!editingEntry) {
      const id = window.setTimeout(() => qtyRef.current?.focus(), 120);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [editingEntry, defaultDate, suggestedBillNo, defaultRate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving && !showDeleteConfirm) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSaving, showDeleteConfirm, onDismiss]);

  const parsedQty = Number.parseFloat(qtyText.trim()) || 0;
  const parsedRate = Number.parseFloat(rateText.trim()) || 0;
  const preview = useMemo(() => calculateInvoice(parsedQty, parsedRate), [parsedQty, parsedRate]);

  function submit(keepOpenForNext: boolean) {
    if (!billNo.trim()) {
      setFormError('Enter a bill / invoice number.');
      return;
    }
    if (parsedQty <= 0) {
      setFormError('Enter quantity in Kg greater than 0.');
      qtyRef.current?.focus();
      return;
    }
    if (parsedQty > 1_000_000) {
      setFormError('Quantity must be under 10,00,000 Kg.');
      return;
    }
    if (parsedRate <= 0) {
      setFormError('Enter rate per Kg greater than ₹0.');
      rateRef.current?.focus();
      return;
    }
    if (parsedRate > 1_000_000) {
      setFormError('Rate must be under ₹10,00,000.');
      return;
    }

    setFormError(null);
    const savedBillNo = billNo;
    onSave(date, savedBillNo, buyerName, parsedQty, parsedRate, keepOpenForNext, (msg) => {
      setFormError(msg);
    });
    if (keepOpenForNext && !editingEntry) {
      const nextMonthKey = date.trim().slice(0, 7);
      setBillNo(
        suggestNextBillNo([{ billNo: savedBillNo }], billPrefix || 'RS/26-27/', {
          monthKey: nextMonthKey,
          fyExistingEntries,
        }),
      );
      setIsEditingBillNo(false);
      setQtyText('');
      setBuyerName('');
      window.setTimeout(() => qtyRef.current?.focus(), 80);
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={editingEntry ? 'Edit Sale' : 'Add Sale'}
        onClick={() => {
          if (!isSaving) onDismiss();
        }}
      >
        <div
          className="w-full sm:max-w-[540px] max-h-[92vh] rounded-t-[24px] sm:rounded-[24px] bg-[var(--color-surface)] border border-[var(--color-outline-variant)] flex flex-col overflow-hidden shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* PINNED one-line summary strip */}
          <div className="px-3 pt-3 pb-1.5 space-y-2 shrink-0">
            <CompactOneLineSummaryStrip summary={monthSummary} />
            <div className="flex items-center justify-between px-1">
              <div className="min-w-0">
                <h2 className="text-[20px] font-bold text-[var(--color-on-surface)] leading-tight">
                  {editingEntry ? 'Edit Sale' : 'Add Sale'}
                </h2>
                <p className="text-[11px] text-[var(--color-secondary)]">
                  GST 5% (CGST 2.5% + SGST 2.5%) · Enter on Rate saves &amp; next
                </p>
              </div>
              {editingEntry && onDelete && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  disabled={isSaving}
                  aria-label="Delete invoice"
                  data-testid="delete-sale-button"
                  className="p-2 rounded-full text-[var(--color-error)] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          <div className="h-px bg-[var(--color-outline-variant)] shrink-0" />

          {/* Scrollable entry fields */}
          <div className="flex-1 overflow-y-auto px-3.5 py-2.5 space-y-2.5">
            {/* Row 1: Date + Bill No */}
            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0">
                <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
                  Date
                </span>
                <input
                  type="date"
                  value={date}
                  data-testid="sale-date-input"
                  onChange={(e) => {
                    if (e.target.value) {
                      const nextDate = e.target.value;
                      setDate(nextDate);
                      if (!editingEntry && !isEditingBillNo) {
                        setBillNo(
                          suggestNextBillNo([], billPrefix || 'RS/26-27/', {
                            monthKey: nextDate.slice(0, 7),
                            fyExistingEntries,
                          }),
                        );
                      }
                      window.setTimeout(() => qtyRef.current?.focus(), 60);
                    }
                  }}
                  className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-2.5 text-[14px] text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
                />
              </label>

              {!isEditingBillNo ? (
                <div className="min-w-0 flex flex-col">
                  <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
                    Bill No (Auto)
                  </span>
                  <div
                    data-testid="sale-bill-no-auto-badge"
                    className="h-[46px] rounded-[10px] border border-[var(--color-outline-variant)] bg-[var(--color-surface-variant)]/65 pl-2.5 pr-1 flex items-center justify-between gap-1"
                  >
                    <span className="ledger-num text-[14px] font-semibold text-[var(--color-on-surface)] truncate">
                      {billNo}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsEditingBillNo(true)}
                      aria-label="Edit auto bill number"
                      data-testid="edit-bill-no-button"
                      className="p-1.5 rounded-lg text-[var(--color-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <label className="block min-w-0">
                  <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
                    Bill No
                  </span>
                  <input
                    type="text"
                    value={billNo}
                    maxLength={40}
                    placeholder="RS/26-27/188"
                    data-testid="sale-bill-no-input"
                    onChange={(e) => {
                      setBillNo(e.target.value.toUpperCase());
                      setFormError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        qtyRef.current?.focus();
                      }
                    }}
                    className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-2.5 text-[14px] uppercase ledger-num text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
                  />
                </label>
              )}
            </div>

            {/* Row 2: Qty + Rate */}
            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0">
                <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
                  Qty (Kg)
                </span>
                <div className="relative">
                  <input
                    ref={qtyRef}
                    type="text"
                    inputMode="decimal"
                    value={qtyText}
                    placeholder="26"
                    data-testid="sale-qty-input"
                    onChange={(e) => {
                      if (/^\d*\.?\d{0,3}$/.test(e.target.value)) {
                        setQtyText(e.target.value);
                        setFormError(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        rateRef.current?.focus();
                      }
                    }}
                    className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent pl-3 pr-9 text-[15px] ledger-num font-semibold text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[var(--color-on-surface-variant)] pointer-events-none">
                    Kg
                  </span>
                </div>
              </label>

              <label className="block min-w-0">
                <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
                  Rate (₹/Kg)
                </span>
                <input
                  ref={rateRef}
                  type="text"
                  inputMode="decimal"
                  value={rateText}
                  placeholder="200"
                  data-testid="sale-rate-input"
                  onChange={(e) => {
                    if (/^\d*\.?\d{0,2}$/.test(e.target.value)) {
                      setRateText(e.target.value);
                      setFormError(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isSaving) {
                      e.preventDefault();
                      submit(editingEntry === null);
                    }
                  }}
                  className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-3 text-[15px] ledger-num font-semibold text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
                />
              </label>
            </div>

            {/* Quick weight chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-[11px] text-[var(--color-on-surface-variant)] shrink-0">Kg:</span>
              {QUICK_WEIGHTS_KG.map((w) => {
                const selected = qtyText === w;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      setQtyText(w);
                      setFormError(null);
                      window.setTimeout(() => rateRef.current?.focus(), 40);
                    }}
                    className="h-8 px-2.5 rounded-[8px] border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: selected
                        ? 'var(--color-primary-container)'
                        : 'transparent',
                      borderColor: selected ? 'var(--color-primary)' : 'var(--color-outline)',
                      color: selected
                        ? 'var(--color-on-primary-container)'
                        : 'var(--color-on-surface)',
                    }}
                  >
                    {w} Kg
                  </button>
                );
              })}
            </div>

            {/* Quick rate chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-[11px] text-[var(--color-on-surface-variant)] shrink-0">₹:</span>
              {QUICK_RATES_INR.map((r) => {
                const selected = rateText === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRateText(r);
                      setFormError(null);
                    }}
                    className="h-8 px-2.5 rounded-[8px] border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: selected
                        ? 'var(--color-primary-container)'
                        : 'transparent',
                      borderColor: selected ? 'var(--color-primary)' : 'var(--color-outline)',
                      color: selected
                        ? 'var(--color-on-primary-container)'
                        : 'var(--color-on-surface)',
                    }}
                  >
                    ₹{r}
                  </button>
                );
              })}
            </div>

            {/* Compact live single-bill preview */}
            <div
              className="rounded-[10px] border px-2.5 py-2 flex items-center justify-between gap-2"
              style={{
                backgroundColor: 'var(--color-summary-strip)',
                borderColor: 'var(--color-summary-strip-border)',
              }}
            >
              <div className="min-w-0">
                <div className="ledger-num text-[13px] font-medium text-[var(--color-on-surface)]">
                  Taxable {formatInrSmart(preview.taxableAmount)}
                </div>
                <div className="text-[11px] text-[var(--color-secondary)]">
                  C {formatInrSmart(preview.cgstAmount, false)} + S{' '}
                  {formatInrSmart(preview.sgstAmount, false)}
                </div>
              </div>
              <div className="ledger-num text-[15px] font-bold text-[var(--color-primary)] shrink-0">
                TOTAL {formatInrSmart(preview.totalAmount)}
              </div>
            </div>

            {/* Optional buyer */}
            <label className="block">
              <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
                Party / Buyer (optional)
              </span>
              <input
                type="text"
                value={buyerName}
                maxLength={100}
                placeholder="Leave blank if cash / retail"
                data-testid="sale-buyer-input"
                onChange={(e) => setBuyerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-3 text-[14px] text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
              />
            </label>

            {formError && (
              <p className="text-[12px] font-medium text-[var(--color-error)]">{formError}</p>
            )}

            {/* Action buttons */}
            <div className="flex items-center gap-2 pt-0.5 pb-2.5">
              {!editingEntry ? (
                <button
                  type="button"
                  onClick={() => submit(true)}
                  disabled={isSaving}
                  data-testid="save-and-next-button"
                  className="flex-[1.1] h-[48px] rounded-[12px] border border-[var(--color-outline)] text-[14px] font-semibold text-[var(--color-primary)] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                >
                  Save &amp; Next
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onDismiss}
                  disabled={isSaving}
                  className="flex-1 h-[48px] rounded-[12px] border border-[var(--color-outline)] text-[14px] font-semibold text-[var(--color-primary)] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
              )}

              <button
                type="button"
                onClick={() => submit(false)}
                disabled={isSaving}
                data-testid="save-sale-button"
                className="flex-[1.2] h-[48px] rounded-[12px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[14px] font-semibold flex items-center justify-center hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : editingEntry ? (
                  'Update Invoice'
                ) : (
                  'Save Invoice'
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={showDeleteConfirm && editingEntry !== null && !!onDelete}
        title="Delete invoice?"
        body={
          editingEntry
            ? `Bill ${editingEntry.billNo} (${formatInr(editingEntry.totalAmount)}) will be removed permanently.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setShowDeleteConfirm(false);
          if (editingEntry && onDelete) onDelete(editingEntry);
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </>
  );
}
