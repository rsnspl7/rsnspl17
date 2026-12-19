import type { User } from 'firebase/auth';
import {
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  LayoutList,
  Loader2,
  Plus,
  Search,
  Table2,
  UserCircle,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { extractFriendlyFirestoreMessage } from '../data/firestoreErrorHandler';
import {
  calculateRcmIgst,
  computeItcReconciliation,
  computeSummary,
  currentMonthKey,
  defaultDateForMonth,
  formatDisplayDate,
  formatFinancialYear,
  formatInrSmart,
  formatMonthTitle,
  formatQtyWithUnit,
  getFinancialYearShort,
  shiftMonth,
  suggestNextBillNo,
} from '../data/gstCalculator';
import {
  EMPTY_SUMMARY,
  RegisterViewMode,
  type ItcMonthRecord,
  type PurchaseItcEntry,
  type SaleEntry,
  type SellerProfile,
  type SheetUploadUiState,
  type UploadedSheetInfo,
} from '../data/models';
import {
  addSale,
  deletePurchase,
  deleteSale,
  fetchBillNumbersForFinancialYear,
  observeItcMonth,
  observePurchasesForMonth,
  observeSalesForMonth,
  observeSellerProfile,
  saveItcMonth,
  savePurchase,
  saveSellerProfile,
  updateSale,
} from '../data/salesRepository';
import {
  buildCsvString,
  buildFileName,
  CSV_MIME_TYPE,
  downloadXlsx,
} from '../export/excelExportWriter';
import { uploadMonthRegisterToGoogleSheets } from '../export/googleSheetsUploader';
import {
  getUploadedSheetInfo,
  sanitizeSheetUrl,
  saveUploadedSheetInfo,
} from '../export/uploadedSheetsStore';
import {
  authorizeGoogleDrive,
  getCachedDriveAccessToken,
  signOutUser,
} from '../lib/firebase';
import { BrandEmblem } from './AuthScreen';
import { BusinessSettingsSheet } from './BusinessSettingsSheet';
import { ConfirmDialog } from './ConfirmDialog';
import { GoogleSheetUploadSheet } from './GoogleSheetUploadSheet';
import { RegisterTable } from './RegisterTable';
import { SaleEditorSheet } from './SaleEditorSheet';
import { SalesCardList } from './SalesCardList';
import { TopTaxAndItcMatrixCard } from './TopTaxAndItcMatrixCard';

interface SalesRegisterScreenProps {
  user: User;
}

type SalesLoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: SaleEntry[] };

