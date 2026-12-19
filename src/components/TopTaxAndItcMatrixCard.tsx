import { Check } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  calculateRcmIgst,
  formatInrSmart,
  formatQtyWithUnit,
  formatRateClean,
} from '../data/gstCalculator';
import type { ItcReconciliation, MonthSummary } from '../data/models';

interface TopTaxAndItcMatrixCardProps {
  monthKey: string;
  summary: MonthSummary;
  reconciliation: ItcReconciliation;
  rcmInputRef: RefObject<HTMLInputElement | null>;
  onSaveRcmTaxable: (taxable: number) => void;
  onSaveOpeningItc: (cgst: number, sgst: number, igst: number) => void;
  onSaveMonthItc: (cgst: number, sgst: number, igst: number) => void;
}

const VALID_DECIMAL = /^\d*\.?\d{0,2}$/;

function isValidDecimalInput(raw: string): boolean {
  return VALID_DECIMAL.test(raw) && raw.length <= 10;
}

function formatInputValue(value: number): string {
  return value === 0 ? '' : formatRateClean(value).replace(/,/g, '');
}

function fmtCompact(value: number): string {
  return value === 0 ? '0' : formatInrSmart(value, false);
}

const GRID_COLS = 'grid-cols-[1.15fr_0.88fr_0.88fr_0.88fr_1fr]';

