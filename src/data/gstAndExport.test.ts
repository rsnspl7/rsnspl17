import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  calculateInvoice,
  calculateRcmIgst,
  computeItcReconciliation,
  computeSummary,
  currentIsoDate,
  currentMonthKey,
  defaultDateForMonth,
  formatCompactBillNo,
  formatCompactDate,
  formatDisplayDate,
  formatQtyWithUnit,
  formatRateClean,
  formatSheetHeaderTitle,
  suggestNextBillNo,
} from './gstCalculator';
import type { ItcMonthRecord, MonthSummary, PurchaseItcEntry, SaleEntry, SellerProfile } from './models';
import { EMPTY_RECONCILIATION, EMPTY_SUMMARY } from './models';
import { buildXlsxBytes, XLSX_MIME_TYPE } from '../export/excelExportWriter';
import {
  buildMultipartBody,
  buildSheetTitle,
  GOOGLE_SHEET_MIME_TYPE,
  parseDriveErrorMessage,
} from '../export/googleSheetsUploader';
import { isValidSpreadsheetId, sanitizeSheetUrl } from '../export/uploadedSheetsStore';

function makeSale(partial: Partial<SaleEntry>): SaleEntry {
  return {
    id: '',
    userId: 'u1',
    monthKey: '2026-09',
    date: '2026-09-01',
    billNo: '',
    buyerName: '',
    qtyKg: 0,
    rate: 0,
    taxableAmount: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    totalAmount: 0,
    ...partial,
  };
}

function makeProfile(partial: Partial<SellerProfile>): SellerProfile {
  return {
    id: 'u1',
    userId: 'u1',
    businessName: 'Rajesh Store',
    gstin: '',
    address: '',
    defaultRate: 0,
    billPrefix: 'RS/26-27/',
    hsnCode: '0902',
    ...partial,
  };
}

function makeItc(partial: Partial<ItcMonthRecord>): ItcMonthRecord {
  return {
    id: '2026-09',
    userId: 'u1',
    monthKey: '2026-09',
    openingIgst: 0,
    openingCgst: 0,
    openingSgst: 0,
    rcmDate: '',
    rcmBillNo: '',
    rcmSupplierName: '',
    rcmTaxableAmount: 0,
    rcmIgstAmount: 0,
    rcmNotes: '',
    ...partial,
  };
}

function makePurchase(partial: Partial<PurchaseItcEntry>): PurchaseItcEntry {
  return {
    id: 'p1',
    userId: 'u1',
    monthKey: '2026-09',
    supplierGstin: '',
    supplierName: '',
    invoiceNo: '',
    invoiceDate: '2026-09-01',
    invoiceType: 'Regular',
    placeOfSupply: 'Jharkhand',
    taxableValue: 0,
    igstAmount: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    invoiceValue: 0,
    ...partial,
  };
}

