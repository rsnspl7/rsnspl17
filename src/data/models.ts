import type { Timestamp } from 'firebase/firestore';

export interface SellerProfile {
  id: string;
  userId: string;
  businessName: string;
  gstin: string;
  address: string;
  defaultRate: number;
  billPrefix: string;
  hsnCode: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SaleEntry {
  id: string;
  userId: string;
  monthKey: string;
  date: string;
  billNo: string;
  buyerName: string;
  qtyKg: number;
  rate: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ItcMonthRecord {
  id: string;
  userId: string;
  monthKey: string;
  openingIgst: number;
  openingCgst: number;
  openingSgst: number;
  rcmDate: string;
  rcmBillNo: string;
  rcmSupplierName: string;
  rcmTaxableAmount: number;
  rcmIgstAmount: number;
  rcmNotes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PurchaseItcEntry {
  id: string;
  userId: string;
  monthKey: string;
  supplierGstin: string;
  supplierName: string;
  invoiceNo: string;
  invoiceDate: string;
  invoiceType: string;
  placeOfSupply: string;
  taxableValue: number;
  igstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  invoiceValue: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GstBreakdown {
  qtyKg: number;
  rate: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  totalGst: number;
  totalAmount: number;
}

export interface MonthSummary {
  invoiceCount: number;
  totalQtyKg: number;
  totalTaxable: number;
  totalCgst: number;
  totalSgst: number;
  totalGst: number;
  grandTotal: number;
  firstBillNo: string;
  lastBillNo: string;
}

export interface ItcReconciliation {
  openingIgst: number;
  openingCgst: number;
  openingSgst: number;
  openingTotal: number;

  purchaseTaxable: number;
  purchaseIgst: number;
  purchaseCgst: number;
  purchaseSgst: number;
  purchaseTotal: number;

  rcmTaxable: number;
  rcmIgst: number;
  rcmTotal: number;

  totalItcIgst: number;
  totalItcCgst: number;
  totalItcSgst: number;
  totalItcAll: number;

  outputForwardIgst: number;
  outputForwardCgst: number;
  outputForwardSgst: number;
  outputRcmIgst: number;
  outputTotalIgst: number;
  outputTotalAll: number;

  igstUsedOnIgst: number;
  igstUsedOnCgst: number;
  igstUsedOnSgst: number;
  cgstUsedOnCgst: number;
  cgstUsedOnIgst: number;
  sgstUsedOnSgst: number;
  sgstUsedOnIgst: number;

  cashForwardIgst: number;
  cashForwardCgst: number;
  cashForwardSgst: number;
  cashRcmIgst: number;
  totalCashPayable: number;

  closingItcIgst: number;
  closingItcCgst: number;
  closingItcSgst: number;
  closingItcTotal: number;
}

export interface UploadedSheetInfo {
  spreadsheetId: string;
  title: string;
  webViewLink: string;
  uploadedAtMillis: number;
  invoiceCount: number;
}

export enum RegisterViewMode {
  TABLE = 'TABLE',
  CARDS = 'CARDS',
}

export type SheetUploadUiState =
  | { status: 'idle' }
  | { status: 'in_progress'; label: string }
  | { status: 'success'; sheet: UploadedSheetInfo; wasUpdated: boolean }
  | { status: 'error'; message: string };

export const EMPTY_SUMMARY: MonthSummary = {
  invoiceCount: 0,
  totalQtyKg: 0,
  totalTaxable: 0,
  totalCgst: 0,
  totalSgst: 0,
  totalGst: 0,
  grandTotal: 0,
  firstBillNo: '',
  lastBillNo: '',
};

export const EMPTY_RECONCILIATION: ItcReconciliation = {
  openingIgst: 0,
  openingCgst: 0,
  openingSgst: 0,
  openingTotal: 0,
  purchaseTaxable: 0,
  purchaseIgst: 0,
  purchaseCgst: 0,
  purchaseSgst: 0,
  purchaseTotal: 0,
  rcmTaxable: 0,
  rcmIgst: 0,
  rcmTotal: 0,
  totalItcIgst: 0,
  totalItcCgst: 0,
  totalItcSgst: 0,
  totalItcAll: 0,
  outputForwardIgst: 0,
  outputForwardCgst: 0,
  outputForwardSgst: 0,
  outputRcmIgst: 0,
  outputTotalIgst: 0,
  outputTotalAll: 0,
  igstUsedOnIgst: 0,
  igstUsedOnCgst: 0,
  igstUsedOnSgst: 0,
  cgstUsedOnCgst: 0,
  cgstUsedOnIgst: 0,
  sgstUsedOnSgst: 0,
  sgstUsedOnIgst: 0,
  cashForwardIgst: 0,
  cashForwardCgst: 0,
  cashForwardSgst: 0,
  cashRcmIgst: 0,
  totalCashPayable: 0,
  closingItcIgst: 0,
  closingItcCgst: 0,
  closingItcSgst: 0,
  closingItcTotal: 0,
};
