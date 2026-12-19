import { zipSync, strToU8 } from 'fflate';
import {
  formatDisplayDate,
  formatFinancialYear,
  formatMonthShortFileSlug,
  formatMonthTitle,
  formatQty,
  formatSheetHeaderTitle,
  computeItcReconciliation,
  computeSummary,
  roundHalfUp,
} from '../data/gstCalculator';
import type {
  ItcMonthRecord,
  ItcReconciliation,
  MonthSummary,
  PurchaseItcEntry,
  SaleEntry,
  SellerProfile,
} from '../data/models';

export const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const CSV_MIME_TYPE = 'text/csv';

export function buildFileName(
  monthKey: string,
  businessName: string,
  extension: string,
): string {
  const slug =
    (businessName.trim() || 'Rajesh Store')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'Rajesh_Store';
  const monthSlug = formatMonthShortFileSlug(monthKey);
  return `${slug}_GST_Sales_${monthSlug}.${extension}`;
}

export function buildXlsxBytes(
  monthKey: string,
  entries: SaleEntry[],
  profile: SellerProfile | null,
  itcRecord: ItcMonthRecord | null = null,
  purchases: PurchaseItcEntry[] = [],
): Uint8Array {
  const summary = computeSummary(entries);
  const reconciliation = computeItcReconciliation(summary, itcRecord, purchases);

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(contentTypesXml()),
    '_rels/.rels': strToU8(rootRelsXml()),
    'xl/workbook.xml': strToU8(workbookXml()),
    'xl/_rels/workbook.xml.rels': strToU8(workbookRelsXml()),
    'xl/styles.xml': strToU8(stylesXml()),
    'xl/worksheets/sheet1.xml': strToU8(
      salesRegisterSheetXml(monthKey, entries, summary, profile, itcRecord),
    ),
    'xl/worksheets/sheet2.xml': strToU8(
      gstSummarySheetXml(monthKey, entries, summary, profile, reconciliation, purchases.length),
    ),
    'xl/worksheets/sheet3.xml': strToU8(
      purchasesSheetXml(monthKey, purchases, reconciliation, profile),
    ),
  };

  return zipSync(files, { level: 6 });
}

