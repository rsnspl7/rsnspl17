import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { calculateInvoice, getFinancialYearMonths } from './gstCalculator';
import { handleFirestoreError, OperationType } from './firestoreErrorHandler';
import type {
  ItcMonthRecord,
  PurchaseItcEntry,
  SaleEntry,
  SellerProfile,
} from './models';

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function requireUserId(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to access your GST sales register.');
  }
  return uid;
}

export function observeSellerProfile(
  userId: string,
  onNext: (profile: SellerProfile | null) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const docRef = doc(db, 'users', userId);
  const path = docRef.path;
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onNext(null);
        return;
      }
      const d = snap.data();
      onNext({
        id: snap.id,
        userId: String(d.userId ?? userId),
        businessName: String(d.businessName ?? ''),
        gstin: String(d.gstin ?? ''),
        address: String(d.address ?? ''),
        defaultRate: Number(d.defaultRate ?? 0),
        billPrefix: String(d.billPrefix ?? 'RS/26-27/'),
        hsnCode: String(d.hsnCode ?? '0902'),
        createdAt: d.createdAt ?? null,
        updatedAt: d.updatedAt ?? null,
      });
    },
    (error) => {
      if (auth.currentUser?.uid === userId) {
        console.error('Seller profile listener error:', path, error);
      }
      onError(error);
    },
  );
}

export function observeSalesForMonth(
  userId: string,
  monthKey: string,
  onNext: (entries: SaleEntry[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const colRef = collection(db, 'users', userId, 'sales');
  const q = query(colRef, where('monthKey', '==', monthKey), limit(1000));
  const path = colRef.path;
  return onSnapshot(
    q,
    (snap) => {
      const items: SaleEntry[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: String(d.userId ?? userId),
          monthKey: String(d.monthKey ?? monthKey),
          date: String(d.date ?? ''),
          billNo: String(d.billNo ?? ''),
          buyerName: String(d.buyerName ?? ''),
          qtyKg: Number(d.qtyKg ?? 0),
          rate: Number(d.rate ?? 0),
          taxableAmount: Number(d.taxableAmount ?? 0),
          cgstAmount: Number(d.cgstAmount ?? 0),
          sgstAmount: Number(d.sgstAmount ?? 0),
          totalAmount: Number(d.totalAmount ?? 0),
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        };
      });
      items.sort((a, b) => a.date.localeCompare(b.date) || a.billNo.localeCompare(b.billNo));
      onNext(items);
    },
    (error) => {
      if (auth.currentUser?.uid === userId) {
        console.error('Sales listener error:', path, error);
      }
      onError(error);
    },
  );
}

export async function fetchBillNumbersForFinancialYear(
  userId: string,
  monthKey: string,
): Promise<Array<{ billNo: string }>> {
  const fyMonths = getFinancialYearMonths(monthKey);
  const colRef = collection(db, 'users', userId, 'sales');
  const q = query(colRef, where('monthKey', 'in', fyMonths), limit(1000));
  try {
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => ({
      billNo: String(docSnap.data().billNo ?? ''),
    }));
  } catch (error) {
    if (auth.currentUser?.uid === userId) {
      console.warn('Unable to load FY bill numbers:', colRef.path, error);
    }
    return [];
  }
}

export function observeItcMonth(
  userId: string,
  monthKey: string,
  onNext: (record: ItcMonthRecord | null) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const docRef = doc(db, 'users', userId, 'itcMonths', monthKey);
  const path = docRef.path;
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onNext(null);
        return;
      }
      const d = snap.data();
      onNext({
        id: snap.id,
        userId: String(d.userId ?? userId),
        monthKey: String(d.monthKey ?? monthKey),
        openingIgst: Number(d.openingIgst ?? 0),
        openingCgst: Number(d.openingCgst ?? 0),
        openingSgst: Number(d.openingSgst ?? 0),
        rcmDate: String(d.rcmDate ?? ''),
        rcmBillNo: String(d.rcmBillNo ?? 'RCM-GTA'),
        rcmSupplierName: String(d.rcmSupplierName ?? 'Freight Service (GTA)'),
        rcmTaxableAmount: Number(d.rcmTaxableAmount ?? 0),
        rcmIgstAmount: Number(d.rcmIgstAmount ?? 0),
        rcmNotes: String(d.rcmNotes ?? ''),
        createdAt: d.createdAt ?? null,
        updatedAt: d.updatedAt ?? null,
      });
    },
    (error) => {
      if (auth.currentUser?.uid === userId) {
        console.error('ITC month listener error:', path, error);
      }
      onError(error);
    },
  );
}

