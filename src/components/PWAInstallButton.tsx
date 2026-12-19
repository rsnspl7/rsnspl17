import { Download, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'outlined';
  className?: string;
}

export function PWAInstallButton({
  variant = 'outlined',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const buttonClasses =
    variant === 'primary'
      ? 'w-full h-[46px] rounded-[12px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[13px] font-semibold flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer'
      : 'w-full h-[44px] rounded-[12px] border border-[var(--color-outline)] bg-[var(--color-surface)] text-[var(--color-on-surface)] text-[13px] font-semibold flex items-center justify-center gap-2 hover:bg-[var(--color-surface-variant)] cursor-pointer transition-colors';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        data-testid="pwa-install-button"
        className={`${buttonClasses} ${className}`}
      >
        <Download className="w-4 h-4 text-[var(--color-primary)]" />
        <span>Install Rajesh Store App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          data-testid="pwa-ios-install-button"
          className={`${buttonClasses} ${className}`}
        >
          <Smartphone className="w-4 h-4 text-[var(--color-primary)]" />
          <span>Install on iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install Rajesh Store on iOS"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-[360px] rounded-[20px] bg-[var(--color-surface)] border border-[var(--color-outline-variant)] p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <h3 className="font-display text-[20px] font-semibold text-[var(--color-on-surface)] leading-tight">
                  Add to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close instructions"
                  className="p-1 rounded-full text-[var(--color-on-surface-variant)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-[13px] text-[var(--color-on-surface-variant)] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[var(--color-primary)] shrink-0">1.</span>
                  <span>
                    Tap the{' '}
                    <Share className="inline w-3.5 h-3.5 text-[var(--color-primary)] -mt-0.5" />{' '}
                    <strong className="text-[var(--color-on-surface)]">Share</strong> button in
                    Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[var(--color-primary)] shrink-0">2.</span>
                  <span>
                    Scroll down and choose{' '}
                    <strong className="text-[var(--color-on-surface)]">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[var(--color-primary)] shrink-0">3.</span>
                  <span>
                    Tap <strong className="text-[var(--color-on-surface)]">Add</strong> to launch
                    Rajesh Store full-screen.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full h-[42px] rounded-[12px] bg-[var(--color-primary)] text-[var(--color-on-primary)] text-[13px] font-semibold cursor-pointer hover:opacity-95"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
