import type {
  GstBreakdown,
  ItcMonthRecord,
  ItcReconciliation,
  MonthSummary,
  PurchaseItcEntry,
  SaleEntry,
} from './models';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const SHEET_MONTH_TITLES = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUNE',
  'JULY', 'AUG', 'SEPT', 'OCT', 'NOV', 'DEC',
];

/** Exact HALF_UP rounding matching java.math.RoundingMode.HALF_UP for non-negative values. */
export function roundHalfUp(value: number, decimals: number): number {
  const safe = Number.isFinite(value) ? value : 0;
  const factor = Math.pow(10, decimals);
  const scaled = Math.abs(safe) * factor + 1e-12;
  const rounded = Math.floor(scaled + 0.5) / factor;
  return safe < 0 ? -rounded : rounded;
}

/** Exact integer paise helper to prevent IEEE-754 float drift during ITC math. */
function toPaise(value: number): number {
  const safe = Math.max(0, Number.isFinite(value) ? value : 0);
  return Math.floor(safe * 100 + 0.5 + 1e-12);
}

function fromPaise(paise: number): number {
  return paise / 100;
}

export function calculateInvoice(qtyKg: number, rate: number): GstBreakdown {
  const qty = roundHalfUp(Math.max(0, qtyKg), 3);
  const cleanRate = roundHalfUp(Math.max(0, rate), 2);
  // Multiply in scaled integers: qty (x1000) * rate (x100) => x100000, divide by 1000 -> paise
  const qtyMillis = Math.floor(qty * 1000 + 0.5 + 1e-12);
  const ratePaise = Math.floor(cleanRate * 100 + 0.5 + 1e-12);
  const taxablePaise = Math.floor((qtyMillis * ratePaise) / 1000 + 0.5 + 1e-12);
  // 2.5% = 25 / 1000
  const cgstPaise = Math.floor((taxablePaise * 25) / 1000 + 0.5 + 1e-12);
  const sgstPaise = Math.floor((taxablePaise * 25) / 1000 + 0.5 + 1e-12);
  const totalGstPaise = cgstPaise + sgstPaise;
  const totalPaise = taxablePaise + totalGstPaise;

  return {
    qtyKg: qty,
    rate: cleanRate,
    taxableAmount: fromPaise(taxablePaise),
    cgstAmount: fromPaise(cgstPaise),
    sgstAmount: fromPaise(sgstPaise),
    totalGst: fromPaise(totalGstPaise),
    totalAmount: fromPaise(totalPaise),
  };
}

export function computeSummary(entries: SaleEntry[]): MonthSummary {
  let totalQtyMillis = 0;
  let totalTaxablePaise = 0;
  let totalCgstPaise = 0;
  let totalSgstPaise = 0;
  let totalAmountPaise = 0;

  for (const entry of entries) {
    totalQtyMillis += Math.floor(Math.max(0, entry.qtyKg) * 1000 + 0.5 + 1e-12);
    totalTaxablePaise += toPaise(entry.taxableAmount);
    totalCgstPaise += toPaise(entry.cgstAmount);
    totalSgstPaise += toPaise(entry.sgstAmount);
    totalAmountPaise += toPaise(entry.totalAmount);
  }

  return {
    invoiceCount: entries.length,
    totalQtyKg: totalQtyMillis / 1000,
    totalTaxable: fromPaise(totalTaxablePaise),
    totalCgst: fromPaise(totalCgstPaise),
    totalSgst: fromPaise(totalSgstPaise),
    totalGst: fromPaise(totalCgstPaise + totalSgstPaise),
    grandTotal: fromPaise(totalAmountPaise),
    firstBillNo: entries[0]?.billNo ?? '',
    lastBillNo: entries[entries.length - 1]?.billNo ?? '',
  };
}

export function formatInr(amount: number, includeSymbol = true): string {
  const rounded = roundHalfUp(amount, 2);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rounded);
  return includeSymbol ? `₹${formatted}` : formatted;
}