export function TopTaxAndItcMatrixCard({
  monthKey,
  summary,
  reconciliation,
  rcmInputRef,
  onSaveRcmTaxable,
  onSaveOpeningItc,
  onSaveMonthItc,
}: TopTaxAndItcMatrixCardProps) {
  // --- RCM inline draft ---
  const savedRcmTaxable = reconciliation.rcmTaxable;
  const [rcmText, setRcmText] = useState(() => formatInputValue(savedRcmTaxable));
  useEffect(() => {
    setRcmText(formatInputValue(savedRcmTaxable));
  }, [monthKey, savedRcmTaxable]);

  const draftRcmTaxable = Number.parseFloat(rcmText.trim()) || 0;
  const rcmDirty = Math.abs(draftRcmTaxable - savedRcmTaxable) > 0.005;
  const displayRcmIgst = rcmDirty
    ? calculateRcmIgst(draftRcmTaxable, 5.0)
    : reconciliation.outputRcmIgst;

  function commitRcm() {
    if (rcmDirty) {
      onSaveRcmTaxable(Math.max(0, draftRcmTaxable));
    }
  }

  // --- Opening ITC inline draft ---
  const savedOpenC = reconciliation.openingCgst;
  const savedOpenS = reconciliation.openingSgst;
  const savedOpenI = reconciliation.openingIgst;
  const [openCText, setOpenCText] = useState(() => formatInputValue(savedOpenC));
  const [openSText, setOpenSText] = useState(() => formatInputValue(savedOpenS));
  const [openIText, setOpenIText] = useState(() => formatInputValue(savedOpenI));
  useEffect(() => {
    setOpenCText(formatInputValue(savedOpenC));
  }, [monthKey, savedOpenC]);
  useEffect(() => {
    setOpenSText(formatInputValue(savedOpenS));
  }, [monthKey, savedOpenS]);
  useEffect(() => {
    setOpenIText(formatInputValue(savedOpenI));
  }, [monthKey, savedOpenI]);

  const draftOpenC = Number.parseFloat(openCText.trim()) || 0;
  const draftOpenS = Number.parseFloat(openSText.trim()) || 0;
  const draftOpenI = Number.parseFloat(openIText.trim()) || 0;
  const openDirty =
    Math.abs(draftOpenC - savedOpenC) > 0.005 ||
    Math.abs(draftOpenS - savedOpenS) > 0.005 ||
    Math.abs(draftOpenI - savedOpenI) > 0.005;

  function commitOpening() {
    if (openDirty) {
      onSaveOpeningItc(
        Math.max(0, draftOpenC),
        Math.max(0, draftOpenS),
        Math.max(0, draftOpenI),
      );
    }
  }

  const openSRef = useRef<HTMLInputElement>(null);
  const openIRef = useRef<HTMLInputElement>(null);

  // --- ITC during month inline draft ---
  const savedMonthC = reconciliation.purchaseCgst;
  const savedMonthS = reconciliation.purchaseSgst;
  const savedMonthI = reconciliation.purchaseIgst;
  const [monthCText, setMonthCText] = useState(() => formatInputValue(savedMonthC));
  const [monthSText, setMonthSText] = useState(() => formatInputValue(savedMonthS));
  const [monthIText, setMonthIText] = useState(() => formatInputValue(savedMonthI));
  useEffect(() => {
    setMonthCText(formatInputValue(savedMonthC));
  }, [monthKey, savedMonthC]);
  useEffect(() => {
    setMonthSText(formatInputValue(savedMonthS));
  }, [monthKey, savedMonthS]);
  useEffect(() => {
    setMonthIText(formatInputValue(savedMonthI));
  }, [monthKey, savedMonthI]);

  const draftMonthC = Number.parseFloat(monthCText.trim()) || 0;
  const draftMonthS = Number.parseFloat(monthSText.trim()) || 0;
  const draftMonthI = Number.parseFloat(monthIText.trim()) || 0;
  const monthDirty =
    Math.abs(draftMonthC - savedMonthC) > 0.005 ||
    Math.abs(draftMonthS - savedMonthS) > 0.005 ||
    Math.abs(draftMonthI - savedMonthI) > 0.005;

  function commitMonth() {
    if (monthDirty) {
      onSaveMonthItc(
        Math.max(0, draftMonthC),
        Math.max(0, draftMonthS),
        Math.max(0, draftMonthI),
      );
    }
  }

  const monthSRef = useRef<HTMLInputElement>(null);
  const monthIRef = useRef<HTMLInputElement>(null);

  // Live sums
  const salesTotalTax =
    summary.totalCgst + summary.totalSgst + reconciliation.outputForwardIgst;
  const liveOutputCgst = reconciliation.outputForwardCgst;
  const liveOutputSgst = reconciliation.outputForwardSgst;
  const liveOutputIgst = reconciliation.outputForwardIgst + displayRcmIgst;
  const liveOutputTotal = liveOutputCgst + liveOutputSgst + liveOutputIgst;

  const liveOpenTotal = draftOpenC + draftOpenS + draftOpenI;
  const liveMonthTotal = draftMonthC + draftMonthS + draftMonthI;
  const liveTotalItcCgst = draftOpenC + draftMonthC;
  const liveTotalItcSgst = draftOpenS + draftMonthS;
  const liveTotalItcIgst = draftOpenI + draftMonthI + displayRcmIgst;
  const liveTotalItcAll = liveTotalItcCgst + liveTotalItcSgst + liveTotalItcIgst;

  return (
    <div
      data-testid="top-tax-itc-matrix-card"
      className="w-full rounded-[14px] overflow-hidden border"
      style={{
        backgroundColor: 'var(--matrix-surface)',
        borderColor: 'var(--matrix-border)',
      }}
    >
      {/* Top strip: Qty | Inv */}
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b"
        style={{
          backgroundColor: 'var(--matrix-header-bg)',
          borderColor: 'var(--matrix-border)',
        }}
      >
        <span
          className="ledger-num text-[14px] sm:text-[16px] font-bold"
          style={{ color: 'var(--matrix-text)' }}
        >
          Qty: {formatQtyWithUnit(summary.totalQtyKg)}
        </span>
        <span
          className="ledger-num text-[14px] sm:text-[16px] font-bold"
          style={{ color: 'var(--matrix-text)' }}
        >
          Inv: {summary.invoiceCount}
        </span>
      </div>

      {/* Column header row */}
      <MatrixStaticRow
        col1="Taxable"
        col2="CGST"
        col3="SGST"
        col4="IGST"
        col5="Total"
        bg="var(--matrix-header-bg)"
        col1Color="var(--matrix-text)"
        valueColor="var(--matrix-text)"
        col1Align="text-left"
        isHeader
      />

      {/* Sales output row */}
      <MatrixStaticRow
        col1={fmtCompact(summary.totalTaxable)}
        col2={fmtCompact(summary.totalCgst)}
        col3={fmtCompact(summary.totalSgst)}
        col4={reconciliation.outputForwardIgst > 0 ? fmtCompact(reconciliation.outputForwardIgst) : ''}
        col5={fmtCompact(salesTotalTax)}
        bg="var(--matrix-surface)"
        col1Color="var(--matrix-red)"
        valueColor="var(--matrix-red)"
        col1Align="text-right"
      />

      {/* Inline RCM taxable entry row */}
      <div
        className={`grid ${GRID_COLS} items-stretch border-b`}
        style={{
          backgroundColor: 'var(--matrix-surface)',
          borderColor: 'var(--matrix-border)',
        }}
      >
        <div className="p-1 flex items-center">
          <div
            className="w-full flex items-center gap-1 rounded-md border px-1.5 py-1 transition-colors"
            style={{
              borderColor: rcmDirty ? 'var(--matrix-red)' : 'var(--matrix-input-border)',
            }}
          >
            <span
              className="text-[10px] font-bold shrink-0 select-none"
              style={{ color: 'var(--matrix-muted)' }}
            >
              RCM
            </span>
            <input
              ref={rcmInputRef}
              type="text"
              inputMode="decimal"
              value={rcmText}
              placeholder="0"
              aria-label="RCM taxable freight amount"
              data-testid="rcm-taxable-inline-input"
              onChange={(e) => {
                if (isValidDecimalInput(e.target.value)) setRcmText(e.target.value);
              }}
              onBlur={commitRcm}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitRcm();
                  e.currentTarget.blur();
                }
              }}
              className="w-full min-w-0 bg-transparent text-right ledger-num font-bold text-[13px] sm:text-[16px] focus:outline-none"
              style={{ color: 'var(--matrix-red)' }}
            />
            {rcmDirty && (
              <MiniCheckButton
                label="Save RCM taxable amount"
                testId="save-rcm-inline-button"
                onClick={commitRcm}
              />
            )}
          </div>
        </div>
        <StaticCell text="" color="var(--matrix-red)" />
        <StaticCell text="" color="var(--matrix-red)" />
        <StaticCell
          text={displayRcmIgst > 0 ? fmtCompact(displayRcmIgst) : '0'}
          color="var(--matrix-red)"
        />
        <StaticCell
          text={displayRcmIgst > 0 ? fmtCompact(displayRcmIgst) : '0'}
          color="var(--matrix-red)"
        />
      </div>

      {/* TOTAL output tax row */}
      <MatrixStaticRow
        col1="TOTAL"
        col2={fmtCompact(liveOutputCgst)}
        col3={fmtCompact(liveOutputSgst)}
        col4={fmtCompact(liveOutputIgst)}
        col5={fmtCompact(liveOutputTotal)}
        bg="var(--matrix-header-bg)"
        col1Color="var(--matrix-red)"
        valueColor="var(--matrix-red)"
        col1Align="text-left"
        strongBorder
      />

      {/* Editable Row: Opening ITC */}
      <EditableItcRow
        label="Opening ITC"
        cgstText={openCText}
        sgstText={openSText}
        igstText={openIText}
        rowTotal={liveOpenTotal}
        onCgstChange={(v) => {
          if (isValidDecimalInput(v)) setOpenCText(v);
        }}
        onSgstChange={(v) => {
          if (isValidDecimalInput(v)) setOpenSText(v);
        }}
        onIgstChange={(v) => {
          if (isValidDecimalInput(v)) setOpenIText(v);
        }}
        sgstRef={openSRef}
        igstRef={openIRef}
        isDirty={openDirty}
        onCommit={commitOpening}
        cgstTestId="opening-itc-cgst-input"
        sgstTestId="opening-itc-sgst-input"
        igstTestId="opening-itc-igst-input"
        saveTestId="save-opening-itc-button"
      />

      {/* Editable Row: ITC during month */}
      <EditableItcRow
        label="ITC during month"
        cgstText={monthCText}
        sgstText={monthSText}
        igstText={monthIText}
        rowTotal={liveMonthTotal}
        onCgstChange={(v) => {
          if (isValidDecimalInput(v)) setMonthCText(v);
        }}
        onSgstChange={(v) => {
          if (isValidDecimalInput(v)) setMonthSText(v);
        }}
        onIgstChange={(v) => {
          if (isValidDecimalInput(v)) setMonthIText(v);
        }}
        sgstRef={monthSRef}
        igstRef={monthIRef}
        isDirty={monthDirty}
        onCommit={commitMonth}
        cgstTestId="month-itc-cgst-input"
        sgstTestId="month-itc-sgst-input"
        igstTestId="month-itc-igst-input"
        saveTestId="save-month-itc-button"
      />

      {/* + RCM ITC row */}
      <MatrixStaticRow
        col1="+ RCM ITC"
        col2=""
        col3=""
        col4={displayRcmIgst > 0 ? fmtCompact(displayRcmIgst) : ''}
        col5={displayRcmIgst > 0 ? fmtCompact(displayRcmIgst) : ''}
        bg="var(--matrix-surface)"
        col1Color="var(--matrix-muted)"
        valueColor="var(--matrix-green)"
        col1Align="text-left"
      />

      {/* TOTAL ITC row */}
      <MatrixStaticRow
        col1="TOTAL ITC"
        col2={fmtCompact(liveTotalItcCgst)}
        col3={fmtCompact(liveTotalItcSgst)}
        col4={fmtCompact(liveTotalItcIgst)}
        col5={fmtCompact(liveTotalItcAll)}
        bg="var(--matrix-header-bg)"
        col1Color="var(--matrix-green)"
        valueColor="var(--matrix-green)"
        col1Align="text-left"
        strongBorder
      />

      {/* Pay / CF row */}
      <div
        className={`grid ${GRID_COLS} items-stretch`}
        style={{ backgroundColor: 'var(--matrix-surface)' }}
      >
        <div
          className="px-2 py-2 flex items-center text-[12px] sm:text-[14px] font-bold truncate"
          style={{ color: 'var(--matrix-text)' }}
        >
          Pay / CF
        </div>
        <NetHeadCell
          cashPayable={reconciliation.cashForwardCgst}
          itcCf={reconciliation.closingItcCgst}
        />
        <NetHeadCell
          cashPayable={reconciliation.cashForwardSgst}
          itcCf={reconciliation.closingItcSgst}
        />
        <NetHeadCell
          cashPayable={reconciliation.cashForwardIgst + reconciliation.cashRcmIgst}
          itcCf={reconciliation.closingItcIgst}
        />
        <NetHeadCell
          cashPayable={reconciliation.totalCashPayable}
          itcCf={reconciliation.closingItcTotal}
        />
      </div>
    </div>
  );
}