export function observePurchasesForMonth(
  userId: string,
  monthKey: string,
  onNext: (items: PurchaseItcEntry[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  const colRef = collection(db, 'users', userId, 'purchases');
  const q = query(colRef, where('monthKey', '==', monthKey), limit(500));
  const path = colRef.path;
  return onSnapshot(
    q,
    (snap) => {
      const items: PurchaseItcEntry[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: String(d.userId ?? userId),
          monthKey: String(d.monthKey ?? monthKey),
          supplierGstin: String(d.supplierGstin ?? ''),
          supplierName: String(d.supplierName ?? ''),
          invoiceNo: String(d.invoiceNo ?? ''),
          invoiceDate: String(d.invoiceDate ?? ''),
          invoiceType: String(d.invoiceType ?? 'Regular'),
          placeOfSupply: String(d.placeOfSupply ?? 'Jharkhand'),
          taxableValue: Number(d.taxableValue ?? 0),
          igstAmount: Number(d.igstAmount ?? 0),
          cgstAmount: Number(d.cgstAmount ?? 0),
          sgstAmount: Number(d.sgstAmount ?? 0),
          invoiceValue: Number(d.invoiceValue ?? 0),
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        };
      });
      items.sort(
        (a, b) =>
          a.invoiceDate.localeCompare(b.invoiceDate) || a.supplierName.localeCompare(b.supplierName),
      );
      onNext(items);
    },
    (error) => {
      if (auth.currentUser?.uid === userId) {
        console.error('Purchases listener error:', path, error);
      }
      onError(error);
    },
  );
}

export async function addSale(input: {
  date: string;
  billNo: string;
  buyerName: string;
  qtyKg: number;
  rate: number;
}): Promise<void> {
  const uid = requireUserId();
  const cleanDate = input.date.trim();
  const monthKey = cleanDate.slice(0, 7);
  const cleanBillNo = input.billNo.trim();
  const cleanBuyer = input.buyerName.trim();

  if (!DATE_REGEX.test(cleanDate)) throw new Error('Enter a valid date (YYYY-MM-DD).');
  if (!MONTH_REGEX.test(monthKey)) throw new Error('Invalid reporting month.');
  if (!cleanBillNo || cleanBillNo.length > 40) throw new Error('Bill no must be 1–40 characters.');
  if (cleanBuyer.length > 100) throw new Error('Party name must be under 100 characters.');
  if (!(input.qtyKg > 0 && input.qtyKg <= 1_000_000)) {
    throw new Error('Quantity must be greater than 0 kg.');
  }
  if (!(input.rate > 0 && input.rate <= 1_000_000)) {
    throw new Error('Rate must be greater than ₹0.');
  }

  const breakdown = calculateInvoice(input.qtyKg, input.rate);
  const docRef = doc(collection(db, 'users', uid, 'sales'));

  const payload: Record<string, unknown> = {
    userId: uid,
    monthKey,
    date: cleanDate,
    billNo: cleanBillNo,
    qtyKg: breakdown.qtyKg,
    rate: breakdown.rate,
    taxableAmount: breakdown.taxableAmount,
    cgstAmount: breakdown.cgstAmount,
    sgstAmount: breakdown.sgstAmount,
    totalAmount: breakdown.totalAmount,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanBuyer) {
    payload.buyerName = cleanBuyer;
  }

  try {
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docRef.path);
  }
}

