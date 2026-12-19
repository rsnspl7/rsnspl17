import { formatMonthTitle } from '../data/gstCalculator';
import type {
  ItcMonthRecord,
  PurchaseItcEntry,
  SaleEntry,
  SellerProfile,
  UploadedSheetInfo,
} from '../data/models';
import { XLSX_MIME_TYPE, buildXlsxBytes } from './excelExportWriter';
import { isValidSpreadsheetId, sanitizeSheetUrl } from './uploadedSheetsStore';

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const GOOGLE_SHEET_MIME_TYPE = 'application/vnd.google-apps.spreadsheet';
const MAX_MULTIPART_BYTES = 5 * 1024 * 1024;

export type GoogleSheetUploadResult =
  | { ok: true; sheet: UploadedSheetInfo; wasUpdated: boolean }
  | { ok: false; isAuthError: boolean; message: string };

export function buildSheetTitle(monthKey: string, businessName: string): string {
  const seller = (businessName.trim() || 'Rajesh Store').slice(0, 40);
  const monthLabel = formatMonthTitle(monthKey);
  return `${seller} - GST Sales ${monthLabel}`;
}

export function buildMultipartBody(
  boundary: string,
  title: string,
  xlsxBytes: Uint8Array,
): Uint8Array {
  const metadataJson = JSON.stringify({
    name: title,
    mimeType: GOOGLE_SHEET_MIME_TYPE,
  });
  const encoder = new TextEncoder();
  const crlf = '\r\n';
  const header = encoder.encode(
    `--${boundary}${crlf}` +
      `Content-Type: application/json; charset=UTF-8${crlf}${crlf}` +
      `${metadataJson}${crlf}` +
      `--${boundary}${crlf}` +
      `Content-Type: ${XLSX_MIME_TYPE}${crlf}${crlf}`,
  );
  const footer = encoder.encode(`${crlf}--${boundary}--${crlf}`);
  const out = new Uint8Array(header.length + xlsxBytes.length + footer.length);
  out.set(header, 0);
  out.set(xlsxBytes, header.length);
  out.set(footer, header.length + xlsxBytes.length);
  return out;
}

export function parseDriveErrorMessage(
  httpCode: number,
  responseBody: string,
): { isAuthError: boolean; message: string } {
  let parsedMsg = '';
  try {
    const json = JSON.parse(responseBody) as { error?: { message?: string } };
    parsedMsg = json.error?.message ?? '';
  } catch {
    parsedMsg = '';
  }
  const lower = `${parsedMsg} ${responseBody}`.toLowerCase();

  if (httpCode === 401) {
    return {
      isAuthError: true,
      message: 'Google authorization expired. Please try uploading again.',
    };
  }
  if (httpCode === 403 && (lower.includes('insufficient') || lower.includes('scope'))) {
    return {
      isAuthError: true,
      message: 'Please allow Google Drive access to create your Google Sheet.',
    };
  }
  if (httpCode === 403 && (lower.includes('has not been used') || lower.includes('disabled'))) {
    return {
      isAuthError: false,
      message:
        'Google Drive API is not enabled yet for this project. Enable it in Google Cloud Console and retry.',
    };
  }
  if (httpCode === 403) {
    return {
      isAuthError: false,
      message: parsedMsg || 'Google Drive refused access to create the sheet.',
    };
  }
  if (httpCode === 404) {
    return {
      isAuthError: false,
      message: 'Previously uploaded sheet was not found.',
    };
  }
  if (httpCode >= 500 && httpCode <= 599) {
    return {
      isAuthError: false,
      message: 'Google Drive is temporarily unavailable. Please try again in a moment.',
    };
  }
  return {
    isAuthError: false,
    message: parsedMsg || `Upload failed (HTTP ${httpCode}). Please try again.`,
  };
}

async function sendUploadRequest(params: {
  method: 'POST' | 'PATCH';
  endpoint: string;
  accessToken: string;
  boundary: string;
  body: Uint8Array;
  fallbackTitle: string;
  invoiceCount: number;
  isUpdate: boolean;
}): Promise<
  | { kind: 'ok'; sheet: UploadedSheetInfo; wasUpdated: boolean }
  | { kind: 'not_found' }
  | { kind: 'error'; isAuthError: boolean; message: string }