function MatrixStaticRow({
  col1,
  col2,
  col3,
  col4,
  col5,
  bg,
  col1Color,
  valueColor,
  col1Align,
  isHeader = false,
  strongBorder = false,
}: {
  col1: string;
  col2: string;
  col3: string;
  col4: string;
  col5: string;
  bg: string;
  col1Color: string;
  valueColor: string;
  col1Align: string;
  isHeader?: boolean;
  strongBorder?: boolean;
}) {
  const fontClass = isHeader
    ? 'text-[12px] sm:text-[14px]'
    : 'text-[13px] sm:text-[16px]';
  return (
    <div
      className={`grid ${GRID_COLS} items-stretch ${strongBorder ? 'border-b-[1.5px]' : 'border-b'}`}
      style={{
        backgroundColor: bg,
        borderColor: 'var(--matrix-border)',
      }}
    >
      <div
        className={`px-2 py-1.5 ledger-num font-bold truncate ${fontClass} ${col1Align} flex items-center ${col1Align === 'text-right' ? 'justify-end' : 'justify-start'}`}
        style={{ color: col1Color }}
      >
        {col1}
      </div>
      <StaticCell text={col2} color={valueColor} isHeader={isHeader} />
      <StaticCell text={col3} color={valueColor} isHeader={isHeader} />
      <StaticCell text={col4} color={valueColor} isHeader={isHeader} />
      <StaticCell text={col5} color={valueColor} isHeader={isHeader} />
    </div>
  );
}