describe('GST calculation and Excel/Drive export', () => {
  it('matches real September Excel row and totals', () => {
    const row1 = calculateInvoice(38, 360);
    expect(row1.taxableAmount).toBeCloseTo(13680, 3);
    expect(row1.cgstAmount).toBeCloseTo(342, 3);
    expect(row1.sgstAmount).toBeCloseTo(342, 3);
    expect(row1.totalGst).toBeCloseTo(684, 3);
    expect(row1.totalAmount).toBeCloseTo(14364, 3);

    const row2 = calculateInvoice(26, 180);
    expect(row2.taxableAmount).toBeCloseTo(4680, 3);
    expect(row2.cgstAmount).toBeCloseTo(117, 3);
    expect(row2.sgstAmount).toBeCloseTo(117, 3);
    expect(row2.totalAmount).toBeCloseTo(4914, 3);

    expect(formatDisplayDate('2026-09-01')).toBe('1-Sep-26');
    expect(formatQtyWithUnit(38)).toBe('38 Kg');
    expect(formatRateClean(360)).toBe('360');
    expect(formatSheetHeaderTitle('2026-09')).toBe('SALE FOR THE SEPT- 2026');
  });

  it('computes month summary and bill range accurately', () => {
    const entries = [
      makeSale({
        id: '1',
        billNo: 'RS/26-27/188',
        qtyKg: 38,
        rate: 360,
        taxableAmount: 13680,
        cgstAmount: 342,
        sgstAmount: 342,
        totalAmount: 14364,
      }),
      makeSale({
        id: '2',
        billNo: 'RS/26-27/189',
        qtyKg: 38,
        rate: 360,
        taxableAmount: 13680,
        cgstAmount: 342,
        sgstAmount: 342,
        totalAmount: 14364,
      }),
    ];
    const summary = computeSummary(entries);
    expect(summary.invoiceCount).toBe(2);
    expect(summary.totalQtyKg).toBeCloseTo(76, 3);
    expect(summary.totalTaxable).toBeCloseTo(27360, 3);
    expect(summary.totalCgst).toBeCloseTo(684, 3);
    expect(summary.totalSgst).toBeCloseTo(684, 3);
    expect(summary.totalGst).toBeCloseTo(1368, 3);
    expect(summary.grandTotal).toBeCloseTo(28728, 3);
    expect(summary.firstBillNo).toBe('RS/26-27/188');
    expect(summary.lastBillNo).toBe('RS/26-27/189');
  });

  it('suggests next sequential bill number preserving custom prefix', () => {
    const entries = [
      makeSale({ billNo: 'RS/26-27/188' }),
      makeSale({ billNo: 'RS/26-27/223' }),
    ];
    expect(suggestNextBillNo(entries, 'TL-')).toBe('RS/26-27/224');
    expect(suggestNextBillNo([], 'RS/26-27/')).toBe('RS/26-27/001');
  });

  it('starts Dec 2026 at RS/26-27/285 and resets to RS/27-28/001 in next FY', () => {
    // Nov 2026 does not jump to 285
    expect(suggestNextBillNo([], 'RS/26-27/', { monthKey: '2026-11' })).toBe('RS/26-27/001');

    // Dec 2026 starts at 285 (284 used in Nov)
    expect(suggestNextBillNo([], 'RS/26-27/', { monthKey: '2026-12' })).toBe('RS/26-27/285');
    expect(
      suggestNextBillNo([makeSale({ billNo: 'RS/26-27/285' })], 'RS/26-27/', {
        monthKey: '2026-12',
      }),
    ).toBe('RS/26-27/286');

    // Jan 2027 stays in FY 26-27 and continues from Dec bills (or 285 minimum)
    expect(
      suggestNextBillNo([], 'RS/26-27/', {
        monthKey: '2027-01',
        fyExistingEntries: [{ billNo: 'RS/26-27/310' }],
      }),
    ).toBe('RS/26-27/311');
    expect(suggestNextBillNo([], 'RS/26-27/', { monthKey: '2027-01' })).toBe('RS/26-27/285');

    // Apr 2027 starts new FY 27-28 series fresh at 001, ignoring FY 26-27 bills
    expect(
      suggestNextBillNo([makeSale({ billNo: 'RS/26-27/350' })], 'RS/26-27/', {
        monthKey: '2027-04',
        fyExistingEntries: [{ billNo: 'RS/26-27/350' }],
      }),
    ).toBe('RS/27-28/001');

    // May 2027 continues within FY 27-28
    expect(
      suggestNextBillNo([], 'RS/26-27/', {
        monthKey: '2027-05',
        fyExistingEntries: [{ billNo: 'RS/27-28/001' }],
      }),
    ).toBe('RS/27-28/002');
  });

  it('generates valid three-sheet xlsx matching the sales register format', () => {
    const entries = [
      makeSale({
        id: '1',
        billNo: 'RS/26-27/188',
        qtyKg: 38,
        rate: 360,
        taxableAmount: 13680,
        cgstAmount: 342,
        sgstAmount: 342,
        totalAmount: 14364,
      }),
    ];
    const profile = makeProfile({
      businessName: 'RS Tea Traders',
      gstin: '19ABCDE1234F1Z5',
      hsnCode: '0902',
    });
    const itcRecord = makeItc({
      openingIgst: 0,
      openingCgst: 8869,
      openingSgst: 1784,
      rcmDate: '2026-09-02',
      rcmBillNo: 'LR-101',
      rcmSupplierName: 'ABC Transport GTA',
      rcmTaxableAmount: 10000,
      rcmIgstAmount: 500,
    });
    const purchases = [
      makePurchase({
        supplierGstin: '20AANFS1346J1Z9',
        supplierName: 'M/S SREE RAM TRADERS',
        invoiceNo: 'SRT2612238',
        invoiceDate: '2026-09-01',
        placeOfSupply: 'Jharkhand',
        taxableValue: 7456,
        cgstAmount: 186.4,
        sgstAmount: 186.4,
        invoiceValue: 7828.8,
      }),
    ];
    const bytes = buildXlsxBytes('2026-09', entries, profile, itcRecord, purchases);
    const unzipped = unzipSync(bytes);
    const getXml = (name: string) => (unzipped[name] ? strFromU8(unzipped[name]) : '');

    expect(getXml('[Content_Types].xml')).toContain('openxmlformats-package.relationships+xml');
    expect(getXml('xl/workbook.xml')).toContain('Purchases 2B');
    const sheet1 = getXml('xl/worksheets/sheet1.xml');
    const sheet2 = getXml('xl/worksheets/sheet2.xml');
    const sheet3 = getXml('xl/worksheets/sheet3.xml');
    expect(sheet1).toContain('SALE FOR THE SEPT- 2026');
    expect(sheet1).toContain('hsn 0902');
    expect(sheet1).toContain('OUTPUT IGST');
    expect(sheet1).toContain('cgst @ 2.5%');
    expect(sheet1).toContain('LR-101');
    expect(sheet1).toContain('RS/26-27/188');
    expect(sheet1).toContain('1-Sep-26');
    expect(sheet1).toContain('ROUND(D9*E9,2)');
    expect(sheet2).toContain("'Sales Register'!F5");
    expect(sheet2).toContain('ADD : RCM ITC (GTA FREIGHT');
    expect(sheet2).toContain('ITC C/F FOR NEXT MONTH');
    expect(sheet2).toContain('0902');
    expect(sheet3).toContain('M/S SREE RAM TRADERS');
    expect(sheet3).toContain('SRT2612238');
  });

  it('computes Rule 88A ITC reconciliation accurately', () => {
    const salesSummary: MonthSummary = {
      ...EMPTY_SUMMARY,
      totalCgst: 5870,
      totalSgst: 5870,
      totalGst: 11740,
    };
    const itcRecord = makeItc({
      openingIgst: 0,
      openingCgst: 8869,
      openingSgst: 1784,
    });
    const purchases = [
      makePurchase({
        taxableValue: 364016.62,
        igstAmount: 15002.7,
        cgstAmount: 1637.07,
        sgstAmount: 1637.07,
      }),
    ];
    const rec = computeItcReconciliation(salesSummary, itcRecord, purchases);
    expect(rec.openingTotal).toBeCloseTo(10653, 3);
    expect(rec.purchaseTotal).toBeCloseTo(18276.84, 3);
    expect(rec.totalItcAll).toBeCloseTo(28929.84, 3);
    expect(rec.outputTotalAll).toBeCloseTo(11740, 3);
    expect(rec.igstUsedOnCgst).toBeCloseTo(5870, 3);
    expect(rec.igstUsedOnSgst).toBeCloseTo(5870, 3);
    expect(rec.totalCashPayable).toBeCloseTo(0, 3);
    expect(rec.closingItcIgst).toBeCloseTo(3262.7, 3);
    expect(rec.closingItcCgst).toBeCloseTo(10506.07, 3);
    expect(rec.closingItcSgst).toBeCloseTo(3421.07, 3);
    expect(rec.closingItcTotal).toBeCloseTo(17189.84, 3);
    expect(EMPTY_RECONCILIATION.totalCashPayable).toBe(0);
  });

  it('enforces cash payment for RCM freight and keeps RCM ITC separate', () => {
    expect(calculateRcmIgst(10000, 5)).toBeCloseTo(500, 3);
    const salesSummary: MonthSummary = {
      ...EMPTY_SUMMARY,
      totalCgst: 1000,
      totalSgst: 1000,
      totalGst: 2000,
    };
    const itcRecord = makeItc({
      openingIgst: 0,
      openingCgst: 5000,
      openingSgst: 5000,
      rcmTaxableAmount: 10000,
      rcmIgstAmount: 500,
    });
    const rec = computeItcReconciliation(salesSummary, itcRecord, []);
    expect(rec.rcmIgst).toBeCloseTo(500, 3);
    expect(rec.totalItcIgst).toBeCloseTo(500, 3);
    expect(rec.outputTotalIgst).toBeCloseTo(500, 3);
    expect(rec.cashRcmIgst).toBeCloseTo(500, 3);
    expect(rec.totalCashPayable).toBeCloseTo(500, 3);
    expect(rec.igstUsedOnCgst).toBeCloseTo(0, 3);
    expect(rec.igstUsedOnSgst).toBeCloseTo(0, 3);
    expect(rec.closingItcIgst).toBeCloseTo(500, 3);
    expect(rec.closingItcCgst).toBeCloseTo(4000, 3);
    expect(rec.closingItcSgst).toBeCloseTo(4000, 3);
    expect(rec.closingItcTotal).toBeCloseTo(8500, 3);

    const noOpeningRec = computeItcReconciliation(
      salesSummary,
      makeItc({ rcmTaxableAmount: 10000, rcmIgstAmount: 500 }),
      [],
    );
    expect(noOpeningRec.cashForwardCgst).toBeCloseTo(1000, 3);
    expect(noOpeningRec.cashForwardSgst).toBeCloseTo(1000, 3);
    expect(noOpeningRec.cashRcmIgst).toBeCloseTo(500, 3);
    expect(noOpeningRec.totalCashPayable).toBeCloseTo(2500, 3);
    expect(noOpeningRec.closingItcIgst).toBeCloseTo(500, 3);
    expect(noOpeningRec.closingItcTotal).toBeCloseTo(500, 3);
  });

  it('formats compact columns and default date for month', () => {
    expect(formatCompactDate('2026-09-01')).toBe('1-Sep');
    expect(formatCompactBillNo('RS/26-27/188')).toBe('RS/188');
    expect(defaultDateForMonth(currentMonthKey())).toBe(currentIsoDate());
    expect(defaultDateForMonth('2025-01')).toBe('2025-01-01');
  });

  it('builds valid Google Sheets multipart payload and sanitizes links', () => {
    const title = buildSheetTitle('2026-09', '');
    expect(title).toBe('Rajesh Store - GST Sales September 2026');

    const bodyBytes = buildMultipartBody(
      'test_boundary',
      title,
      new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
    );
    const bodyText = new TextDecoder().decode(bodyBytes);
    expect(bodyText).toContain('--test_boundary\r\n');
    expect(bodyText).toContain('application/json; charset=UTF-8');
    expect(bodyText).toContain(GOOGLE_SHEET_MIME_TYPE);
    expect(bodyText).toContain(XLSX_MIME_TYPE);
    expect(bodyText).toContain('--test_boundary--\r\n');

    const validId = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';
    expect(isValidSpreadsheetId(validId)).toBe(true);
    expect(isValidSpreadsheetId('../evil')).toBe(false);
    expect(isValidSpreadsheetId('short')).toBe(false);

    expect(sanitizeSheetUrl('javascript:alert(1)', validId)).toBe(
      `https://docs.google.com/spreadsheets/d/${validId}/edit`,
    );
    expect(
      sanitizeSheetUrl(
        `https://docs.google.com/spreadsheets/d/${validId}/edit?usp=drivesdk`,
        validId,
      ),
    ).toBe(`https://docs.google.com/spreadsheets/d/${validId}/edit?usp=drivesdk`);
    expect(sanitizeSheetUrl('https://evil.example.com/phish', validId)).toBe(
      `https://docs.google.com/spreadsheets/d/${validId}/edit`,
    );
  });

  it('parses Google Drive API errors clearly', () => {
    const err401 = parseDriveErrorMessage(401, '{"error":{"message":"Invalid Credentials"}}');
    expect(err401.isAuthError).toBe(true);
    expect(err401.message).toContain('expired');

    const errDisabled = parseDriveErrorMessage(
      403,
      '{"error":{"message":"Google Drive API has not been used in project 123 before or it is disabled."}}',
    );
    expect(errDisabled.isAuthError).toBe(false);
    expect(errDisabled.message).toContain('not enabled');

    const errScope = parseDriveErrorMessage(
      403,
      '{"error":{"message":"Request had insufficient authentication scopes."}}',
    );
    expect(errScope.isAuthError).toBe(true);
    expect(errScope.message).toContain('Google Drive access');
  });
});
