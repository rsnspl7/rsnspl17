import { Pencil, Trash2 } from 'lucide-react';
import {
  formatDisplayDate,
  formatInrSmart,
  formatQty,
} from '../data/gstCalculator';
import type { ItcMonthRecord, SaleEntry } from '../data/models';

interface SalesCardListProps {
  entries: SaleEntry[];
  itcRecord: ItcMonthRecord | null;
  onEditRcm: () => void;
  onEditSale: (entry: SaleEntry) => void;
  onDeleteSale: (entry: SaleEntry) => void;
}

export function SalesCardList({
  entries,
  itcRecord,
  onEditRcm,
  onEditSale,
  onDeleteSale,
}: SalesCardListProps) {
  const rcmTaxable = itcRecord?.rcmTaxableAmount ?? 0;
  const rcmIgst = itcRecord?.rcmIgstAmount ?? 0;
  const rcmBill = itcRecord?.rcmBillNo?.trim() || 'RCM-GTA';

  return (
    <div className="space-y-2 pb-4">
      {/* Sl No 0 — RCM Freight (GTA) */}
      <div
        data-testid="rcm-card-0"
        onClick={onEditRcm}
        className="w-full rounded-[14px] border border-[var(--color-outline-variant)] bg-[var(--color-surface)] pl-3 pr-1.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:brightness-[0.98] transition-all"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="rounded-md bg-[var(--color-surface-variant)] px-2 py-0.5 ledger-num text-[14px] font-bold text-[var(--color-error)] shrink-0">
            #0
          </span>
          <div className="min-w-0">
            <div className="text-[16px] font-bold text-[var(--color-on-surface)] truncate">
              {rcmBill} · GTA Freight
            </div>
            <div className="ledger-num text-[13.5px] font-semibold text-[var(--color-on-surface-variant)] truncate">
              {rcmTaxable > 0 || rcmIgst > 0
                ? `Taxable ${formatInrSmart(rcmTaxable, false)} · IGST ${formatInrSmart(rcmIgst, false)}`
                : 'Tap to enter RCM taxable at top'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEditRcm();
          }}
          aria-label="Edit RCM taxable amount"
          className="p-2 rounded-lg text-[var(--color-on-surface-variant)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
        >
          <Pencil className="w-5 h-5" />
        </button>
      </div>

      {/* Sale cards 1..N */}
      {entries.map((entry, index) => (
        <div
          key={entry.id || `${entry.date}_${entry.billNo}`}
          data-testid={`sale-card-${index}`}
          onClick={() => onEditSale(entry)}
          className="w-full rounded-[14px] border border-[var(--color-outline-variant)] bg-[var(--color-surface)] pl-3 pr-1.5 pt-2.5 pb-3 cursor-pointer hover:brightness-[0.98] transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="rounded-md bg-[var(--color-primary-container)] text-[var(--color-on-primary-container)] px-2 py-0.5 ledger-num text-[14px] font-bold shrink-0">
                #{index + 1}
              </span>
              <div className="min-w-0">
                <div className="text-[18px] font-bold text-[var(--color-on-surface)] truncate">
                  {entry.billNo}
                </div>
                <div className="ledger-num text-[13.5px] text-[var(--color-on-surface-variant)]">
                  {formatDisplayDate(entry.date)}
                </div>
              </div>
            </div>
            <div className="flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => onEditSale(entry)}
                aria-label={`Edit ${entry.billNo}`}
                data-testid={`edit-sale-card-${index}`}
                className="p-2 rounded-lg text-[var(--color-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Pencil className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteSale(entry)}
                aria-label={`Delete ${entry.billNo}`}
                data-testid={`delete-sale-card-${index}`}
                className="p-2 rounded-lg text-[var(--color-error)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          </div>

          {entry.buyerName && (
            <div className="mt-1 text-[15px] text-[var(--color-on-surface-variant)] truncate pr-2">
              {entry.buyerName}
            </div>
          )}

          <div className="mt-2 pr-2 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="ledger-num text-[16px] font-semibold text-[var(--color-on-surface)]">
                {formatQty(entry.qtyKg)} Kg × {formatInrSmart(entry.rate)}
              </div>
              <div className="text-[13px] font-medium text-[var(--color-on-surface-variant)] truncate">
                Tax {formatInrSmart(entry.taxableAmount, false)} · C{' '}
                {formatInrSmart(entry.cgstAmount, false)} · S{' '}
                {formatInrSmart(entry.sgstAmount, false)}
              </div>
            </div>
            <div className="ledger-num text-[20px] font-bold text-[var(--color-primary)] shrink-0">
              {formatInrSmart(entry.totalAmount)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