function StaticCell({
  text,
  color,
  isHeader = false,
}: {
  text: string;
  color: string;
  isHeader?: boolean;
}) {
  const fontClass = isHeader
    ? 'text-[12px] sm:text-[14px]'
    : 'text-[13px] sm:text-[16px]';
  return (
    <div
      className={`px-2 py-1.5 border-l flex items-center justify-end ledger-num font-bold truncate ${fontClass}`}
      style={{
        borderColor: 'var(--matrix-border)',
        color,
      }}
    >
      {text}
    </div>
  );
}

function EditableItcRow({
  label,
  cgstText,
  sgstText,
  igstText,
  rowTotal,
  onCgstChange,
  onSgstChange,
  onIgstChange,
  sgstRef,
  igstRef,
  isDirty,
  onCommit,
  cgstTestId,
  sgstTestId,
  igstTestId,
  saveTestId,
}: {
  label: string;
  cgstText: string;
  sgstText: string;
  igstText: string;
  rowTotal: number;
  onCgstChange: (v: string) => void;
  onSgstChange: (v: string) => void;
  onIgstChange: (v: string) => void;
  sgstRef: RefObject<HTMLInputElement | null>;
  igstRef: RefObject<HTMLInputElement | null>;
  isDirty: boolean;
  onCommit: () => void;
  cgstTestId: string;
  sgstTestId: string;
  igstTestId: string;
  saveTestId: string;
}) {
  return (
    <div
      className={`grid ${GRID_COLS} items-stretch border-b`}
      style={{
        backgroundColor: 'var(--matrix-surface)',
        borderColor: 'var(--matrix-border)',
      }}
    >
      <div className="px-2 py-1 flex items-center justify-between gap-1">
        <span
          className="text-[11.5px] sm:text-[14px] leading-tight font-bold"
          style={{ color: 'var(--matrix-text)' }}
        >
          {label}
        </span>
        {isDirty && (
          <MiniCheckButton label={`Save ${label}`} testId={saveTestId} onClick={onCommit} />
        )}
      </div>
      <InlineAmountInput
        value={cgstText}
        onChange={onCgstChange}
        onEnter={() => sgstRef.current?.focus()}
        onBlur={onCommit}
        ariaLabel={`${label} CGST`}
        testId={cgstTestId}
      />
      <InlineAmountInput
        inputRef={sgstRef}
        value={sgstText}
        onChange={onSgstChange}
        onEnter={() => igstRef.current?.focus()}
        onBlur={onCommit}
        ariaLabel={`${label} SGST`}
        testId={sgstTestId}
      />
      <InlineAmountInput
        inputRef={igstRef}
        value={igstText}
        onChange={onIgstChange}
        onEnter={(el) => {
          onCommit();
          el.blur();
        }}
        onBlur={onCommit}
        ariaLabel={`${label} IGST`}
        testId={igstTestId}
      />
      <StaticCell text={fmtCompact(rowTotal)} color="var(--matrix-green)" />
    </div>
  );
}

