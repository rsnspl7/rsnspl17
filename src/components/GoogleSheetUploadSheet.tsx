import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatInr,
  formatQtyWithUnit,
  formatSheetHeaderTitle,
} from '../data/gstCalculator';
import type { MonthSummary, SheetUploadUiState, UploadedSheetInfo } from '../data/models';
import { ConfirmDialog } from './ConfirmDialog';

interface GoogleSheetUploadSheetProps {
  monthKey: string;
  summary: MonthSummary;
  businessName: string;
  hsnCode: string;
  userEmail: string;
  lastUploaded: UploadedSheetInfo | null;
  uploadState: SheetUploadUiState;
  onDismiss: () => void;
  onUploadNew: () => void;
  onUpdateExisting: () => void;
  onOpenSheet: (sheet: UploadedSheetInfo) => void;
  onShareLink: (sheet: UploadedSheetInfo) => void;
  onDownloadXlsx: () => void;
  onDownloadCsv: () => void;
}

function formatRelativeTime(timestampMs: number): string {
  const diffMs = Date.now() - timestampMs;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'yesterday';
  return `${days}d ago`;
}

export function GoogleSheetUploadSheet({
  monthKey,
  summary,
  businessName,
  hsnCode,
  userEmail,
  lastUploaded,
  uploadState,
  onDismiss,
  onUploadNew,
  onUpdateExisting,
  onOpenSheet,
  onShareLink,
  onDownloadXlsx,
  onDownloadCsv,
}: GoogleSheetUploadSheetProps) {
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const displayHsn = hsnCode.trim() || '0902';
  const isBusy = uploadState.status === 'in_progress';
  const activeSheet = uploadState.status === 'success' ? uploadState.sheet : lastUploaded;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy && !confirmOverwrite) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBusy, confirmOverwrite, onDismiss]);

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Export to Google Sheets or Excel"
        onClick={() => {
          if (!isBusy) onDismiss();
        }}
      >
        <div
          className="w-full sm:max-w-[500px] max-h-[90vh] rounded-t-[24px] sm:rounded-[24px] bg-[var(--color-surface)] border border-[var(--color-outline-variant)] overflow-y-auto px-5 pt-5 pb-7 shadow-2xl space-y-3"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-[24px] font-semibold text-[var(--color-on-surface)] leading-tight">
                Upload to Google Sheets
              </h2>
              <p className="mt-0.5 text-[14px] text-[var(--color-on-surface-variant)]">
                {formatSheetHeaderTitle(monthKey)} · {businessName.trim() || 'Rajesh Store'}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              disabled={isBusy}
              aria-label="Close export sheet"
              className="p-1.5 rounded-full text-[var(--color-on-surface-variant)] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Checklist summary card */}
          <div
            className="rounded-[14px] border p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--color-summary-strip)',
              borderColor: 'var(--color-summary-strip-border)',
            }}
          >
            <div className="text-[11px] font-bold tracking-wide text-[var(--color-secondary)]">
              READY FOR GOOGLE SHEETS &amp; EXCEL (.XLSX)
            </div>
            <CheckRow text="SL NO · DATE (1-Sep-26) · BILL NO · QTY (Kg) · RATE" />
            <CheckRow text="Peach-shaded cgst @ 2.5% & SGST 2.5% columns" />
            <CheckRow text={`HSN ${displayHsn} summary block + live =SUM / =COUNTA formulas`} />
            <CheckRow text="Tab 2: GSTR-1 / 3B ready GST Summary · Tab 3: Purchases 2B" />
            <div
              className="h-px w-full"
              style={{ backgroundColor: 'var(--color-summary-strip-border)' }}
            />
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium text-[var(--color-on-surface)]">
                {summary.invoiceCount} bills · {formatQtyWithUnit(summary.totalQtyKg)}
              </span>
              <span className="ledger-num font-bold text-[var(--color-primary)]">
                {formatInr(summary.grandTotal)}
              </span>
            </div>
          </div>

          {userEmail && (
            <p className="text-[12px] text-[var(--color-on-surface-variant)] truncate">
              Target Google account: {userEmail}
            </p>
          )}

          {/* Status banners */}
          {uploadState.status === 'success' && (
            <div
              data-testid="sheet-upload-success-banner"
              className="rounded-[14px] border p-3 flex items-center gap-2.5"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--color-primary-container) 65%, transparent)',
                borderColor: 'color-mix(in srgb, var(--color-primary) 40%, transparent)',
              }}
            >
              <CheckCircle2 className="w-5 h-5 text-[var(--color-primary)] shrink-0" />
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[var(--color-on-primary-container)]">
                  {uploadState.wasUpdated ? 'Google Sheet updated' : 'Uploaded to Google Sheets'}
                </div>
                <div className="text-[12px] text-[var(--color-on-primary-container)]/85 truncate">
                  {uploadState.sheet.title}
                </div>
              </div>
            </div>
          )}

          {uploadState.status === 'error' && (
            <div
              data-testid="sheet-upload-error-banner"
              className="rounded-[14px] border p-3 flex items-center gap-2.5"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--color-error-container) 70%, transparent)',
                borderColor: 'color-mix(in srgb, var(--color-error) 40%, transparent)',
              }}
            >
              <AlertCircle className="w-5 h-5 text-[var(--color-error)] shrink-0" />
              <p className="text-[12px] text-[var(--color-on-error-container)]">
                {uploadState.message}
              </p>
            </div>
          )}

          {uploadState.status === 'in_progress' && (
            <div className="rounded-[14px] bg-[var(--color-surface-variant)] p-3 flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--color-primary)] shrink-0" />
              <span className="text-[12px] text-[var(--color-on-surface-variant)]">
                {uploadState.label}
              </span>
            </div>
          )}

          {uploadState.status === 'idle' && lastUploaded && lastUploaded.uploadedAtMillis > 0 && (
            <div className="rounded-[14px] bg-[var(--color-surface-variant)]/65 p-3">
              <div className="text-[13px] font-semibold text-[var(--color-on-surface)]">
                Last uploaded {formatRelativeTime(lastUploaded.uploadedAtMillis)} (
                {lastUploaded.invoiceCount} bills)
              </div>
              <div className="text-[12px] text-[var(--color-on-surface-variant)] truncate">
                {lastUploaded.title}
              </div>
            </div>
          )}

          {summary.invoiceCount === 0 && (
            <p className="text-[12px] text-[var(--color-error)]">
              Add at least one invoice before uploading.
            </p>
          )}

          {/* Primary Google Sheets actions */}
          {activeSheet && uploadState.status === 'success' ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => onOpenSheet(activeSheet)}
                data-testid="open-google-sheet-button"
                className="w-full h-[52px] rounded-[14px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[14px] font-semibold flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer"
              >
                <ExternalLink className="w-5 h-5" />
                <span>Open in Google Sheets</span>
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onShareLink(activeSheet)}
                  data-testid="share-sheet-link-button"
                  className="h-[48px] rounded-[12px] border border-[var(--color-outline)] text-[14px] font-semibold text-[var(--color-primary)] flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Copy Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmOverwrite(true)}
                  disabled={isBusy || summary.invoiceCount === 0}
                  data-testid="update-google-sheet-button"
                  className="h-[48px] rounded-[12px] border border-[var(--color-outline)] text-[14px] font-semibold text-[var(--color-primary)] flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Sync Again</span>
                </button>
              </div>
            </div>
          ) : lastUploaded ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setConfirmOverwrite(true)}
                disabled={isBusy || summary.invoiceCount === 0}
                data-testid="update-google-sheet-button"
                className="w-full h-[52px] rounded-[14px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[14px] font-semibold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="w-5 h-5" />
                <span>Update Existing Sheet</span>
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenSheet(lastUploaded)}
                  disabled={isBusy}
                  data-testid="open-google-sheet-button"
                  className="h-[48px] rounded-[12px] border border-[var(--color-outline)] text-[14px] font-semibold text-[var(--color-primary)] flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open Sheet</span>
                </button>
                <button
                  type="button"
                  onClick={() => onShareLink(lastUploaded)}
                  disabled={isBusy}
                  data-testid="share-sheet-link-button"
                  className="h-[48px] rounded-[12px] border border-[var(--color-outline)] text-[14px] font-semibold text-[var(--color-primary)] flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Copy Link</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onUploadNew}
                disabled={isBusy || summary.invoiceCount === 0}
                data-testid="upload-new-sheet-button"
                className="w-full h-10 rounded-[12px] text-[13px] font-semibold text-[var(--color-primary)] flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Upload as New Sheet</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onUploadNew}
              disabled={isBusy || summary.invoiceCount === 0}
              data-testid="upload-google-sheet-button"
              className="w-full h-[52px] rounded-[14px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[14px] font-semibold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <CloudUpload className="w-5 h-5" />
              <span>Upload New Google Sheet</span>
            </button>
          )}

          {/* Divider */}
          <div className="flex items-center gap-2 pt-1">
            <div className="flex-1 h-px bg-[var(--color-outline-variant)]" />
            <span className="text-[11px] font-bold tracking-wide text-[var(--color-on-surface-variant)]">
              OR DOWNLOAD FILE
            </span>
            <div className="flex-1 h-px bg-[var(--color-outline-variant)]" />
          </div>

          <div className="grid grid-cols-[1.25fr_1fr] gap-2.5">
            <button
              type="button"
              onClick={onDownloadXlsx}
              disabled={isBusy || summary.invoiceCount === 0}
              data-testid="export-save-xlsx-button"
              className="h-[48px] rounded-[12px] border border-[var(--color-outline)] text-[14px] font-semibold text-[var(--color-primary)] flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span className="truncate">Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={onDownloadCsv}
              disabled={isBusy || summary.invoiceCount === 0}
              data-testid="export-save-csv-button"
              className="h-[48px] rounded-[12px] border border-[var(--color-outline)] text-[14px] font-semibold text-[var(--color-primary)] flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span className="truncate">CSV</span>
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-[var(--color-on-surface-variant)]">
            Google Drive access is limited only to sheets created by Rajesh Store. Download the
            Excel (.xlsx) workbook directly for your GST filing software.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOverwrite && !!activeSheet}
        title="Overwrite existing Google Sheet?"
        body={`"${activeSheet?.title ?? 'Your sheet'}" will be replaced with the latest ${summary.invoiceCount} invoices and ITC figures for this month.`}
        confirmLabel="Update Sheet"
        confirmTestId="confirm-overwrite-sheet-button"
        onConfirm={() => {
          setConfirmOverwrite(false);
          onUpdateExisting();
        }}
        onCancel={() => setConfirmOverwrite(false)}
      />
    </>
  );
}

function CheckRow({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2">
      <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
      <span className="text-[12px] text-[var(--color-on-surface)]">{text}</span>
    </div>
  );
}
