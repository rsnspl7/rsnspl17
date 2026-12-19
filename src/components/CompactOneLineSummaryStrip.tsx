import { formatInrSmart, formatQtyWithUnit } from '../data/gstCalculator';
import type { MonthSummary } from '../data/models';

export function CompactOneLineSummaryStrip({ summary }: { summary: MonthSummary }) {
  return (
    <div
      data-testid="hero-summary-card"
      className="w-full rounded-[14px] px-2 py-2 flex items-center"
      style={{
        background: 'linear-gradient(to right, var(--color-hero-start), var(--color-hero-end))',
      }}
    >
      <KpiCell
        label="TAXABLE"
        value={formatInrSmart(summary.totalTaxable)}
        valueColor="var(--color-hero-text)"
        grow="flex-[1.22]"
      />
      <Divider />
      <KpiCell
        label="TOTAL GST"
        value={formatInrSmart(summary.totalGst)}
        valueColor="var(--color-hero-gold)"
        grow="flex-[1.1]"
      />
      <Divider />
      <KpiCell
        label="QTY"
        value={formatQtyWithUnit(summary.totalQtyKg)}
        valueColor="var(--color-hero-text)"
        grow="flex-[0.95]"
      />
      <Divider />
      <KpiCell
        label="INVOICES"
        value={String(summary.invoiceCount)}
        valueColor="var(--color-hero-gold)"
        grow="flex-[0.72]"
      />
    </div>
  );
}

function KpiCell({
  label,
  value,
  valueColor,
  grow,
}: {
  label: string;
  value: string;
  valueColor: string;
  grow: string;
}) {
  return (
    <div className={`${grow} min-w-0 px-1 flex flex-col items-center`}>
      <span
        className="text-[10px] sm:text-[11px] font-semibold tracking-[0.03em] truncate max-w-full"
        style={{ color: 'var(--color-hero-muted)' }}
      >
        {label}
      </span>
      <span
        className="ledger-num text-[14px] sm:text-[16px] font-bold truncate max-w-full"
        style={{ color: valueColor }}
      >
        {value}
      </span>
    </div>
  );
}

function Divider() {
  return <div className="w-px h-[26px] bg-white/20 shrink-0" />;
}
