import { Pencil, Trash2 } from 'lucide-react';
import {
  formatCompactBillNo,
  formatCompactDate,
  formatInr,
  formatInrSmart,
  formatQty,
  formatRateClean,
} from '../data/gstCalculator';
import type { ItcMonthRecord, SaleEntry } from '../data/models';

interface RegisterTableProps {
  entries: SaleEntry[];
  itcRecord: ItcMonthRecord | null;
  onEditRcm: () => void;
  onEditSale: (entry: SaleEntry) => void;
  onDeleteSale: (entry: SaleEntry) => void;
}

export function RegisterTable({
  entries,
  itcRecord,
  onEditRcm,
  onEditSale,
  onDeleteSale,
}: RegisterTableProps) {
  const rcmTaxable = itcRecord?.rcmTaxableAmount ?? 0;
  const rcmIgst = itcRecord?.rcmIgstAmount ?? 0;
  const rcmDate = itcRecord?.rcmDate ?? '';
  const rcmBill = itcRecord?.rcmBillNo?.trim() || 'RCM';
  const rcmTotal = rcmTaxable + rcmIgst;

  return (
    <div
      data-testid="sales-register-table"
      className="w-full rounded-[14px] border overflow-hidden"
      style={{
        borderColor: 'var(--matrix-border)',
        backgroundColor: 'var(--sheet-row-even)',
      }}
    >
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[780px] border-collapse">
          <thead>
            <tr
              className="text-[11px] sm:text-[13px] font-bold border-b"
              style={{
                backgroundColor: 'var(--matrix-header-bg)',
                color: 'var(--matrix-text)',
                borderColor: 'var(--matrix-border)',
              }}
            >
              <th className="py-2.5 px-2 text-center w-[48px]">SL</th>
              <th
                className="py-2.5 px-2 text-center border-l w-[88px]"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                DATE
              </th>
              <th
                className="py-2.5 px-2 text-left border-l w-[124px]"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                INV NO
              </th>
              <th
                className="py-2.5 px-2 text-right border-l w-[76px]"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                QTY
              </th>
              <th
                className="py-2.5 px-2 text-right border-l w-[76px]"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                RATE
              </th>
              <th
                className="py-2.5 px-2 text-right border-l w-[104px]"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                TAXABLE
              </th>
              <th
                className="py-2.5 px-2 text-right border-l w-[86px] leading-tight"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                CGST
                <br />
                2.5%
              </th>
              <th
                className="py-2.5 px-2 text-right border-l w-[86px] leading-tight"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                SGST
                <br />
                2.5%
              </th>
              <th
                className="py-2.5 px-2 text-right border-l w-[88px] leading-tight"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                OUTPUT
                <br />
                IGST
              </th>
              <th
                className="py-2.5 px-2 text-right border-l w-[108px]"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                TOTAL
              </th>
              <th
                className="py-2.5 px-2 text-center border-l w-[86px] leading-tight"
                style={{ borderColor: 'var(--matrix-border)' }}
              >
                EDIT /
                <br />
                DEL
              </th>
            </tr>
          </thead>
          <tbody>
            {/* Sl No 0 — RCM Freight (GTA) */}
            <tr
              data-testid="rcm-row-0"
              onClick={onEditRcm}
              className="border-b cursor-pointer hover:brightness-95 transition-all text-[14px] sm:text-[16px]"
              style={{
                backgroundColor: 'var(--sheet-row-odd)',
                borderColor: 'var(--matrix-border)',
              }}
            >
              <td
                className="py-3 px-2 text-center ledger-num font-bold"
                style={{ color: 'var(--matrix-red)' }}
              >
                0
              </td>
              <td
                className="py-3 px-2 text-center border-l ledger-num font-bold whitespace-nowrap"
                style={{
                  borderColor: 'var(--matrix-border)',
                  color: 'var(--matrix-red)',
                }}
              >
                {rcmDate ? formatCompactDate(rcmDate) : 'RCM'}
              </td>
              <td
                className="py-3 px-2 text-left border-l font-bold truncate max-w-[140px]"
                style={{
                  borderColor: 'var(--matrix-border)',
                  color: 'var(--matrix-red)',
                }}
              >
                {rcmTaxable > 0 || rcmIgst > 0 ? rcmBill : 'GTA'}
              </td>
              <td
                className="py-3 px-2 text-right border-l ledger-num font-semibold"
                style={{
                  borderColor: 'var(--matrix-border)',
                  color: 'var(--matrix-muted)',
                }}
              >
                GTA
              </td>
              <td
                className="py-3 px-2 text-right border-l ledger-num font-semibold"
                style={{
                  borderColor: 'var(--matrix-border)',
                  color: 'var(--matrix-muted)',
                }}
              >
                5%
              </td>
              <td
                className="py-3 px-2 text-right border-l ledger-num font-bold"
                style={{
                  borderColor: 'var(--matrix-border)',
                  color: 'var(--matrix-red)',
                }}
              >
                {rcmTaxable > 0 ? formatInrSmart(rcmTaxable, false) : 'Enter'}
              </td>
              <td
                className="py-3 px-2 text-right border-l ledger-num"
                style={{
                  borderColor: 'var(--matrix-border)',
                  color: 'var(--matrix-muted)',
                }}
              >
                —
              </td>
              <td
                className="py-3 px-2 text-right border-l ledger-num"
                style={{
                  borderColor: 'var(--matrix-border)',
                  color: 'var(--matrix-muted)',
                }}
              >
                —
              </td>
              <td
                className="py-3 px-2 text-right border-l ledger-num font-bold"
                style={{
                  borderColor: 'var(--matrix-border)',
                  color: 'var(--matrix-red)',
                }}
              >
                {rcmIgst > 0 ? formatInrSmart(rcmIgst, false) : '0'}
              </td>
              <td
                className="py-3 px-2 text-right border-l ledger-num font-bold"
                style={{
                  borderColor: 'var(--matrix-border)',
                  color: 'var(--matrix-text)',
                }}
              >
                {formatInrSmart(rcmTotal, false)}
              </td>
              <td
                className="py-2 px-2 text-center border-l"
                style={{ borderColor: 'var(--matrix-border)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={onEditRcm}
                  aria-label="Edit RCM taxable amount"
                  data-testid="edit-rcm-row-0"
                  className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Pencil className="w-[18px] h-[18px]" style={{ color: 'var(--matrix-muted)' }} />
                </button>
              </td>
            </tr>

            {/* Data rows 1..N */}
            {entries.map((entry, index) => (
              <tr
                key={entry.id || `${entry.date}_${entry.billNo}`}
                data-testid={`sale-row-${index}`}
                onClick={() => onEditSale(entry)}
                className="border-b last:border-b-0 cursor-pointer hover:brightness-95 transition-all text-[14px] sm:text-[16px]"
                style={{
                  backgroundColor:
                    index % 2 === 1 ? 'var(--sheet-row-odd)' : 'var(--sheet-row-even)',
                  borderColor: 'var(--matrix-border)',
                }}
              >
                <td
                  className="py-3 px-2 text-center ledger-num font-bold"
                  style={{ color: 'var(--matrix-muted)' }}
                >
                  {index + 1}
                </td>
                <td
                  className="py-3 px-2 text-center border-l ledger-num font-semibold whitespace-nowrap"
                  style={{
                    borderColor: 'var(--matrix-border)',
                    color: 'var(--matrix-text)',
                  }}
                >
                  {formatCompactDate(entry.date)}
                </td>
                <td
                  title={entry.buyerName ? `${entry.billNo} — ${entry.buyerName}` : entry.billNo}
                  className="py-3 px-2 text-left border-l font-bold whitespace-nowrap"
                  style={{
                    borderColor: 'var(--matrix-border)',
                    color: 'var(--matrix-text)',
                  }}
                >
                  <div>{formatCompactBillNo(entry.billNo)}</div>
                  {entry.buyerName && (
                    <div
                      className="text-[11px] font-normal truncate max-w-[140px]"
                      style={{ color: 'var(--matrix-muted)' }}
                    >
                      {entry.buyerName}
                    </div>
                  )}
                </td>
                <td
                  className="py-3 px-2 text-right border-l ledger-num font-bold"
                  style={{
                    borderColor: 'var(--matrix-border)',
                    color: 'var(--matrix-text)',
                  }}
                >
                  {formatQty(entry.qtyKg)}
                </td>
                <td
                  className="py-3 px-2 text-right border-l ledger-num font-semibold"
                  style={{
                    borderColor: 'var(--matrix-border)',
                    color: 'var(--matrix-text)',
                  }}
                >
                  {formatRateClean(entry.rate)}
                </td>
                <td
                  className="py-3 px-2 text-right border-l ledger-num font-bold"
                  style={{
                    borderColor: 'var(--matrix-border)',
                    color: 'var(--sheet-accent)',
                  }}
                >
                  {formatInrSmart(entry.taxableAmount, false)}
                </td>
                <td
                  className="py-3 px-2 text-right border-l ledger-num font-bold"
                  style={{
                    borderColor: 'var(--matrix-border)',
                    color: 'var(--matrix-text)',
                  }}
                >
                  {formatInrSmart(entry.cgstAmount, false)}
                </td>
                <td
                  className="py-3 px-2 text-right border-l ledger-num font-bold"
                  style={{
                    borderColor: 'var(--matrix-border)',
                    color: 'var(--matrix-text)',
                  }}
                >
                  {formatInrSmart(entry.sgstAmount, false)}
                </td>
                <td
                  className="py-3 px-2 text-right border-l ledger-num"
                  style={{
                    borderColor: 'var(--matrix-border)',
                    color: 'var(--matrix-muted)',
                  }}
                >
                  —
                </td>
                <td
                  className="py-3 px-2 text-right border-l ledger-num font-bold"
                  style={{
                    borderColor: 'var(--matrix-border)',
                    color: 'var(--sheet-accent)',
                  }}
                >
                  {formatInr(entry.totalAmount, false)}
                </td>
                <td
                  className="py-2 px-1 text-center border-l"
                  style={{ borderColor: 'var(--matrix-border)' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => onEditSale(entry)}
                      aria-label={`Edit ${entry.billNo}`}
                      data-testid={`edit-sale-row-${index}`}
                      className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Pencil
                        className="w-[18px] h-[18px]"
                        style={{ color: 'var(--sheet-accent)' }}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSale(entry)}
                      aria-label={`Delete ${entry.billNo}`}
                      data-testid={`delete-sale-row-${index}`}
                      className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Trash2
                        className="w-[18px] h-[18px]"
                        style={{ color: 'var(--color-error)' }}
                      />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