export function downloadXlsx(
  monthKey: string,
  entries: SaleEntry[],
  profile: SellerProfile | null,
  itcRecord: ItcMonthRecord | null = null,
  purchases: PurchaseItcEntry[] = [],
): string {
  const bytes = buildXlsxBytes(monthKey, entries, profile, itcRecord, purchases);
  const fileName = buildFileName(monthKey, profile?.businessName ?? '', 'xlsx');
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: XLSX_MIME_TYPE,
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

export function buildCsvString(
  monthKey: string,
  entries: SaleEntry[],
  profile: SellerProfile | null,
): string {
  const summary = computeSummary(entries);
  const hsn = profile?.hsnCode?.trim() || '0902';
  const seller = profile?.businessName?.trim() || 'Rajesh Store';
  const gstin = profile?.gstin?.trim() || '';
  const lines: string[] = [];
  lines.push(
    `${csvCell(formatSheetHeaderTitle(monthKey))},${csvCell(seller)},${csvCell(gstin ? `GSTIN: ${gstin}` : '')},${csvCell(`HSN ${hsn}`)}`,
  );
  lines.push(
    `TOTAL SUMMARY,,Invoices: ${summary.invoiceCount},${fmtNum(summary.totalQtyKg, 3)} Kg,,${fmtNum(summary.totalTaxable, 2)},0.00,${fmtNum(summary.totalCgst, 2)},${fmtNum(summary.totalSgst, 2)},${fmtNum(summary.grandTotal, 2)},Total GST: ${fmtNum(summary.totalGst, 2)}`,
  );
  lines.push(
    `SL NO,DATE,BILL NO,QTY,RATE,Taxable value,OUTPUT IGST,cgst @ 2.5%,SGST 2.5%,TOTAL,HSN ${hsn} / Party`,
  );
  entries.forEach((e, idx) => {
    lines.push(
      [
        String(idx + 1),
        csvCell(formatDisplayDate(e.date)),
        csvCell(e.billNo),
        `${formatQty(e.qtyKg)} Kg`,
        fmtNum(e.rate, 2),
        fmtNum(e.taxableAmount, 2),
        '0.00',
        fmtNum(e.cgstAmount, 2),
        fmtNum(e.sgstAmount, 2),
        fmtNum(e.totalAmount, 2),
        csvCell(e.buyerName.trim() || hsn),
      ].join(','),
    );
  });
  return '\uFEFF' + lines.join('\r\n');
}

function salesRegisterSheetXml(
  monthKey: string,
  entries: SaleEntry[],
  summary: MonthSummary,
  profile: SellerProfile | null,
  itcRecord: ItcMonthRecord | null,
): string {
  const sheetTitle = formatSheetHeaderTitle(monthKey);
  const fy = formatFinancialYear(monthKey);
  const seller = profile?.businessName?.trim() || 'Rajesh Store';
  const hsn = profile?.hsnCode?.trim() || '0902';
  const gstinPart = profile?.gstin?.trim() ? ` · GSTIN: ${profile.gstin.trim()}` : '';
  const addrPart = profile?.address?.trim() ? ` · ${profile.address.trim()}` : '';

  const headerRow = 7;
  const rcmRow = 8;
  const firstDataRow = 9;
  const lastDataRow = Math.max(firstDataRow, firstDataRow + entries.length - 1);
  const bottomTotalRow = firstDataRow + entries.length;

  const rcmDate = itcRecord?.rcmDate?.trim()
    ? formatDisplayDate(itcRecord.rcmDate)
    : 'RCM';
  const rcmBill = itcRecord?.rcmBillNo?.trim() || 'RCM-GTA';
  const rcmSupplier = itcRecord?.rcmSupplierName?.trim() || 'GTA Freight (RCM 5%)';
  const rcmTaxable = itcRecord?.rcmTaxableAmount ?? 0;
  const rcmIgst = itcRecord?.rcmIgstAmount ?? 0;
  const rcmTotal = rcmTaxable + rcmIgst;

  const parts: string[] = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`);
  parts.push(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`);
  parts.push(`<sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="7" topLeftCell="A8" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`);
  parts.push(`<cols>`);
  parts.push(`<col min="1" max="1" width="7" customWidth="1"/>`);
  parts.push(`<col min="2" max="2" width="12" customWidth="1"/>`);
  parts.push(`<col min="3" max="3" width="17" customWidth="1"/>`);
  parts.push(`<col min="4" max="4" width="12" customWidth="1"/>`);
  parts.push(`<col min="5" max="5" width="11" customWidth="1"/>`);
  parts.push(`<col min="6" max="6" width="16" customWidth="1"/>`);
  parts.push(`<col min="7" max="7" width="14" customWidth="1"/>`);
  parts.push(`<col min="8" max="8" width="14" customWidth="1"/>`);
  parts.push(`<col min="9" max="9" width="14" customWidth="1"/>`);
  parts.push(`<col min="10" max="10" width="16" customWidth="1"/>`);
  parts.push(`<col min="11" max="11" width="22" customWidth="1"/>`);
  parts.push(`</cols>`);
  parts.push(`<sheetData>`);

  const allCols = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
  parts.push(`<row r="1" ht="28" customHeight="1">`);
  parts.push(inlineStrCell('A1', sheetTitle, 1));
  for (const col of allCols) parts.push(inlineStrCell(`${col}1`, '', 1));
  parts.push(`</row>`);

  parts.push(`<row r="2" ht="18" customHeight="1">`);
  parts.push(
    inlineStrCell(
      'A2',
      `${seller} · ${fy} · HSN ${hsn} · GST 5% (CGST 2.5% + SGST 2.5%) · Sl 0 = RCM Freight GTA${gstinPart}${addrPart}`,
      2,
    ),
  );
  for (const col of allCols) parts.push(inlineStrCell(`${col}2`, '', 2));
  parts.push(`</row>`);

  parts.push(`<row r="3" ht="8" customHeight="1"/>`);

  parts.push(`<row r="4" ht="19" customHeight="1">`);
  parts.push(inlineStrCell('A4', 'SUM', 18));
  parts.push(inlineStrCell('B4', 'Invoices', 18));
  parts.push(inlineStrCell('C4', 'Sales GST (5%)', 18));
  parts.push(inlineStrCell('D4', 'Total Qty', 18));
  parts.push(inlineStrCell('E4', 'Avg Rate', 18));
  parts.push(inlineStrCell('F4', 'Taxable Sum', 18));
  parts.push(inlineStrCell('G4', 'RCM IGST', 18));
  parts.push(inlineStrCell('H4', 'CGST 2.5%', 18));
  parts.push(inlineStrCell('I4', 'SGST 2.5%', 18));
  parts.push(inlineStrCell('J4', 'Grand Total', 18));
  parts.push(inlineStrCell('K4', 'HSN Code', 18));
  parts.push(`</row>`);

  const hasEntries = entries.length > 0;
  const avgRate =
    summary.totalQtyKg > 0 ? roundHalfUp(summary.totalTaxable / summary.totalQtyKg, 2) : 0;

  parts.push(`<row r="5" ht="24" customHeight="1">`);
  parts.push(inlineStrCell('A5', 'TOP', 3));
  if (hasEntries) {
    parts.push(formulaCell('B5', `COUNTA(C${firstDataRow}:C${lastDataRow})`, summary.invoiceCount, 4));
    parts.push(formulaCell('C5', 'H5+I5', summary.totalGst, 6));
    parts.push(formulaCell('D5', `SUM(D${firstDataRow}:D${lastDataRow})`, summary.totalQtyKg, 5));
    parts.push(formulaCell('E5', 'IF(D5>0,ROUND(F5/D5,2),0)', avgRate, 6));
    parts.push(formulaCell('F5', `SUM(F${firstDataRow}:F${lastDataRow})`, summary.totalTaxable, 6));
    parts.push(formulaCell('G5', `G${rcmRow}`, rcmIgst, 6));
    parts.push(formulaCell('H5', `SUM(H${firstDataRow}:H${lastDataRow})`, summary.totalCgst, 6));
    parts.push(formulaCell('I5', `SUM(I${firstDataRow}:I${lastDataRow})`, summary.totalSgst, 6));
    parts.push(formulaCell('J5', `SUM(J${firstDataRow}:J${lastDataRow})`, summary.grandTotal, 19));
  } else {
    parts.push(numCell('B5', 0, 4));
    parts.push(numCell('C5', 0, 6));
    parts.push(numCell('D5', 0, 5));
    parts.push(numCell('E5', 0, 6));
    parts.push(numCell('F5', 0, 6));
    parts.push(formulaCell('G5', `G${rcmRow}`, rcmIgst, 6));
    parts.push(numCell('H5', 0, 6));
    parts.push(numCell('I5', 0, 6));
    parts.push(numCell('J5', 0, 19));
  }
  parts.push(inlineStrCell('K5', `HSN ${hsn}`, 3));
  parts.push(`</row>`);

  parts.push(`<row r="6" ht="10" customHeight="1"/>`);

  parts.push(`<row r="${headerRow}" ht="26" customHeight="1">`);
  parts.push(inlineStrCell(`A${headerRow}`, 'SL NO', 7));
  parts.push(inlineStrCell(`B${headerRow}`, 'DATE', 7));
  parts.push(inlineStrCell(`C${headerRow}`, 'BILL NO', 7));
  parts.push(inlineStrCell(`D${headerRow}`, 'QTY', 7));
  parts.push(inlineStrCell(`E${headerRow}`, 'RATE', 7));
  parts.push(inlineStrCell(`F${headerRow}`, 'Taxable value', 7));
  parts.push(inlineStrCell(`G${headerRow}`, 'OUTPUT IGST', 27));
  parts.push(inlineStrCell(`H${headerRow}`, 'cgst @ 2.5%', 20));
  parts.push(inlineStrCell(`I${headerRow}`, 'SGST 2.5%', 20));
  parts.push(inlineStrCell(`J${headerRow}`, 'TOTAL', 7));
  parts.push(inlineStrCell(`K${headerRow}`, `hsn ${hsn}`, 7));
  parts.push(`</row>`);

  // Row 8: Sl No 0 — RCM Freight (GTA)
  parts.push(`<row r="${rcmRow}" ht="22" customHeight="1">`);
  parts.push(numCell(`A${rcmRow}`, 0, 28));
  parts.push(inlineStrCell(`B${rcmRow}`, rcmDate, 28));
  parts.push(inlineStrCell(`C${rcmRow}`, rcmBill, 29));
  parts.push(inlineStrCell(`D${rcmRow}`, 'GTA', 28));
  parts.push(inlineStrCell(`E${rcmRow}`, '5% RCM', 28));
  parts.push(numCell(`F${rcmRow}`, rcmTaxable, 30));
  parts.push(numCell(`G${rcmRow}`, rcmIgst, 30));
  parts.push(numCell(`H${rcmRow}`, 0, 30));
  parts.push(numCell(`I${rcmRow}`, 0, 30));
  parts.push(
    formulaCell(
      `J${rcmRow}`,
      `ROUND(F${rcmRow}+G${rcmRow}+H${rcmRow}+I${rcmRow},2)`,
      rcmTotal,
      30,
    ),
  );
  parts.push(inlineStrCell(`K${rcmRow}`, `${rcmSupplier} (Cash)`, 29));
  parts.push(`</row>`);

  entries.forEach((entry, idx) => {
    const r = firstDataRow + idx;
    const isOdd = idx % 2 === 1;
    const sText = isOdd ? 9 : 8;
    const sCenter = isOdd ? 11 : 10;
    const sQty = isOdd ? 13 : 12;
    const sRate = isOdd ? 24 : 23;
    const sMoney = isOdd ? 15 : 14;
    const sTax = isOdd ? 22 : 21;
    const sTotal = isOdd ? 17 : 16;

    parts.push(`<row r="${r}" ht="20" customHeight="1">`);
    parts.push(numCell(`A${r}`, idx + 1, sCenter));
    parts.push(inlineStrCell(`B${r}`, formatDisplayDate(entry.date), sCenter));
    parts.push(inlineStrCell(`C${r}`, entry.billNo, sText));
    parts.push(numCell(`D${r}`, entry.qtyKg, sQty));
    parts.push(numCell(`E${r}`, entry.rate, sRate));
    parts.push(formulaCell(`F${r}`, `ROUND(D${r}*E${r},2)`, entry.taxableAmount, sMoney));
    parts.push(numCell(`G${r}`, 0, sMoney));
    parts.push(formulaCell(`H${r}`, `ROUND(F${r}*0.025,2)`, entry.cgstAmount, sTax));
    parts.push(formulaCell(`I${r}`, `ROUND(F${r}*0.025,2)`, entry.sgstAmount, sTax));
    parts.push(formulaCell(`J${r}`, `ROUND(F${r}+G${r}+H${r}+I${r},2)`, entry.totalAmount, sTotal));

    if (idx === 0) {
      parts.push(inlineStrCell(`K${r}`, summary.firstBillNo, 10));
    } else if (idx === 1) {
      parts.push(inlineStrCell(`K${r}`, summary.lastBillNo, 10));
    } else if (idx === 2) {
      parts.push(
        formulaCell(`K${r}`, `COUNTA(C${firstDataRow}:C${lastDataRow})`, summary.invoiceCount, 10),
      );
    } else if (idx === 3) {
      parts.push(
        formulaCell(`K${r}`, `SUM(D${firstDataRow}:D${lastDataRow})`, summary.totalQtyKg, 12),
      );
    } else {
      parts.push(inlineStrCell(`K${r}`, entry.buyerName, sText));
    }
    parts.push(`</row>`);
  });

  if (hasEntries) {
    parts.push(`<row r="${bottomTotalRow}" ht="23" customHeight="1">`);
    parts.push(inlineStrCell(`A${bottomTotalRow}`, '', 3));
    parts.push(inlineStrCell(`B${bottomTotalRow}`, 'SALES TOT', 3));
    parts.push(
      formulaCell(
        `C${bottomTotalRow}`,
        `COUNTA(C${firstDataRow}:C${lastDataRow})`,
        summary.invoiceCount,
        4,
      ),
    );
    parts.push(
      formulaCell(
        `D${bottomTotalRow}`,
        `SUM(D${firstDataRow}:D${lastDataRow})`,
        summary.totalQtyKg,
        5,
      ),
    );
    parts.push(inlineStrCell(`E${bottomTotalRow}`, '', 3));
    parts.push(
      formulaCell(
        `F${bottomTotalRow}`,
        `SUM(F${firstDataRow}:F${lastDataRow})`,
        summary.totalTaxable,
        6,
      ),
    );
    parts.push(formulaCell(`G${bottomTotalRow}`, `G${rcmRow}`, rcmIgst, 6));
    parts.push(
      formulaCell(
        `H${bottomTotalRow}`,
        `SUM(H${firstDataRow}:H${lastDataRow})`,
        summary.totalCgst,
        6,
      ),
    );
    parts.push(
      formulaCell(
        `I${bottomTotalRow}`,
        `SUM(I${firstDataRow}:I${lastDataRow})`,
        summary.totalSgst,
        6,
      ),
    );
    parts.push(
      formulaCell(
        `J${bottomTotalRow}`,
        `SUM(J${firstDataRow}:J${lastDataRow})`,
        summary.grandTotal,
        19,
      ),
    );
    parts.push(inlineStrCell(`K${bottomTotalRow}`, `HSN ${hsn}`, 3));
    parts.push(`</row>`);
  }

  parts.push(`</sheetData>`);
  parts.push(`<mergeCells count="2"><mergeCell ref="A1:K1"/><mergeCell ref="A2:K2"/></mergeCells>`);
  parts.push(`<pageMargins left="0.3" right="0.3" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>`);
  parts.push(`</worksheet>`);
  return parts.join('');
}

