import type { UploadedSheetInfo } from '../data/models';

const STORAGE_PREFIX = 'rajesh_store_uploaded_sheets_v1';
const VALID_SHEET_ID = /^[a-zA-Z0-9_-]{10,120}$/;
const ALLOWED_HOSTS = new Set(['docs.google.com', 'drive.google.com']);

export function isValidSpreadsheetId(id: string): boolean {
  return VALID_SHEET_ID.test(id);
}

export function sanitizeSheetUrl(rawUrl: string | null | undefined, fallbackId: string): string {
  if (rawUrl && rawUrl.trim()) {
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol === 'https:' && ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
        return rawUrl.trim();
      }
    } catch {
      // Fallback to canonical Google Sheets URL below
    }
  }
  if (isValidSpreadsheetId(fallbackId)) {
    return `https://docs.google.com/spreadsheets/d/${fallbackId}/edit`;
  }
  return '';
}

function storageKey(userId: string, monthKey: string): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeMonth = monthKey.replace(/[^0-9-]/g, '');
  return `${STORAGE_PREFIX}:${safeUser}:${safeMonth}`;
}

export function getUploadedSheetInfo(userId: string, monthKey: string): UploadedSheetInfo | null {
  if (!userId || !monthKey) return null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId, monthKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UploadedSheetInfo>;
    const id = typeof parsed.spreadsheetId === 'string' ? parsed.spreadsheetId : '';
    if (!isValidSpreadsheetId(id)) return null;
    return {
      spreadsheetId: id,
      title: typeof parsed.title === 'string' ? parsed.title : '',
      webViewLink: sanitizeSheetUrl(parsed.webViewLink, id),
      uploadedAtMillis: typeof parsed.uploadedAtMillis === 'number' ? parsed.uploadedAtMillis : 0,
      invoiceCount: typeof parsed.invoiceCount === 'number' ? parsed.invoiceCount : 0,
    };
  } catch {
    return null;
  }
}

export function saveUploadedSheetInfo(
  userId: string,
  monthKey: string,
  info: UploadedSheetInfo,
): void {
  if (!userId || !monthKey || !isValidSpreadsheetId(info.spreadsheetId)) return;
  try {
    const safeInfo: UploadedSheetInfo = {
      ...info,
      webViewLink: sanitizeSheetUrl(info.webViewLink, info.spreadsheetId),
    };
    window.localStorage.setItem(storageKey(userId, monthKey), JSON.stringify(safeInfo));
  } catch {
    // Ignore storage quota errors
  }
}