> {
  try {
    const response = await fetch(params.endpoint, {
      method: params.method,
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': `multipart/related; boundary=${params.boundary}`,
      },
      body: params.body.buffer.slice(params.body.byteOffset, params.body.byteOffset + params.body.byteLength) as ArrayBuffer,
    });
    const text = await response.text();
    if (response.ok) {
      const json = JSON.parse(text) as { id?: string; name?: string; webViewLink?: string };
      const id = (json.id ?? '').trim();
      if (!isValidSpreadsheetId(id)) {
        return {
          kind: 'error',
          isAuthError: false,
          message: 'Google Drive returned an unexpected sheet ID.',
        };
      }
      const name = json.name?.trim() || params.fallbackTitle;
      const safeLink = sanitizeSheetUrl(json.webViewLink, id);
      return {
        kind: 'ok',
        wasUpdated: params.isUpdate,
        sheet: {
          spreadsheetId: id,
          title: name,
          webViewLink: safeLink,
          uploadedAtMillis: Date.now(),
          invoiceCount: params.invoiceCount,
        },
      };
    }
    if (response.status === 404 && params.isUpdate) {
      return { kind: 'not_found' };
    }
    const parsed = parseDriveErrorMessage(response.status, text);
    return { kind: 'error', ...parsed };
  } catch {
    return {
      kind: 'error',
      isAuthError: false,
      message: 'Network error while uploading to Google Sheets. Check your connection and retry.',
    };
  }
}

export async function uploadMonthRegisterToGoogleSheets(params: {
  accessToken: string;
  monthKey: string;
  entries: SaleEntry[];
  profile: SellerProfile | null;
  existingSpreadsheetId?: string | null;
  itcRecord?: ItcMonthRecord | null;
  purchases?: PurchaseItcEntry[];
}): Promise<GoogleSheetUploadResult> {
  if (!params.accessToken.trim()) {
    return {
      ok: false,
      isAuthError: true,
      message: 'Google authorization token missing. Please try again.',
    };
  }
  if (params.entries.length === 0) {
    return {
      ok: false,
      isAuthError: false,
      message: 'Add at least one invoice before uploading.',
    };
  }

  const title = buildSheetTitle(params.monthKey, params.profile?.businessName ?? '');
  const xlsxBytes = buildXlsxBytes(
    params.monthKey,
    params.entries,
    params.profile,
    params.itcRecord ?? null,
    params.purchases ?? [],
  );

  if (xlsxBytes.length > MAX_MULTIPART_BYTES) {
    return {
      ok: false,
      isAuthError: false,
      message: "This month's sheet is too large for direct upload.",
    };
  }

  const randomId = crypto.randomUUID().replace(/-/g, '');
  const boundary = `rajesh_store_${randomId}`;
  const body = buildMultipartBody(boundary, title, xlsxBytes);

  const validExistingId =
    params.existingSpreadsheetId && isValidSpreadsheetId(params.existingSpreadsheetId)
      ? params.existingSpreadsheetId
      : null;

  if (validExistingId) {
    const patchRes = await sendUploadRequest({
      method: 'PATCH',
      endpoint: `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(validExistingId)}?uploadType=multipart&fields=id,name,webViewLink`,
      accessToken: params.accessToken,
      boundary,
      body,
      fallbackTitle: title,
      invoiceCount: params.entries.length,
      isUpdate: true,
    });
    if (patchRes.kind === 'ok') {
      return { ok: true, sheet: patchRes.sheet, wasUpdated: patchRes.wasUpdated };
    }
    if (patchRes.kind === 'error') {
      return { ok: false, isAuthError: patchRes.isAuthError, message: patchRes.message };
    }
  }

  const postRes = await sendUploadRequest({
    method: 'POST',
    endpoint:
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    accessToken: params.accessToken,
    boundary,
    body,
    fallbackTitle: title,
    invoiceCount: params.entries.length,
    isUpdate: false,
  });
  if (postRes.kind === 'ok') {
    return { ok: true, sheet: postRes.sheet, wasUpdated: postRes.wasUpdated };
  }
  if (postRes.kind === 'error') {
    return { ok: false, isAuthError: postRes.isAuthError, message: postRes.message };
  }
  return { ok: false, isAuthError: false, message: 'Google Sheet could not be found.' };
}