export async function updateSale(input: {
  saleId: string;
  date: string;
  billNo: string;
  buyerName: string;
  qtyKg: number;
  rate: number;
}): Promise<void> {
  const uid = requireUserId();
  if (!input.saleId.trim()) throw new Error('Invoice ID is missing.');
  const cleanDate = input.date.trim();
  const monthKey = cleanDate.slice(0, 7);
  const cleanBillNo = input.billNo.trim();
  const cleanBuyer = input.buyerName.trim();

  if (!DATE_REGEX.test(cleanDate)) throw new Error('Enter a valid date (YYYY-MM-DD).');
  if (!MONTH_REGEX.test(monthKey)) throw new Error('Invalid reporting month.');
  if (!cleanBillNo || cleanBillNo.length > 40) throw new Error('Bill no must be 1–40 characters.');
  if (cleanBuyer.length > 100) throw new Error('Party name must be under 100 characters.');
  if (!(input.qtyKg > 0 && input.qtyKg <= 1_000_000)) {
    throw new Error('Quantity must be greater than 0 kg.');
  }
  if (!(input.rate > 0 && input.rate <= 1_000_000)) {
    throw new Error('Rate must be greater than ₹0.');
  }

  const breakdown = calculateInvoice(input.qtyKg, input.rate);
  const docRef = doc(db, 'users', uid, 'sales', input.saleId);

  try {
    await updateDoc(docRef, {
      monthKey,
      date: cleanDate,
      billNo: cleanBillNo,
      buyerName: cleanBuyer,
      qtyKg: breakdown.qtyKg,
      rate: breakdown.rate,
      taxableAmount: breakdown.taxableAmount,
      cgstAmount: breakdown.cgstAmount,
      sgstAmount: breakdown.sgstAmount,
      totalAmount: breakdown.totalAmount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docRef.path);
  }
}

export async function deleteSale(saleId: string): Promise<void> {
  const uid = requireUserId();
  if (!saleId.trim()) throw new Error('Invoice ID is missing.');
  const docRef = doc(db, 'users', uid, 'sales', saleId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docRef.path);
  }
}