function InlineAmountInput({
  value,
  onChange,
  onEnter,
  onBlur,
  ariaLabel,
  testId,
  inputRef,
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter: (el: HTMLInputElement) => void;
  onBlur: () => void;
  ariaLabel: string;
  testId: string;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  return (
    <div
      className="p-1 border-l flex items-center"
      style={{ borderColor: 'var(--matrix-border)' }}
    >
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        value={value}
        placeholder="0"
        aria-label={ariaLabel}
        data-testid={testId}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onEnter(e.currentTarget);
        }}
        className="w-full min-w-0 rounded-md border px-1.5 py-1 bg-transparent text-right ledger-num font-bold text-[13px] sm:text-[16px] focus:outline-none focus:ring-1"
        style={{
          borderColor: 'var(--matrix-input-border)',
          color: 'var(--matrix-green)',
        }}
      />
    </div>
  );
}

function MiniCheckButton({
  label,
  testId,
  onClick,
}: {
  label: string;
  testId: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      aria-label={label}
      data-testid={testId}
      className="w-5 h-5 rounded flex items-center justify-center shrink-0 text-white cursor-pointer hover:opacity-90"
      style={{ backgroundColor: 'var(--matrix-green)' }}
    >
      <Check className="w-3.5 h-3.5" />
    </button>
  );
}

function NetHeadCell({
  cashPayable,
  itcCf,
}: {
  cashPayable: number;
  itcCf: number;
}) {
  return (
    <div
      className="px-2 py-1.5 border-l flex flex-col items-end justify-center ledger-num font-bold leading-tight"
      style={{ borderColor: 'var(--matrix-border)' }}
    >
      {cashPayable > 0 && itcCf > 0 ? (
        <>
          <span
            className="text-[11px] sm:text-[13.5px] truncate max-w-full"
            style={{ color: 'var(--matrix-red)' }}
          >
            {fmtCompact(cashPayable)}P
          </span>
          <span
            className="text-[11px] sm:text-[13.5px] truncate max-w-full"
            style={{ color: 'var(--matrix-green)' }}
          >
            {fmtCompact(itcCf)}CF
          </span>
        </>
      ) : cashPayable > 0 ? (
        <span
          className="text-[13px] sm:text-[16px] truncate max-w-full"
          style={{ color: 'var(--matrix-red)' }}
        >
          {fmtCompact(cashPayable)}P
        </span>
      ) : itcCf > 0 ? (
        <span
          className="text-[13px] sm:text-[16px] truncate max-w-full"
          style={{ color: 'var(--matrix-green)' }}
        >
          {fmtCompact(itcCf)}
        </span>
      ) : (
        <span
          className="text-[13px] sm:text-[16px]"
          style={{ color: 'var(--matrix-muted)' }}
        >
          0
        </span>
      )}
    </div>
  );
}