export function formatInrSmart(amount: number, includeSymbol = true): string {
  const rounded = roundHalfUp(amount, 2);
  const hasPaise = Math.abs(rounded - Math.trunc(rounded)) > 1e-9;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rounded);
  return includeSymbol ? `₹${formatted}` : formatted;
}

export function formatRateClean(rate: number): string {
  const rounded = roundHalfUp(rate, 2);
  const hasDecimals = Math.abs(rounded - Math.trunc(rounded)) > 1e-9;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rounded);
}

export function formatQty(qtyKg: number): string {
  const rounded = roundHalfUp(qtyKg, 3);
  const fixed = rounded.toFixed(3).replace(/\.?0+$/, '');
  const dotIdx = fixed.indexOf('.');
  const scale = dotIdx === -1 ? 0 : fixed.length - dotIdx - 1;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: scale,
    maximumFractionDigits: 3,
  }).format(rounded);
}

export function formatQtyWithUnit(qtyKg: number): string {
  return `${formatQty(qtyKg)} Kg`;
}

export function currentMonthKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function currentIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function defaultDateForMonth(monthKey: string): string {
  const today = currentIsoDate();
  return today.startsWith(monthKey) ? today : `${monthKey}-01`;
}

export function shiftMonth(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr ?? '', 10);
  const month = Number.parseInt(mStr ?? '', 10);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return currentMonthKey();
  }
  const d = new Date(year, month - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthTitle(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr ?? '', 10);
  const monthIdx = Number.parseInt(mStr ?? '', 10) - 1;
  if (!Number.isFinite(year) || !MONTH_NAMES[monthIdx]) return monthKey;
  return `${MONTH_NAMES[monthIdx]} ${year}`;
}

export function formatSheetHeaderTitle(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr ?? '', 10);
  const monthIdx = Number.parseInt(mStr ?? '', 10) - 1;
  if (!Number.isFinite(year) || !SHEET_MONTH_TITLES[monthIdx]) return `SALE FOR ${monthKey}`;
  return `SALE FOR THE ${SHEET_MONTH_TITLES[monthIdx]}- ${year}`;
}

export function formatMonthShortFileSlug(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr ?? '', 10);
  const monthIdx = Number.parseInt(mStr ?? '', 10) - 1;
  if (!Number.isFinite(year) || !SHORT_MONTH_NAMES[monthIdx]) return monthKey;
  return `${SHORT_MONTH_NAMES[monthIdx]}_${year}`;
}

export function formatFinancialYear(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr ?? '', 10);
  const month = Number.parseInt(mStr ?? '', 10);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return '';
  if (month >= 4) {
    return `FY ${year}-${String((year + 1) % 100).padStart(2, '0')}`;
  }
  return `FY ${year - 1}-${String(year % 100).padStart(2, '0')}`;
}

export function formatDisplayDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const day = Number.parseInt(parts[2], 10);
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  if (!Number.isFinite(day)) return isoDate;
  const shortMonth = SHORT_MONTH_NAMES[monthIdx] ?? parts[1];
  const shortYear = parts[0].slice(-2);
  return `${day}-${shortMonth}-${shortYear}`;
}

export function formatCompactDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const day = Number.parseInt(parts[2], 10);
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  if (!Number.isFinite(day)) return isoDate;
  const shortMonth = SHORT_MONTH_NAMES[monthIdx] ?? parts[1];
  return `${day}-${shortMonth}`;
}

export function formatCompactBillNo(billNo: string): string {
  const trimmed = billNo.trim();
  if (trimmed.length > 10 && trimmed.includes('/')) {
    const slashIdx = trimmed.lastIndexOf('/');
    const last = trimmed.slice(slashIdx + 1);
    const prefix = trimmed.slice(0, trimmed.indexOf('/')).slice(0, 2);
    return prefix ? `${prefix}/${last}` : last;
  }
  return trimmed;
}