export async function saveSellerProfile(input: {
  existingProfile: SellerProfile | null;
  businessName: string;
  gstin: string;
  address: string;
  defaultRate: number;
  billPrefix: string;
  hsnCode: string;
}): Promise<void> {
  const uid = requireUserId();
  const cleanName = input.businessName.trim();
  const cleanGstin = input.gstin.trim().toUpperCase();
  const cleanAddress = input.address.trim();
  const cleanPrefix = input.billPrefix.trim();
  const cleanHsn = input.hsnCode.trim() || '0902';

  if (!cleanName || cleanName.length > 120) {
    throw new Error('Business name must be 1–120 characters.');
  }
  if (cleanGstin.length > 15) throw new Error('GSTIN must be at most 15 characters.');
  if (cleanAddress.length > 200) throw new Error('Address must be under 200 characters.');
  if (!(input.defaultRate >= 0 && input.defaultRate <= 100_000)) {
    throw new Error('Default rate must be between ₹0 and ₹1,00,000.');
  }
  if (cleanPrefix.length > 20) throw new Error('Bill prefix must be under 20 characters.');
  if (cleanHsn.length > 16) throw new Error('HSN code must be under 16 characters.');

  const docRef = doc(db, 'users', uid);

  try {
    if (!input.existingProfile) {
      await setDoc(docRef, {
        userId: uid,
        businessName: cleanName,
        gstin: cleanGstin,
        address: cleanAddress,
        defaultRate: input.defaultRate,
        billPrefix: cleanPrefix,
        hsnCode: cleanHsn,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        businessName: cleanName,
        gstin: cleanGstin,
        address: cleanAddress,
        defaultRate: input.defaultRate,
        billPrefix: cleanPrefix,
        hsnCode: cleanHsn,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      input.existingProfile ? OperationType.UPDATE : OperationType.CREATE,
      docRef.path,
    );
  }
}

export async function saveItcMonth(input: {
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
}): Promise<void> {
  const uid = requireUserId();
  if (!MONTH_REGEX.test(input.monthKey)) throw new Error('Invalid reporting month.');
  if (input.openingIgst < 0 || input.openingCgst < 0 || input.openingSgst < 0) {
    throw new Error('Opening ITC values cannot be negative.');
  }
  if (input.rcmTaxableAmount < 0 || input.rcmIgstAmount < 0) {
    throw new Error('RCM freight amounts cannot be negative.');
  }

  const docRef = doc(db, 'users', uid, 'itcMonths', input.monthKey);
  try {
    await setDoc(docRef, {
      userId: uid,
      monthKey: input.monthKey,
      openingIgst: input.openingIgst,
      openingCgst: input.openingCgst,
      openingSgst: input.openingSgst,
      rcmDate: input.rcmDate.trim().slice(0, 10),
      rcmBillNo: input.rcmBillNo.trim().slice(0, 40),
      rcmSupplierName: input.rcmSupplierName.trim().slice(0, 100),
      rcmTaxableAmount: input.rcmTaxableAmount,
      rcmIgstAmount: input.rcmIgstAmount,
      rcmNotes: input.rcmNotes.trim().slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docRef.path);
  }
}

export async function savePurchase(input: {
  existingId: string | null;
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
}): Promise<void> {
  const uid = requireUserId();
  const cleanDate = input.invoiceDate.trim();
  const cleanMonth = cleanDate.slice(0, 7);
  const cleanSupplier = input.supplierName.trim();
  const cleanInvNo = input.invoiceNo.trim();
  const cleanGstin = input.supplierGstin.trim().toUpperCase();

  if (!DATE_REGEX.test(cleanDate)) throw new Error('Enter a valid invoice date (YYYY-MM-DD).');
  if (!MONTH_REGEX.test(cleanMonth)) throw new Error('Invalid reporting month.');
  if (!cleanSupplier || cleanSupplier.length > 120) throw new Error('Enter supplier name.');
  if (!cleanInvNo || cleanInvNo.length > 40) throw new Error('Enter invoice number.');
  if (cleanGstin.length > 15) throw new Error('GSTIN must be at most 15 characters.');
  if (
    input.taxableValue < 0 ||
    input.igstAmount < 0 ||
    input.cgstAmount < 0 ||
    input.sgstAmount < 0
  ) {
    throw new Error('Amounts cannot be negative.');
  }

  const colRef = collection(db, 'users', uid, 'purchases');
  const docRef = input.existingId?.trim()
    ? doc(colRef, input.existingId.trim())
    : doc(colRef);

  const resolvedInvoiceValue =
    input.invoiceValue > 0
      ? input.invoiceValue
      : input.taxableValue + input.igstAmount + input.cgstAmount + input.sgstAmount;

  try {
    await setDoc(docRef, {
      userId: uid,
      monthKey: cleanMonth,
      supplierGstin: cleanGstin,
      supplierName: cleanSupplier,
      invoiceNo: cleanInvNo,
      invoiceDate: cleanDate,
      invoiceType: (input.invoiceType.trim() || 'Regular').slice(0, 30),
      placeOfSupply: (input.placeOfSupply.trim() || 'Jharkhand').slice(0, 50),
      taxableValue: input.taxableValue,
      igstAmount: input.igstAmount,
      cgstAmount: input.cgstAmount,
      sgstAmount: input.sgstAmount,
      invoiceValue: resolvedInvoiceValue,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      input.existingId?.trim() ? OperationType.UPDATE : OperationType.CREATE,
      docRef.path,
    );
  }
}

export async function deletePurchase(purchaseId: string): Promise<void> {
  const uid = requireUserId();
  if (!purchaseId.trim()) throw new Error('Purchase ID missing.');
  const docRef = doc(db, 'users', uid, 'purchases', purchaseId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docRef.path);
  }
}