function gstSummarySheetXml(
  monthKey: string,
  entries: SaleEntry[],
  summary: MonthSummary,
  profile: SellerProfile | null,
  reconciliation: ItcReconciliation,
  purchaseCount: number,
): string {
  const monthTitle = formatMonthTitle(monthKey);
  const fy = formatFinancialYear(monthKey);
  const seller = profile?.businessName?.trim() || 'Rajesh Store';
  const gstin = profile?.gstin?.trim() || 'Not specified';
  const hsn = profile?.hsnCode?.trim() || '0902';
  const firstBill = entries[0]?.billNo ?? '-';
  const lastBill = entries[entries.length - 1]?.billNo ?? '-';
  const pTotalRow = 5 + Math.max(1, purchaseCount);

  const parts: string[] = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`);
  parts.push(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`);
  parts.push(`<cols>`);
  parts.push(`<col min="1" max="1" width="34" customWidth="1"/>`);
  parts.push(`<col min="2" max="2" width="16" customWidth="1"/>`);
  parts.push(`<col min="3" max="3" width="16" customWidth="1"/>`);
  parts.push(`<col min="4" max="4" width="16" customWidth="1"/>`);
  parts.push(`<col min="5" max="5" width="18" customWidth="1"/>`);
  parts.push(`</cols>`);
  parts.push(`<sheetData>`);

  const sumCols = ['B', 'C', 'D', 'E'];
  parts.push(`<row r="1" ht="28" customHeight="1">`);
  parts.push(inlineStrCell('A1', `GST Return & ITC Reconciliation — ${monthTitle}`, 1));
  for (const c of sumCols) parts.push(inlineStrCell(`${c}1`, '', 1));
  parts.push(`</row>`);

  parts.push(`<row r="2" ht="18" customHeight="1">`);
  parts.push(inlineStrCell('A2', `${seller} · ${fy} · HSN ${hsn} · GST Rule 88A & RCM Compliant`, 2));
  for (const c of sumCols) parts.push(inlineStrCell(`${c}2`, '', 2));
  parts.push(`</row>`);

  const textRows: Array<[string, string]> = [
    ['Business / Trade Name', seller],
    ['GSTIN', gstin],
    ['HSN Code', hsn],
    ['Return Period', `${monthTitle} (${fy})`],
    ['Tax Rate Slab', '5% (CGST 2.5% + SGST 2.5%) | RCM GTA 5% IGST'],
    ['Invoice Series Range', entries.length === 0 ? 'No invoices' : `${firstBill} to ${lastBill}`],
  ];

  let r = 4;
  textRows.forEach(([label, value], i) => {
    const s = i % 2 === 1 ? 9 : 8;
    parts.push(`<row r="${r}" ht="20" customHeight="1">`);
    parts.push(inlineStrCell(`A${r}`, label, s));
    parts.push(inlineStrCell(`B${r}`, value, s));
    parts.push(`</row>`);
    r++;
  });

  r++;
  parts.push(`<row r="${r}" ht="24" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'Sales Metric', 7));
  parts.push(inlineStrCell(`B${r}`, 'Amount / Value', 7));
  parts.push(`</row>`);
  r++;

  const pushFormulaRow = (label: string, formula: string, val: number, sLabel: number, sVal: number, ht = 20) => {
    parts.push(`<row r="${r}" ht="${ht}" customHeight="1">`);
    parts.push(inlineStrCell(`A${r}`, label, sLabel));
    parts.push(formulaCell(`B${r}`, formula, val, sVal));
    parts.push(`</row>`);
    r++;
  };

  pushFormulaRow('Total Invoices Issued', `'Sales Register'!B5`, summary.invoiceCount, 8, 4);
  pushFormulaRow('Total Quantity Sold (Kg)', `'Sales Register'!D5`, summary.totalQtyKg, 9, 5);
  pushFormulaRow('Total Taxable Value (₹)', `'Sales Register'!F5`, summary.totalTaxable, 8, 6);
  pushFormulaRow('Output IGST — RCM Freight (₹)', `'Sales Register'!G5`, reconciliation.outputRcmIgst, 30, 30);
  pushFormulaRow('Total CGST @ 2.5% (₹)', `'Sales Register'!H5`, summary.totalCgst, 21, 21);
  pushFormulaRow('Total SGST @ 2.5% (₹)', `'Sales Register'!I5`, summary.totalSgst, 22, 22);
  pushFormulaRow('Total Forward Sales GST @ 5% (₹)', `'Sales Register'!C5`, summary.totalGst, 3, 6, 22);
  pushFormulaRow('Grand Total Invoice Value (₹)', `'Sales Register'!J5`, summary.grandTotal, 3, 19, 24);
  r++;

  parts.push(`<row r="${r}" ht="26" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'ITC & TAX RECONCILIATION', 25));
  parts.push(inlineStrCell(`B${r}`, 'IGST', 25));
  parts.push(inlineStrCell(`C${r}`, 'CGST', 25));
  parts.push(inlineStrCell(`D${r}`, 'SGST', 25));
  parts.push(inlineStrCell(`E${r}`, 'TOTAL', 25));
  parts.push(`</row>`);
  r++;

  const openRow = r;
  parts.push(`<row r="${r}" ht="22" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'OPENING ITC', 3));
  parts.push(numCell(`B${r}`, reconciliation.openingIgst, 6));
  parts.push(numCell(`C${r}`, reconciliation.openingCgst, 6));
  parts.push(numCell(`D${r}`, reconciliation.openingSgst, 6));
  parts.push(formulaCell(`E${r}`, `SUM(B${r}:D${r})`, reconciliation.openingTotal, 6));
  parts.push(`</row>`);
  r++;

  const purchRow = r;
  parts.push(`<row r="${r}" ht="22" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'ADD : INPUT TAX DURING MONTH (2B)', 26));
  if (purchaseCount > 0) {
    parts.push(formulaCell(`B${r}`, `'Purchases 2B'!I${pTotalRow}`, reconciliation.purchaseIgst, 26));
    parts.push(formulaCell(`C${r}`, `'Purchases 2B'!J${pTotalRow}`, reconciliation.purchaseCgst, 26));
    parts.push(formulaCell(`D${r}`, `'Purchases 2B'!K${pTotalRow}`, reconciliation.purchaseSgst, 26));
  } else {
    parts.push(numCell(`B${r}`, reconciliation.purchaseIgst, 26));
    parts.push(numCell(`C${r}`, reconciliation.purchaseCgst, 26));
    parts.push(numCell(`D${r}`, reconciliation.purchaseSgst, 26));
  }
  parts.push(formulaCell(`E${r}`, `SUM(B${r}:D${r})`, reconciliation.purchaseTotal, 26));
  parts.push(`</row>`);
  r++;

  const rcmItcRow = r;
  parts.push(`<row r="${r}" ht="22" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'ADD : RCM ITC (GTA FREIGHT — SL 0)', 29));
  parts.push(formulaCell(`B${r}`, `'Sales Register'!G8`, reconciliation.rcmIgst, 30));
  parts.push(numCell(`C${r}`, 0, 30));
  parts.push(numCell(`D${r}`, 0, 30));
  parts.push(formulaCell(`E${r}`, `SUM(B${r}:D${r})`, reconciliation.rcmTotal, 30));
  parts.push(`</row>`);
  r++;

  const totItcRow = r;
  parts.push(`<row r="${r}" ht="24" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'TOTAL INPUT TAX CREDIT', 19));
  parts.push(formulaCell(`B${r}`, `B${openRow}+B${purchRow}+B${rcmItcRow}`, reconciliation.totalItcIgst, 19));
  parts.push(formulaCell(`C${r}`, `C${openRow}+C${purchRow}+C${rcmItcRow}`, reconciliation.totalItcCgst, 19));
  parts.push(formulaCell(`D${r}`, `D${openRow}+D${purchRow}+D${rcmItcRow}`, reconciliation.totalItcSgst, 19));
  parts.push(formulaCell(`E${r}`, `SUM(B${totItcRow}:D${totItcRow})`, reconciliation.totalItcAll, 19));
  parts.push(`</row>`);
  r++;

  parts.push(`<row r="${r}" ht="22" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'OUTPUT TAX LIABILITY', 31));
  parts.push(formulaCell(`B${r}`, `'Sales Register'!G5`, reconciliation.outputTotalIgst, 31));
  parts.push(formulaCell(`C${r}`, `'Sales Register'!H5`, reconciliation.outputForwardCgst, 31));
  parts.push(formulaCell(`D${r}`, `'Sales Register'!I5`, reconciliation.outputForwardSgst, 31));
  parts.push(formulaCell(`E${r}`, `SUM(B${r}:D${r})`, reconciliation.outputTotalAll, 31));
  parts.push(`</row>`);
  r++;

  const rule88a = reconciliation.igstUsedOnCgst + reconciliation.igstUsedOnSgst;
  parts.push(`<row r="${r}" ht="22" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'RULE 88A SET-OFF (IGST → C/S)', 8));
  parts.push(numCell(`B${r}`, rule88a, 14));
  parts.push(numCell(`C${r}`, reconciliation.igstUsedOnCgst, 14));
  parts.push(numCell(`D${r}`, reconciliation.igstUsedOnSgst, 14));
  parts.push(numCell(`E${r}`, rule88a, 14));
  parts.push(`</row>`);
  r++;

  parts.push(`<row r="${r}" ht="24" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'NET CASH PAYABLE (Incl. RCM Cash)', 31));
  parts.push(numCell(`B${r}`, reconciliation.cashForwardIgst + reconciliation.cashRcmIgst, 31));
  parts.push(numCell(`C${r}`, reconciliation.cashForwardCgst, 31));
  parts.push(numCell(`D${r}`, reconciliation.cashForwardSgst, 31));
  parts.push(formulaCell(`E${r}`, `SUM(B${r}:D${r})`, reconciliation.totalCashPayable, 31));
  parts.push(`</row>`);
  r++;

  parts.push(`<row r="${r}" ht="24" customHeight="1">`);
  parts.push(inlineStrCell(`A${r}`, 'ITC C/F FOR NEXT MONTH', 19));
  parts.push(numCell(`B${r}`, reconciliation.closingItcIgst, 19));
  parts.push(numCell(`C${r}`, reconciliation.closingItcCgst, 19));
  parts.push(numCell(`D${r}`, reconciliation.closingItcSgst, 19));
  parts.push(formulaCell(`E${r}`, `SUM(B${r}:D${r})`, reconciliation.closingItcTotal, 19));
  parts.push(`</row>`);

  parts.push(`</sheetData>`);
  parts.push(`<mergeCells count="2"><mergeCell ref="A1:E1"/><mergeCell ref="A2:E2"/></mergeCells>`);
  parts.push(`</worksheet>`);
  return parts.join('');
}

function purchasesSheetXml(
  monthKey: string,
  purchases: PurchaseItcEntry[],
  reconciliation: ItcReconciliation,
  profile: SellerProfile | null,
): string {
  const monthTitle = formatMonthTitle(monthKey);
  const seller = profile?.businessName?.trim() || 'Rajesh Store';
  const firstRow = 5;
  const lastRow = Math.max(firstRow, firstRow + purchases.length - 1);
  const totalRow = firstRow + Math.max(1, purchases.length);

  const parts: string[] = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`);
  parts.push(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`);
  parts.push(`<cols>`);
  parts.push(`<col min="1" max="1" width="18" customWidth="1"/>`);
  parts.push(`<col min="2" max="2" width="28" customWidth="1"/>`);
  parts.push(`<col min="3" max="3" width="18" customWidth="1"/>`);
  parts.push(`<col min="4" max="4" width="11" customWidth="1"/>`);
  parts.push(`<col min="5" max="5" width="13" customWidth="1"/>`);
  parts.push(`<col min="6" max="6" width="14" customWidth="1"/>`);
  parts.push(`<col min="7" max="7" width="14" customWidth="1"/>`);
  parts.push(`<col min="8" max="8" width="15" customWidth="1"/>`);
  parts.push(`<col min="9" max="9" width="14" customWidth="1"/>`);
  parts.push(`<col min="10" max="10" width="14" customWidth="1"/>`);
  parts.push(`<col min="11" max="11" width="14" customWidth="1"/>`);
  parts.push(`</cols>`);
  parts.push(`<sheetData>`);

  const allCols = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
  parts.push(`<row r="1" ht="26" customHeight="1">`);
  parts.push(inlineStrCell('A1', `GSTR-2B Inward Purchase ITC Register — ${monthTitle}`, 1));
  for (const c of allCols) parts.push(inlineStrCell(`${c}1`, '', 1));
  parts.push(`</row>`);

  parts.push(`<row r="2" ht="18" customHeight="1">`);
  parts.push(inlineStrCell('A2', `${seller} · Input Tax Credit during month`, 2));
  for (const c of allCols) parts.push(inlineStrCell(`${c}2`, '', 2));
  parts.push(`</row>`);

  parts.push(`<row r="3" ht="8" customHeight="1"/>`);

  parts.push(`<row r="4" ht="26" customHeight="1">`);
  parts.push(inlineStrCell('A4', 'GSTIN of supplier', 27));
  parts.push(inlineStrCell('B4', 'Supplier Name', 27));
  parts.push(inlineStrCell('C4', 'Invoice number', 27));
  parts.push(inlineStrCell('D4', 'Invoice type', 27));
  parts.push(inlineStrCell('E4', 'Invoice Date', 27));
  parts.push(inlineStrCell('F4', 'Invoice Value', 27));
  parts.push(inlineStrCell('G4', 'Place of supply', 27));
  parts.push(inlineStrCell('H4', 'Taxable Value', 27));
  parts.push(inlineStrCell('I4', 'Integrated Tax', 27));
  parts.push(inlineStrCell('J4', 'Central Tax', 27));
  parts.push(inlineStrCell('K4', 'State/UT tax', 27));
  parts.push(`</row>`);

  let invoiceValueSum = 0;
  if (purchases.length > 0) {
    purchases.forEach((p, idx) => {
      const r = firstRow + idx;
      const isOdd = idx % 2 === 1;
      const sText = isOdd ? 9 : 8;
      const sCenter = isOdd ? 11 : 10;
      const sMoney = isOdd ? 15 : 14;
      invoiceValueSum += p.invoiceValue;

      parts.push(`<row r="${r}" ht="20" customHeight="1">`);
      parts.push(inlineStrCell(`A${r}`, p.supplierGstin, sText));
      parts.push(inlineStrCell(`B${r}`, p.supplierName, sText));
      parts.push(inlineStrCell(`C${r}`, p.invoiceNo, sText));
      parts.push(inlineStrCell(`D${r}`, p.invoiceType || 'Regular', sCenter));
      parts.push(inlineStrCell(`E${r}`, formatDisplayDate(p.invoiceDate), sCenter));
      parts.push(numCell(`F${r}`, p.invoiceValue, sMoney));
      parts.push(inlineStrCell(`G${r}`, p.placeOfSupply, sCenter));
      parts.push(numCell(`H${r}`, p.taxableValue, sMoney));
      parts.push(numCell(`I${r}`, p.igstAmount, sMoney));
      parts.push(numCell(`J${r}`, p.cgstAmount, sMoney));
      parts.push(numCell(`K${r}`, p.sgstAmount, sMoney));
      parts.push(`</row>`);
    });
  } else {
    parts.push(`<row r="${firstRow}" ht="20" customHeight="1">`);
    parts.push(inlineStrCell(`A${firstRow}`, '—', 10));
    parts.push(inlineStrCell(`B${firstRow}`, 'No purchase bills entered', 8));
    parts.push(numCell(`F${firstRow}`, 0, 14));
    parts.push(numCell(`H${firstRow}`, 0, 14));
    parts.push(numCell(`I${firstRow}`, 0, 14));
    parts.push(numCell(`J${firstRow}`, 0, 14));
    parts.push(numCell(`K${firstRow}`, 0, 14));
    parts.push(`</row>`);
  }

  parts.push(`<row r="${totalRow}" ht="24" customHeight="1">`);
  parts.push(inlineStrCell(`A${totalRow}`, '', 3));
  parts.push(inlineStrCell(`B${totalRow}`, 'TOTAL', 3));
  parts.push(inlineStrCell(`C${totalRow}`, '', 3));
  parts.push(inlineStrCell(`D${totalRow}`, '', 3));
  parts.push(inlineStrCell(`E${totalRow}`, '', 3));
  parts.push(formulaCell(`F${totalRow}`, `SUM(F${firstRow}:F${lastRow})`, roundHalfUp(invoiceValueSum, 2), 19));
  parts.push(inlineStrCell(`G${totalRow}`, '', 3));
  parts.push(formulaCell(`H${totalRow}`, `SUM(H${firstRow}:H${lastRow})`, reconciliation.purchaseTaxable, 19));
  parts.push(formulaCell(`I${totalRow}`, `SUM(I${firstRow}:I${lastRow})`, reconciliation.purchaseIgst, 19));
  parts.push(formulaCell(`J${totalRow}`, `SUM(J${firstRow}:J${lastRow})`, reconciliation.purchaseCgst, 19));
  parts.push(formulaCell(`K${totalRow}`, `SUM(K${firstRow}:K${lastRow})`, reconciliation.purchaseSgst, 19));
  parts.push(`</row>`);

  parts.push(`</sheetData>`);
  parts.push(`<mergeCells count="2"><mergeCell ref="A1:K1"/><mergeCell ref="A2:K2"/></mergeCells>`);
  parts.push(`</worksheet>`);
  return parts.join('');
}

function contentTypesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;
}

function rootRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;
}

function workbookXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Sales Register" sheetId="1" r:id="rId1"/>
    <sheet name="GST Summary" sheetId="2" r:id="rId2"/>
    <sheet name="Purchases 2B" sheetId="3" r:id="rId3"/>
  </sheets>
  <calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`;
}

function workbookRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

function stylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0.##&quot; Kg&quot;"/>
    <numFmt numFmtId="166" formatCode="#,##0.00"/>
    <numFmt numFmtId="167" formatCode="#,##0.##"/>
  </numFmts>
  <fonts count="11">
    <font><sz val="10"/><color rgb="FF181C19"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><sz val="10"/><color rgb="FFDCEADF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF5A3E0A"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF1B4332"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1B4332"/><name val="Calibri"/></font>
    <font><b/><sz val="9"/><color rgb="FF7A5714"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0B3B66"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0B5D36"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFC62828"/><name val="Calibri"/></font>
  </fonts>
  <fills count="13">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B4332"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFDF6E7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF6F5EE"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE6F2EB"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFC25E2E"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFCE6D8"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF7DBC9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFE599"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD6F0E0"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1565C0"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE3F2FD"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD5D0C3"/></left>
      <right style="thin"><color rgb="FFD5D0C3"/></right>
      <top style="thin"><color rgb="FFD5D0C3"/></top>
      <bottom style="thin"><color rgb="FFD5D0C3"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFC9A44C"/></left>
      <right style="thin"><color rgb="FFC9A44C"/></right>
      <top style="thin"><color rgb="FFC9A44C"/></top>
      <bottom style="thin"><color rgb="FFC9A44C"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="32">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="4" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="4" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="6" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="6" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="4" fillId="5" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="166" fontId="0" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="9" fillId="10" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="11" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="8" fillId="12" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="12" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="166" fontId="8" fillId="12" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="10" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

function inlineStrCell(ref: string, value: string, style: number): string {
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function numCell(ref: string, value: number, style: number): string {
  return `<c r="${ref}" s="${style}"><v>${cleanNum(value)}</v></c>`;
}

function formulaCell(ref: string, formula: string, cachedValue: number, style: number): string {
  return `<c r="${ref}" s="${style}"><f>${escapeXmlText(formula)}</f><v>${cleanNum(cachedValue)}</v></c>`;
}

function cleanNum(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return Number(safe.toFixed(4)).toString();
}

function escapeXmlText(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function csvCell(raw: string): string {
  return `"${raw.replace(/"/g, '""')}"`;
}

function fmtNum(value: number, scale: number): string {
  return roundHalfUp(value, scale).toFixed(scale);
}