export function calculateRcmIgst(taxableFreight: number, ratePercent = 5.0): number {
  const safe = Math.max(0, Number.isFinite(taxableFreight) ? taxableFreight : 0);
  return roundHalfUp((safe * ratePercent) / 100, 2);
}

/**
 * Indian GST ITC Reconciliation following Sections 49 / 49A / 49B,
 * Rule 88A optimal utilization order, and Section 9(3)/49(4) RCM cash rules.
 */
export function computeItcReconciliation(
  monthSummary: MonthSummary,
  itcRecord: ItcMonthRecord | null,
  purchases: PurchaseItcEntry[],
): ItcReconciliation {
  const openIgst = toPaise(itcRecord?.openingIgst ?? 0);
  const openCgst = toPaise(itcRecord?.openingCgst ?? 0);
  const openSgst = toPaise(itcRecord?.openingSgst ?? 0);
  const openTotal = openIgst + openCgst + openSgst;

  let pTaxable = 0;
  let pIgst = 0;
  let pCgst = 0;
  let pSgst = 0;
  for (const p of purchases) {
    pTaxable += toPaise(p.taxableValue);
    pIgst += toPaise(p.igstAmount);
    pCgst += toPaise(p.cgstAmount);
    pSgst += toPaise(p.sgstAmount);
  }
  const pTotal = pIgst + pCgst + pSgst;

  const rcmTaxable = toPaise(itcRecord?.rcmTaxableAmount ?? 0);
  const rcmIgst = toPaise(itcRecord?.rcmIgstAmount ?? 0);

  // RCM ITC is kept separate and NOT used against normal forward output tax liability.
  const normalItcIgst = openIgst + pIgst;
  const availCgst = openCgst + pCgst;
  const availSgst = openSgst + pSgst;
  const availIgst = normalItcIgst + rcmIgst;
  const availTotal = availIgst + availCgst + availSgst;

  const outFwdIgst = 0;
  const outFwdCgst = toPaise(monthSummary.totalCgst);
  const outFwdSgst = toPaise(monthSummary.totalSgst);
  const outTotalIgst = outFwdIgst + rcmIgst;
  const outTotalAll = outFwdCgst + outFwdSgst + outTotalIgst;

  let remItcIgst = normalItcIgst;
  let remOutIgst = outFwdIgst;
  let remOutCgst = outFwdCgst;
  let remOutSgst = outFwdSgst;

  // Step 1: Normal IGST ITC -> Forward IGST Output
  const igstOnIgst = Math.min(remItcIgst, remOutIgst);
  remItcIgst -= igstOnIgst;
  remOutIgst -= igstOnIgst;

  // Step 2: Optimal Rule 88A split of remaining normal IGST ITC
  const cgstShortfall = Math.max(0, remOutCgst - availCgst);
  const sgstShortfall = Math.max(0, remOutSgst - availSgst);

  const igstCoverCgstFirst = Math.min(remItcIgst, cgstShortfall);
  remItcIgst -= igstCoverCgstFirst;
  remOutCgst -= igstCoverCgstFirst;

  const igstCoverSgstFirst = Math.min(remItcIgst, sgstShortfall);
  remItcIgst -= igstCoverSgstFirst;
  remOutSgst -= igstCoverSgstFirst;

  const igstExtraCgst = Math.min(remItcIgst, remOutCgst);
  remItcIgst -= igstExtraCgst;
  remOutCgst -= igstExtraCgst;

  const igstExtraSgst = Math.min(remItcIgst, remOutSgst);
  remItcIgst -= igstExtraSgst;
  remOutSgst -= igstExtraSgst;

  const igstOnCgst = igstCoverCgstFirst + igstExtraCgst;
  const igstOnSgst = igstCoverSgstFirst + igstExtraSgst;

  // Step 3: CGST ITC -> CGST output, then remaining IGST output (never SGST)
  let remItcCgst = availCgst;
  const cgstOnCgst = Math.min(remItcCgst, remOutCgst);
  remItcCgst -= cgstOnCgst;
  remOutCgst -= cgstOnCgst;

  const cgstOnIgst = Math.min(remItcCgst, remOutIgst);
  remItcCgst -= cgstOnIgst;
  remOutIgst -= cgstOnIgst;

  // Step 4: SGST ITC -> SGST output, then remaining IGST output (never CGST)
  let remItcSgst = availSgst;
  const sgstOnSgst = Math.min(remItcSgst, remOutSgst);
  remItcSgst -= sgstOnSgst;
  remOutSgst -= sgstOnSgst;

  const sgstOnIgst = Math.min(remItcSgst, remOutIgst);
  remItcSgst -= sgstOnIgst;
  remOutIgst -= sgstOnIgst;

  // Untouched RCM ITC carries forward in IGST
  const closingIgstWithRcm = remItcIgst + rcmIgst;

  const cashFwdIgst = remOutIgst;
  const cashFwdCgst = remOutCgst;
  const cashFwdSgst = remOutSgst;
  const totalCashPayable = cashFwdIgst + cashFwdCgst + cashFwdSgst + rcmIgst;
  const closingTotal = closingIgstWithRcm + remItcCgst + remItcSgst;

  return {
    openingIgst: fromPaise(openIgst),
    openingCgst: fromPaise(openCgst),
    openingSgst: fromPaise(openSgst),
    openingTotal: fromPaise(openTotal),
    purchaseTaxable: fromPaise(pTaxable),
    purchaseIgst: fromPaise(pIgst),
    purchaseCgst: fromPaise(pCgst),
    purchaseSgst: fromPaise(pSgst),
    purchaseTotal: fromPaise(pTotal),
    rcmTaxable: fromPaise(rcmTaxable),
    rcmIgst: fromPaise(rcmIgst),
    rcmTotal: fromPaise(rcmIgst),
    totalItcIgst: fromPaise(availIgst),
    totalItcCgst: fromPaise(availCgst),
    totalItcSgst: fromPaise(availSgst),
    totalItcAll: fromPaise(availTotal),
    outputForwardIgst: fromPaise(outFwdIgst),
    outputForwardCgst: fromPaise(outFwdCgst),
    outputForwardSgst: fromPaise(outFwdSgst),
    outputRcmIgst: fromPaise(rcmIgst),
    outputTotalIgst: fromPaise(outTotalIgst),
    outputTotalAll: fromPaise(outTotalAll),
    igstUsedOnIgst: fromPaise(igstOnIgst),
    igstUsedOnCgst: fromPaise(igstOnCgst),
    igstUsedOnSgst: fromPaise(igstOnSgst),
    cgstUsedOnCgst: fromPaise(cgstOnCgst),
    cgstUsedOnIgst: fromPaise(cgstOnIgst),
    sgstUsedOnSgst: fromPaise(sgstOnSgst),
    sgstUsedOnIgst: fromPaise(sgstOnIgst),
    cashForwardIgst: fromPaise(cashFwdIgst),
    cashForwardCgst: fromPaise(cashFwdCgst),
    cashForwardSgst: fromPaise(cashFwdSgst),
    cashRcmIgst: fromPaise(rcmIgst),
    totalCashPayable: fromPaise(totalCashPayable),
    closingItcIgst: fromPaise(closingIgstWithRcm),
    closingItcCgst: fromPaise(remItcCgst),
    closingItcSgst: fromPaise(remItcSgst),
    closingItcTotal: fromPaise(closingTotal),
  };
}