export function SalesRegisterScreen({ user }: SalesRegisterScreenProps) {
  const userId = user.uid;
  const userEmail = user.email ?? '';

  const [selectedMonthKey, setSelectedMonthKey] = useState(() => currentMonthKey());
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<RegisterViewMode>(RegisterViewMode.TABLE);
  const [retryCounter, setRetryCounter] = useState(0);

  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [salesState, setSalesState] = useState<SalesLoadState>({ status: 'loading' });
  const [itcRecord, setItcRecord] = useState<ItcMonthRecord | null>(null);
  const [purchases, setPurchases] = useState<PurchaseItcEntry[]>([]);
  const [fyBillCache, setFyBillCache] = useState<Record<string, Array<{ billNo: string }>>>({});
  const [isSaving, setIsSaving] = useState(false);

  const [showEditorSheet, setShowEditorSheet] = useState(false);
  const [editingEntry, setEditingEntry] = useState<SaleEntry | null>(null);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<SaleEntry | null>(null);
  const [showExportSheet, setShowExportSheet] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);

  const [lastUploadedSheet, setLastUploadedSheet] = useState<UploadedSheetInfo | null>(() =>
    getUploadedSheetInfo(userId, currentMonthKey()),
  );
  const [sheetUploadState, setSheetUploadState] = useState<SheetUploadUiState>({ status: 'idle' });
  const [emptyImgFailed, setEmptyImgFailed] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const rcmInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Load last uploaded Google Sheet metadata whenever user/month changes
  useEffect(() => {
    setLastUploadedSheet(getUploadedSheetInfo(userId, selectedMonthKey));
  }, [userId, selectedMonthKey]);

  // Firestore listener: Seller profile
  useEffect(() => {
    return observeSellerProfile(
      userId,
      (next) => setProfile(next),
      (err) => {
        console.warn('Unable to observe seller profile', err);
      },
    );
  }, [userId, retryCounter]);

  // Firestore listeners: Sales, ITC month record, Purchases
  useEffect(() => {
    setSalesState({ status: 'loading' });
    const unsubSales = observeSalesForMonth(
      userId,
      selectedMonthKey,
      (entries) => setSalesState({ status: 'success', data: entries }),
      (err) =>
        setSalesState({
          status: 'error',
          message: extractFriendlyFirestoreMessage(err, 'Unable to load sales register.'),
        }),
    );
    const unsubItc = observeItcMonth(
      userId,
      selectedMonthKey,
      (rec) => setItcRecord(rec),
      (err) => {
        console.warn('Unable to observe ITC month record', err);
        setItcRecord(null);
      },
    );
    const unsubPurchases = observePurchasesForMonth(
      userId,
      selectedMonthKey,
      (items) => setPurchases(items),
      (err) => {
        console.warn('Unable to observe purchases', err);
        setPurchases([]);
      },
    );
    return () => {
      unsubSales();
      unsubItc();
      unsubPurchases();
    };
  }, [userId, selectedMonthKey, retryCounter]);

  const allSales = useMemo(
    () => (salesState.status === 'success' ? salesState.data : []),
    [salesState],
  );

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allSales;
    return allSales.filter(
      (entry) =>
        entry.billNo.toLowerCase().includes(q) ||
        entry.buyerName.toLowerCase().includes(q) ||
        formatDisplayDate(entry.date).toLowerCase().includes(q),
    );
  }, [allSales, searchQuery]);

  const summary = useMemo(
    () => (salesState.status === 'success' ? computeSummary(salesState.data) : EMPTY_SUMMARY),
    [salesState],
  );

  const itcReconciliation = useMemo(
    () => computeItcReconciliation(summary, itcRecord, purchases),
    [summary, itcRecord, purchases],
  );

  const selectedFyKey = useMemo(
    () => getFinancialYearShort(selectedMonthKey),
    [selectedMonthKey],
  );

  // One-time load of bill numbers across the selected financial year for cross-month continuity
  useEffect(() => {
    if (!selectedFyKey || fyBillCache[selectedFyKey]) return;
    let cancelled = false;
    void fetchBillNumbersForFinancialYear(userId, selectedMonthKey).then((rows) => {
      if (!cancelled) {
        setFyBillCache((prev) => ({ ...prev, [selectedFyKey]: rows }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId, selectedFyKey, selectedMonthKey, retryCounter, fyBillCache]);

  const defaultDate = useMemo(() => defaultDateForMonth(selectedMonthKey), [selectedMonthKey]);
  const rawBillPrefix = profile?.billPrefix || 'RS/26-27/';
  const fyExistingEntries = useMemo(
    () => fyBillCache[selectedFyKey] ?? [],
    [fyBillCache, selectedFyKey],
  );
  const suggestedBillNo = useMemo(
    () =>
      suggestNextBillNo(allSales, rawBillPrefix, {
        monthKey: selectedMonthKey,
        fyExistingEntries,
      }),
    [allSales, rawBillPrefix, selectedMonthKey, fyExistingEntries],
  );

  function focusInlineRcm() {
    rcmInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    rcmInputRef.current?.focus();
  }

  async function handleSaveSale(
    date: string,
    billNo: string,
    buyerName: string,
    qtyKg: number,
    rate: number,
    keepOpenForNext: boolean,
    onError: (msg: string) => void,
  ) {
    setIsSaving(true);
    try {
      if (!editingEntry) {
        await addSale({ date, billNo, buyerName, qtyKg, rate });
      } else {
        await updateSale({
          saleId: editingEntry.id,
          date,
          billNo,
          buyerName,
          qtyKg,
          rate,
        });
      }
      const savedMonth = date.trim().slice(0, 7);
      const savedFyKey = getFinancialYearShort(savedMonth);
      if (savedFyKey) {
        setFyBillCache((prev) => {
          if (!prev[savedFyKey]) return prev;
          if (editingEntry) {
            const next = { ...prev };
            delete next[savedFyKey];
            return next;
          }
          return { ...prev, [savedFyKey]: [...prev[savedFyKey], { billNo }] };
        });
      }
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(savedMonth) && savedMonth !== selectedMonthKey) {
        setSelectedMonthKey(savedMonth);
      }
      showToast(!editingEntry ? `Invoice ${billNo} added.` : `Invoice ${billNo} updated.`);
      if (!keepOpenForNext) {
        setShowEditorSheet(false);
      }
    } catch (err) {
      onError(extractFriendlyFirestoreMessage(err, 'Failed to save invoice.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteSale(entry: SaleEntry, closeEditor: boolean) {
    setIsSaving(true);
    try {
      await deleteSale(entry.id);
      const deletedFyKey = getFinancialYearShort(entry.monthKey || entry.date.slice(0, 7));
      if (deletedFyKey) {
        setFyBillCache((prev) => {
          if (!prev[deletedFyKey]) return prev;
          const next = { ...prev };
          delete next[deletedFyKey];
          return next;
        });
      }
      showToast(`Invoice ${entry.billNo} deleted.`);
      if (closeEditor) setShowEditorSheet(false);
    } catch (err) {
      showToast(extractFriendlyFirestoreMessage(err, 'Unable to delete invoice.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveRcmTaxable(taxable: number) {
    const safeTaxable = Math.max(0, taxable);
    const igst = calculateRcmIgst(safeTaxable, 5.0);
    setIsSaving(true);
    try {
      await saveItcMonth({
        monthKey: selectedMonthKey,
        openingIgst: itcRecord?.openingIgst ?? 0,
        openingCgst: itcRecord?.openingCgst ?? 0,
        openingSgst: itcRecord?.openingSgst ?? 0,
        rcmDate: itcRecord?.rcmDate?.trim() || defaultDate,
        rcmBillNo: itcRecord?.rcmBillNo?.trim() || 'RCM-GTA',
        rcmSupplierName: itcRecord?.rcmSupplierName?.trim() || 'Freight Service (GTA)',
        rcmTaxableAmount: safeTaxable,
        rcmIgstAmount: igst,
        rcmNotes: itcRecord?.rcmNotes ?? '',
      });
      showToast('ITC & RCM updated.');
    } catch (err) {
      showToast(extractFriendlyFirestoreMessage(err, 'Unable to save RCM amount.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveOpeningItc(cgst: number, sgst: number, igst: number) {
    setIsSaving(true);
    try {
      await saveItcMonth({
        monthKey: selectedMonthKey,
        openingIgst: Math.max(0, igst),
        openingCgst: Math.max(0, cgst),
        openingSgst: Math.max(0, sgst),
        rcmDate: itcRecord?.rcmDate ?? '',
        rcmBillNo: itcRecord?.rcmBillNo ?? '',
        rcmSupplierName: itcRecord?.rcmSupplierName ?? '',
        rcmTaxableAmount: itcRecord?.rcmTaxableAmount ?? 0,
        rcmIgstAmount: itcRecord?.rcmIgstAmount ?? 0,
        rcmNotes: itcRecord?.rcmNotes ?? '',
      });
      showToast('ITC & RCM updated.');
    } catch (err) {
      showToast(extractFriendlyFirestoreMessage(err, 'Unable to save Opening ITC.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveMonthItcDirect(cgst: number, sgst: number, igst: number) {
    const directId = `direct_${selectedMonthKey}`;
    const safeCgst = Math.max(0, cgst);
    const safeSgst = Math.max(0, sgst);
    const safeIgst = Math.max(0, igst);
    const staleIds = purchases
      .map((p) => p.id)
      .filter((id) => id.trim().length > 0 && id !== directId);

    setIsSaving(true);
    try {
      await savePurchase({
        existingId: directId,
        monthKey: selectedMonthKey,
        supplierGstin: '',
        supplierName: 'ITC during month',
        invoiceNo: 'MONTH-ITC',
        invoiceDate: `${selectedMonthKey}-01`,
        invoiceType: 'Direct',
        placeOfSupply: '',
        taxableValue: 0,
        igstAmount: safeIgst,
        cgstAmount: safeCgst,
        sgstAmount: safeSgst,
        invoiceValue: safeIgst + safeCgst + safeSgst,
      });
      for (const staleId of staleIds) {
        await deletePurchase(staleId);
      }
      showToast('ITC during month updated.');
    } catch (err) {
      showToast(extractFriendlyFirestoreMessage(err, 'Unable to save ITC during month.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveProfile(
    businessName: string,
    gstin: string,
    address: string,
    defaultRate: number,
    prefix: string,
    hsnCode: string,
    onError: (msg: string) => void,
  ) {
    setIsSaving(true);
    try {
      await saveSellerProfile({
        existingProfile: profile,
        businessName,
        gstin,
        address,
        defaultRate,
        billPrefix: prefix,
        hsnCode,
      });
      showToast('Seller profile saved.');
      setShowSettingsSheet(false);
    } catch (err) {
      onError(extractFriendlyFirestoreMessage(err, 'Failed to save profile.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleGoogleSheetUpload(updateExisting: boolean) {
    if (allSales.length === 0) {
      setSheetUploadState({
        status: 'error',
        message: 'Add at least one invoice before uploading.',
      });
      return;
    }

    const targetId = updateExisting ? lastUploadedSheet?.spreadsheetId ?? null : null;
    setSheetUploadState({
      status: 'in_progress',
      label: targetId ? 'Updating Google Sheet…' : 'Creating Google Sheet…',
    });

    try {
      let token = getCachedDriveAccessToken();
      if (!token) {
        setSheetUploadState({ status: 'in_progress', label: 'Connecting to Google Drive…' });
        token = await authorizeGoogleDrive();
        setSheetUploadState({
          status: 'in_progress',
          label: targetId ? 'Updating Google Sheet…' : 'Creating Google Sheet…',
        });
      }

      let result = await uploadMonthRegisterToGoogleSheets({
        accessToken: token,
        monthKey: selectedMonthKey,
        entries: allSales,
        profile,
        existingSpreadsheetId: targetId,
        itcRecord,
        purchases,
      });

      // If cached token expired or lacked scope, re-authorize once via popup and retry
      if (!result.ok && result.isAuthError) {
        setSheetUploadState({ status: 'in_progress', label: 'Refreshing Google Drive access…' });
        const freshToken = await authorizeGoogleDrive();
        setSheetUploadState({
          status: 'in_progress',
          label: targetId ? 'Updating Google Sheet…' : 'Creating Google Sheet…',
        });
        result = await uploadMonthRegisterToGoogleSheets({
          accessToken: freshToken,
          monthKey: selectedMonthKey,
          entries: allSales,
          profile,
          existingSpreadsheetId: targetId,
          itcRecord,
          purchases,
        });
      }

      if (result.ok) {
        saveUploadedSheetInfo(userId, selectedMonthKey, result.sheet);
        setLastUploadedSheet(result.sheet);
        setSheetUploadState({
          status: 'success',
          sheet: result.sheet,
          wasUpdated: result.wasUpdated,
        });
        showToast(result.wasUpdated ? 'Google Sheet updated!' : 'Uploaded to Google Sheets!');
      } else {
        setSheetUploadState({ status: 'error', message: result.message });
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setSheetUploadState({
          status: 'error',
          message: 'Google Drive permission was cancelled.',
        });
      } else {
        setSheetUploadState({
          status: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Google Drive authorization failed. Please try again.',
        });
      }
    }
  }

  function handleOpenSheet(sheet: UploadedSheetInfo) {
    const safeUrl = sanitizeSheetUrl(sheet.webViewLink, sheet.spreadsheetId);
    if (!safeUrl) {
      showToast('Invalid Google Sheet link.');
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = safeUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }

  async function handleShareLink(sheet: UploadedSheetInfo) {
    const safeUrl = sanitizeSheetUrl(sheet.webViewLink, sheet.spreadsheetId);
    if (!safeUrl) {
      showToast('Invalid Google Sheet link.');
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({
          title: `GST Sales Register - ${formatMonthTitle(selectedMonthKey)}`,
          text: sheet.title,
          url: safeUrl,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(safeUrl);
      showToast('Google Sheet link copied to clipboard.');
    } catch {
      showToast('Unable to copy link automatically.');
    }
  }

  function handleDownloadXlsx() {
    try {
      downloadXlsx(selectedMonthKey, allSales, profile, itcRecord, purchases);
      showToast('Excel (.xlsx) downloaded.');
    } catch (err) {
      showToast(err instanceof Error ? `Export failed: ${err.message}` : 'Export failed.');
    }
  }

  function handleDownloadCsv() {
    try {
      const csv = buildCsvString(selectedMonthKey, allSales, profile);
      const fileName = buildFileName(selectedMonthKey, profile?.businessName ?? '', 'csv');
      const blob = new Blob([csv], { type: `${CSV_MIME_TYPE};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('CSV downloaded.');
    } catch (err) {
      showToast(err instanceof Error ? `Export failed: ${err.message}` : 'Export failed.');
    }
  }

  async function handleSignOut() {
    setShowSettingsSheet(false);
    try {
      await signOutUser();
    } catch {
      showToast('Unable to sign out right now.');
    }
  }

  return (
    <div className="h-screen w-full flex flex-col bg-[var(--color-background)] text-[var(--color-on-background)] overflow-hidden">
      {/* Scrollable main register body */}
      <main className="flex-1 overflow-y-auto">
        <div className="w-full max-w-[1280px] mx-auto px-1.5 sm:px-5 pt-1 pb-4 space-y-1.5">
          {/* Centered Brand Header: Settings — RAJESH [leaf] STORE — Upload */}
          <header className="flex items-center justify-between py-1">
            <button
              type="button"
              onClick={() => setShowSettingsSheet(true)}
              aria-label="Business profile and settings"
              data-testid="open-settings-button"
              className="p-2 rounded-full text-[var(--color-on-background)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <UserCircle className="w-6 h-6" />
            </button>

            <div className="flex-1 flex justify-center">
              <BrandEmblem
                size={40}
                textClass="text-[20px] sm:text-[24px]"
                textColor="text-[var(--color-primary)]"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setSheetUploadState({ status: 'idle' });
                setShowExportSheet(true);
              }}
              aria-label="Upload to Google Sheets or download Excel"
              data-testid="open-export-button"
              className="p-2 rounded-full text-[var(--color-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <CloudUpload className="w-6 h-6" />
            </button>
          </header>

          {/* Compact Month Selector Strip */}
          <div className="rounded-[14px] border border-[var(--color-outline-variant)] bg-[var(--color-surface)] flex items-center justify-between px-0.5 py-0.5">
            <button
              type="button"
              onClick={() => setSelectedMonthKey((k) => shiftMonth(k, -1))}
              aria-label="Previous month"
              data-testid="prev-month-button"
              className="p-2 rounded-xl text-[var(--color-on-surface)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={() => setSelectedMonthKey(currentMonthKey())}
              title="Jump to current month"
              className="flex items-baseline gap-2 px-3 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <span className="font-display text-[19px] sm:text-[20px] font-bold text-[var(--color-on-surface)]">
                {formatMonthTitle(selectedMonthKey)}
              </span>
              <span className="text-[13px] sm:text-[14px] font-semibold text-[var(--color-secondary)]">
                {formatFinancialYear(selectedMonthKey)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedMonthKey((k) => shiftMonth(k, 1))}
              aria-label="Next month"
              data-testid="next-month-button"
              className="p-2 rounded-xl text-[var(--color-on-surface)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Top Tax & ITC Matrix */}
          <TopTaxAndItcMatrixCard
            monthKey={selectedMonthKey}
            summary={summary}
            reconciliation={itcReconciliation}
            rcmInputRef={rcmInputRef}
            onSaveRcmTaxable={(taxable) => void handleSaveRcmTaxable(taxable)}
            onSaveOpeningItc={(c, s, i) => void handleSaveOpeningItc(c, s, i)}
            onSaveMonthItc={(c, s, i) => void handleSaveMonthItcDirect(c, s, i)}
          />

          {/* Main Register Area */}
          <section className="pt-0.5">
            {salesState.status === 'loading' ? (
              <div className="py-16 flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[var(--color-primary)]" />
              </div>
            ) : salesState.status === 'error' ? (
              <div className="py-12 px-6 text-center space-y-2">
                <h2 className="text-[16px] font-semibold text-[var(--color-error)]">
                  Couldn&apos;t load monthly register
                </h2>
                <p className="text-[13px] text-[var(--color-on-surface-variant)] max-w-md mx-auto">
                  {salesState.message}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setRetryCounter((n) => n + 1)}
                    className="h-10 px-5 rounded-[12px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[14px] font-semibold cursor-pointer hover:opacity-95"
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : salesState.data.length === 0 ? (
              <div className="py-8 px-6 flex flex-col items-center text-center">
                {!emptyImgFailed && (
                  <img
                    src="/images/img_empty_ledger_1797612032239.jpg"
                    alt="Empty tea ledger"
                    referrerPolicy="no-referrer"
                    onError={() => setEmptyImgFailed(true)}
                    className="w-40 h-40 rounded-2xl object-cover shadow-sm border border-[var(--color-outline-variant)]"
                  />
                )}
                <h2 className="mt-4 font-display text-[20px] font-semibold text-[var(--color-on-surface)]">
                  No invoices for {formatMonthTitle(selectedMonthKey)}
                </h2>
                <p className="mt-1 text-[13px] text-[var(--color-on-surface-variant)] max-w-sm">
                  Tap Add Sale below to record your first tea leaf bill with automatic 2.5% CGST
                  and SGST calculation.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEntry(null);
                    setShowEditorSheet(true);
                  }}
                  className="mt-4 h-11 px-5 rounded-[12px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add First Sale</span>
                </button>
              </div>
            ) : filteredSales.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-2">
                <p className="text-[16px] font-semibold text-[var(--color-on-surface)]">
                  No matching invoices
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[14px] font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                >
                  Clear search
                </button>
              </div>
            ) : viewMode === RegisterViewMode.TABLE ? (
              <RegisterTable
                entries={filteredSales}
                itcRecord={itcRecord}
                onEditRcm={focusInlineRcm}
                onEditSale={(entry) => {
                  setEditingEntry(entry);
                  setShowEditorSheet(true);
                }}
                onDeleteSale={(entry) => setPendingDeleteEntry(entry)}
              />
            ) : (
              <SalesCardList
                entries={filteredSales}
                itcRecord={itcRecord}
                onEditRcm={focusInlineRcm}
                onEditSale={(entry) => {
                  setEditingEntry(entry);
                  setShowEditorSheet(true);
                }}
                onDeleteSale={(entry) => setPendingDeleteEntry(entry)}
              />
            )}
          </section>
        </div>
      </main>

      {/* Toast notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-50 rounded-[12px] bg-[#181C19] dark:bg-[#E3E7E3] text-white dark:text-[#111714] px-4 py-2.5 text-[13px] font-medium shadow-lg max-w-[92vw] truncate"
        >
          {toastMessage}
        </div>
      )}

      {/* Sticky Bottom Action Bar: Search + View Toggle + Add Sale */}
      <footer className="shrink-0 bg-[var(--color-surface)] border-t border-[var(--color-outline-variant)] shadow-[0_-2px_10px_rgba(0,0,0,0.04)]">
        <div className="w-full max-w-[1280px] mx-auto px-2 sm:px-5 py-1.5 flex items-center gap-1.5 sm:gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--color-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bill or party…"
              data-testid="search-sales-input"
              className="w-full h-[46px] rounded-[12px] border border-[var(--color-outline-variant)] bg-[var(--color-background)] pl-9 pr-8 text-[14px] text-[var(--color-on-surface)] placeholder:text-[var(--color-on-surface-variant)] focus:outline-none focus:border-[var(--color-primary)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="p-1 rounded-full text-[var(--color-on-surface-variant)] hover:bg-black/5 dark:hover:bg-white/10 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              setViewMode((m) =>
                m === RegisterViewMode.TABLE ? RegisterViewMode.CARDS : RegisterViewMode.TABLE,
              )
            }
            aria-label={
              viewMode === RegisterViewMode.TABLE ? 'Switch to card view' : 'Switch to table view'
            }
            data-testid="toggle-view-mode-button"
            className="w-[46px] h-[46px] rounded-[12px] border border-[var(--color-outline-variant)] bg-[var(--color-background)] text-[var(--color-primary)] flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            {viewMode === RegisterViewMode.TABLE ? (
              <LayoutList className="w-5 h-5" />
            ) : (
              <Table2 className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingEntry(null);
              setShowEditorSheet(true);
            }}
            data-testid="add-sale-fab"
            className="h-[46px] px-4 rounded-[12px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[14px] font-semibold flex items-center gap-1 hover:opacity-95 cursor-pointer shrink-0"
          >
            <Plus className="w-5 h-5" />
            <span>Add</span>
          </button>
        </div>
      </footer>

      {/* Sale Editor Sheet */}
      {showEditorSheet && (
        <SaleEditorSheet
          editingEntry={editingEntry}
          monthSummary={summary}
          defaultDate={defaultDate}
          suggestedBillNo={suggestedBillNo}
          billPrefix={rawBillPrefix}
          fyExistingEntries={fyExistingEntries}
          defaultRate={profile?.defaultRate ?? 0}
          isSaving={isSaving}
          onDismiss={() => setShowEditorSheet(false)}
          onSave={(date, billNo, buyerName, qtyKg, rate, keepOpenForNext, onError) => {
            void handleSaveSale(date, billNo, buyerName, qtyKg, rate, keepOpenForNext, onError);
          }}
          onDelete={
            editingEntry
              ? (entry) => {
                  void handleDeleteSale(entry, true);
                }
              : undefined
          }
        />
      )}

      {/* Confirm delete directly from Table or Card view */}
      <ConfirmDialog
        open={pendingDeleteEntry !== null}
        title="Delete invoice?"
        body={
          pendingDeleteEntry
            ? `Delete bill ${pendingDeleteEntry.billNo} (${formatQtyWithUnit(pendingDeleteEntry.qtyKg)} · ${formatInrSmart(pendingDeleteEntry.totalAmount)})?`
            : ''
        }
        confirmLabel="Delete"
        destructive
        confirmTestId="confirm-delete-sale-button"
        onConfirm={() => {
          const target = pendingDeleteEntry;
          setPendingDeleteEntry(null);
          if (target) void handleDeleteSale(target, false);
        }}
        onCancel={() => setPendingDeleteEntry(null)}
      />

      {/* Google Sheets & Excel Export Sheet */}
      {showExportSheet && (
        <GoogleSheetUploadSheet
          monthKey={selectedMonthKey}
          summary={summary}
          businessName={profile?.businessName ?? ''}
          hsnCode={profile?.hsnCode ?? '0902'}
          userEmail={userEmail}
          lastUploaded={lastUploadedSheet}
          uploadState={sheetUploadState}
          onDismiss={() => {
            setShowExportSheet(false);
            setSheetUploadState({ status: 'idle' });
          }}
          onUploadNew={() => void handleGoogleSheetUpload(false)}
          onUpdateExisting={() => void handleGoogleSheetUpload(true)}
          onOpenSheet={handleOpenSheet}
          onShareLink={(sheet) => void handleShareLink(sheet)}
          onDownloadXlsx={handleDownloadXlsx}
          onDownloadCsv={handleDownloadCsv}
        />
      )}

      {/* Business Settings Sheet */}
      {showSettingsSheet && (
        <BusinessSettingsSheet
          profile={profile}
          userEmail={userEmail}
          isSaving={isSaving}
          onDismiss={() => setShowSettingsSheet(false)}
          onSaveProfile={(name, gstin, address, defaultRate, prefix, hsn, onError) => {
            void handleSaveProfile(name, gstin, address, defaultRate, prefix, hsn, onError);
          }}
          onSignOut={() => void handleSignOut()}
        />
      )}
    </div>
  );
}
