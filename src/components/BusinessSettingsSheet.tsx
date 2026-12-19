import { Loader2, LogOut, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatRateClean } from '../data/gstCalculator';
import type { SellerProfile } from '../data/models';
import { PWAInstallButton } from './PWAInstallButton';

interface BusinessSettingsSheetProps {
  profile: SellerProfile | null;
  userEmail: string;
  isSaving: boolean;
  onDismiss: () => void;
  onSaveProfile: (
    businessName: string,
    gstin: string,
    address: string,
    defaultRate: number,
    billPrefix: string,
    hsnCode: string,
    onError: (msg: string) => void,
  ) => void;
  onSignOut: () => void;
}

export function BusinessSettingsSheet({
  profile,
  userEmail,
  isSaving,
  onDismiss,
  onSaveProfile,
  onSignOut,
}: BusinessSettingsSheetProps) {
  const [businessName, setBusinessName] = useState(profile?.businessName ?? '');
  const [gstin, setGstin] = useState(profile?.gstin ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [defaultRateText, setDefaultRateText] = useState(
    profile && profile.defaultRate > 0 ? formatRateClean(profile.defaultRate).replace(/,/g, '') : '',
  );
  const [billPrefix, setBillPrefix] = useState(profile?.billPrefix ?? 'RS/26-27/');
  const [hsnCode, setHsnCode] = useState(profile?.hsnCode ?? '0902');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setBusinessName(profile?.businessName ?? '');
    setGstin(profile?.gstin ?? '');
    setAddress(profile?.address ?? '');
    setDefaultRateText(
      profile && profile.defaultRate > 0
        ? formatRateClean(profile.defaultRate).replace(/,/g, '')
        : '',
    );
    setBillPrefix(profile?.billPrefix ?? 'RS/26-27/');
    setHsnCode(profile?.hsnCode ?? '0902');
  }, [profile]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSaving, onDismiss]);

  function handleSave() {
    const rate = Number.parseFloat(defaultRateText.trim()) || 0;
    if (!businessName.trim()) {
      setFormError('Enter your business name.');
      return;
    }
    if (rate < 0 || rate > 100_000) {
      setFormError('Enter a valid default rate.');
      return;
    }
    setFormError(null);
    onSaveProfile(businessName, gstin, address, rate, billPrefix, hsnCode, (msg) => {
      setFormError(msg);
    });
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Business Profile"
      onClick={() => {
        if (!isSaving) onDismiss();
      }}
    >
      <div
        className="w-full sm:max-w-[500px] max-h-[90vh] rounded-t-[24px] sm:rounded-[24px] bg-[var(--color-surface)] border border-[var(--color-outline-variant)] overflow-y-auto px-5 pt-5 pb-7 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-[24px] font-semibold text-[var(--color-on-surface)] leading-tight">
              Business Profile
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--color-on-surface-variant)]">
              Shown on uploaded Google Sheet headers &amp; used as defaults for new bills.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            disabled={isSaving}
            aria-label="Close settings"
            className="p-1.5 rounded-full text-[var(--color-on-surface-variant)] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <label className="block">
          <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
            Business / Trade Name
          </span>
          <input
            type="text"
            value={businessName}
            maxLength={120}
            placeholder="e.g., Rajesh Store"
            data-testid="profile-business-name-input"
            onChange={(e) => {
              setBusinessName(e.target.value);
              setFormError(null);
            }}
            className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-3 text-[14px] text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
          />
        </label>

        <div className="grid grid-cols-[1.4fr_0.8fr] gap-2.5">
          <label className="block min-w-0">
            <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
              GSTIN (optional)
            </span>
            <input
              type="text"
              value={gstin}
              maxLength={15}
              placeholder="19ABCDE1234F1Z5"
              data-testid="profile-gstin-input"
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-3 text-[14px] uppercase font-mono-tab text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          </label>
          <label className="block min-w-0">
            <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
              HSN Code
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={hsnCode}
              maxLength={16}
              placeholder="0902"
              data-testid="profile-hsn-input"
              onChange={(e) => setHsnCode(e.target.value)}
              className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-3 text-[14px] ledger-num text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          </label>
        </div>

        <label className="block">
          <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
            Garden / Business Address (optional)
          </span>
          <input
            type="text"
            value={address}
            maxLength={200}
            data-testid="profile-address-input"
            onChange={(e) => setAddress(e.target.value)}
            className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-3 text-[14px] text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block min-w-0">
            <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
              Default Rate (₹)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={defaultRateText}
              placeholder="200"
              onChange={(e) => {
                if (/^\d*\.?\d{0,2}$/.test(e.target.value)) setDefaultRateText(e.target.value);
              }}
              className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-3 text-[14px] ledger-num text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          </label>
          <label className="block min-w-0">
            <span className="block text-[11px] font-medium text-[var(--color-on-surface-variant)] mb-1">
              Bill Prefix
            </span>
            <input
              type="text"
              value={billPrefix}
              maxLength={20}
              placeholder="RS/26-27/"
              onChange={(e) => setBillPrefix(e.target.value.toUpperCase())}
              className="w-full h-[46px] rounded-[10px] border border-[var(--color-outline)] bg-transparent px-3 text-[14px] uppercase ledger-num text-[var(--color-on-surface)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          </label>
        </div>

        {formError && (
          <p className="text-[12px] font-medium text-[var(--color-error)]">{formError}</p>
        )}

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          data-testid="save-profile-button"
          className="w-full h-[50px] rounded-[14px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[14px] font-semibold flex items-center justify-center hover:opacity-95 disabled:opacity-60 cursor-pointer"
        >
          {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Save Profile'}
        </button>

        <PWAInstallButton variant="outlined" />

        <div className="h-px bg-[var(--color-outline-variant)] my-1" />

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] text-[var(--color-on-surface-variant)]">Signed in as</div>
            <div className="text-[12px] font-medium text-[var(--color-on-surface)] truncate">
              {userEmail || 'Google Account'}
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            data-testid="sign-out-button"
            className="h-10 px-3.5 rounded-[12px] border text-[13px] font-semibold text-[var(--color-error)] flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            style={{
              borderColor: 'color-mix(in srgb, var(--color-error) 50%, transparent)',
            }}
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