const DEC_2026_PRIOR_BILL_MAX = 284; // Bills up to 284 were already used in Nov 2026
const FY_SEGMENT_REGEX = /\d{2}-\d{2}/;

export function getFinancialYearStartYear(monthKey: string): number | null {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr ?? '', 10);
  const month = Number.parseInt(mStr ?? '', 10);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return null;
  }
  return month >= 4 ? year : year - 1;
}

export function getFinancialYearShort(monthKey: string): string {
  const startYear = getFinancialYearStartYear(monthKey);
  if (startYear === null) return '';
  return `${String(startYear % 100).padStart(2, '0')}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

export function getFinancialYearMonths(monthKey: string): string[] {
  const startYear = getFinancialYearStartYear(monthKey);
  if (startYear === null) return [monthKey];
  const months: string[] = [];
  for (let m = 4; m <= 12; m++) {
    months.push(`${startYear}-${String(m).padStart(2, '0')}`);
  }
  for (let m = 1; m <= 3; m++) {
    months.push(`${startYear + 1}-${String(m).padStart(2, '0')}`);
  }
  return months;
}

export function formatBillPrefixForMonth(basePrefix: string, monthKey: string): string {
  const fyShort = getFinancialYearShort(monthKey);
  const trimmed = basePrefix.trim();
  if (!trimmed) {
    return fyShort ? `RS/${fyShort}/` : 'RS/26-27/';
  }
  if (fyShort && FY_SEGMENT_REGEX.test(trimmed)) {
    return trimmed.replace(FY_SEGMENT_REGEX, fyShort);
  }
  return trimmed;
}

export function suggestNextBillNo(
  existingEntries: Pick<SaleEntry, 'billNo'>[],
  prefix: string,
  options?: {
    monthKey?: string;
    fyExistingEntries?: Pick<SaleEntry, 'billNo'>[];
  },
): string {
  const monthKey = options?.monthKey;
  const effectivePrefix = monthKey
    ? formatBillPrefixForMonth(prefix, monthKey)
    : prefix.trim()
      ? prefix
      : 'RS/26-27/';
  const targetFyShort = monthKey ? getFinancialYearShort(monthKey) : '';

  const allCandidates = options?.fyExistingEntries
    ? [...options.fyExistingEntries, ...existingEntries]
    : existingEntries;

  let maxNum = 0;
  let padWidth = 3;
  let detectedPrefix = effectivePrefix;
  const trailingDigits = /^(.*?)(\d+)$/;

  for (const entry of allCandidates) {
    const match = trailingDigits.exec(entry.billNo.trim());
    if (!match) continue;
    const pfx = match[1];
    const digits = match[2];
    const num = Number.parseInt(digits, 10);
    if (!Number.isFinite(num)) continue;

    // When suggesting for a specific month/FY, ignore bills belonging to a different FY series
    if (targetFyShort) {
      const entryFyMatch = FY_SEGMENT_REGEX.exec(pfx);
      if (entryFyMatch && entryFyMatch[0] !== targetFyShort) {
        continue;
      }
      if (!entryFyMatch && options?.fyExistingEntries) {
        // Skip unrelated prefix formats without FY markers if we're strictly scoping by FY
        continue;
      }
    }

    if (num >= maxNum) {
      maxNum = num;
      padWidth = Math.min(6, Math.max(1, digits.length));
      if (pfx.length > 0 && !targetFyShort) {
        detectedPrefix = pfx;
      } else if (pfx.length > 0 && pfx === effectivePrefix) {
        detectedPrefix = pfx;
      }
    }
  }

  // Starting Dec 2026 in FY 2026-27, bills up to 284 were already used in Nov 2026
  if (monthKey && targetFyShort === '26-27' && monthKey >= '2026-12' && maxNum < DEC_2026_PRIOR_BILL_MAX) {
    maxNum = DEC_2026_PRIOR_BILL_MAX;
    padWidth = Math.max(padWidth, 3);
    detectedPrefix = effectivePrefix;
  }

  const nextNum = maxNum + 1;
  return `${detectedPrefix}${String(nextNum).padStart(padWidth, '0')}`;
}
