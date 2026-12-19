import { Cloud, Loader2, Percent, Table2 } from 'lucide-react';
import { useState } from 'react';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  onSignIn: () => Promise<void>;
  isSigningIn: boolean;
  errorMessage: string | null;
}

export function BrandEmblem({
  size = 44,
  textClass = 'text-[22px]',
  textColor = 'text-white',
}: {
  size?: number;
  textClass?: string;
  textColor?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex items-center justify-center gap-2">
      <span
        className={`font-display font-extrabold tracking-[0.12em] whitespace-nowrap ${textClass} ${textColor}`}
      >
        RAJESH
      </span>
      <div
        className="rounded-full bg-[#18432F] border-[1.5px] border-[#C9A44C] shadow-md overflow-hidden shrink-0 flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {!imgFailed ? (
          <img
            src="/images/img_rajesh_tea_leaf_1797616788070.jpg"
            alt="Rajesh Store emblem"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover scale-[1.4]"
          />
        ) : (
          <span className="text-[#F2CC78] font-display font-bold text-sm">R</span>
        )}
      </div>
      <span
        className={`font-display font-extrabold tracking-[0.12em] whitespace-nowrap ${textClass} ${textColor}`}
      >
        STORE
      </span>
    </div>
  );
}

export function AuthScreen({ onSignIn, isSigningIn, errorMessage }: AuthScreenProps) {
  const [heroFailed, setHeroFailed] = useState(false);

  return (
    <div className="min-h-screen w-full bg-[var(--color-background)] text-[var(--color-on-background)] flex flex-col">
      {/* Hero plantation image with smooth scrim fading into parchment canvas */}
      <div className="relative w-full h-[280px] sm:h-[320px] shrink-0 overflow-hidden">
        {!heroFailed ? (
          <img
            src="/images/img_auth_hero_1797612032069.jpg"
            alt="Sunlit Darjeeling tea plantation hills"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-b from-[#163A2B] to-[#2D6A4F]" />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to bottom, rgba(18,43,32,0.48) 0%, rgba(18,43,32,0.22) 55%, var(--color-background) 100%)',
          }}
        />
        <div className="absolute top-0 inset-x-0 pt-6 sm:pt-8 px-4 flex justify-center">
          <BrandEmblem size={44} textClass="text-[22px] sm:text-[26px]" textColor="text-white" />
        </div>
      </div>

      {/* Main sign-in content */}
      <div className="flex-1 flex flex-col items-center px-6 pb-10 -mt-2">
        <div className="w-full max-w-[520px] flex flex-col items-start">
          <h1 className="font-display text-[28px] sm:text-[32px] leading-[1.18] tracking-[-0.02em] font-semibold text-[var(--color-on-background)] text-balance">
            Monthly GST Sales Register for Tea Leaf Sellers
          </h1>
          <p className="mt-2.5 text-[15px] leading-[1.55] text-[var(--color-on-surface-variant)]">
            Securely store monthly tea leaf invoices in the cloud and upload filing-ready Google
            Sheets.
          </p>

          <div className="mt-6 w-full rounded-[20px] border border-[var(--color-outline-variant)] bg-[var(--color-surface)] p-[18px] space-y-4">
            <FeatureRow
              icon={<Percent className="w-5 h-5 text-[var(--color-primary)]" />}
              title="Auto 2.5% CGST & SGST"
              subtitle="Instant rounding to exact paise on every kg sold"
            />
            <FeatureRow
              icon={<Table2 className="w-5 h-5 text-[var(--color-primary)]" />}
              title="Direct Google Sheets"
              subtitle="Upload live formulas & GSTR summary straight to Drive"
            />
            <FeatureRow
              icon={<Cloud className="w-5 h-5 text-[var(--color-primary)]" />}
              title="Synced Cloud Register"
              subtitle="Never lose a monthly bill or tax record"
            />
          </div>

          {errorMessage && (
            <div className="mt-3.5 w-full rounded-lg bg-[var(--color-error-container)] px-3.5 py-2.5 text-xs text-[var(--color-on-error-container)]">
              {errorMessage}
            </div>
          )}

          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={isSigningIn}
            data-testid="google-sign-in-button"
            className="gsi-material-button mt-6 w-full h-[54px] rounded-[14px] bg-[var(--color-primary)] text-[var(--color-on-primary)] font-semibold text-[15px] flex items-center justify-center gap-3 hover:opacity-95 disabled:opacity-70 cursor-pointer shadow-sm"
          >
            {isSigningIn ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 48 48" className="w-4 h-4 block" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </span>
                <span>Sign in with Google</span>
              </>
            )}
          </button>
          <p className="mt-3 w-full text-center text-[11px] text-[var(--color-on-surface-variant)]">
            Google Drive access is used only to create and update spreadsheets created by Rajesh
            Store.
          </p>
          <PWAInstallButton variant="outlined" className="mt-3" />
        </div>
      </div>
    </div>
  );
}

function FeatureRow({
  icon,
  title,
  subtitle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-center gap-3.5">
      <div className="w-10 h-10 rounded-full bg-[var(--color-primary-container)] flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-sm font-semibold text-[var(--color-on-surface)]">{title}</div>
        <div className="text-xs text-[var(--color-on-surface-variant)]">{subtitle}</div>
      </div>
    </div>
  );
}
