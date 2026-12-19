import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 flex items-center gap-2.5 rounded-[12px] border border-[var(--color-summary-strip-border)] bg-[var(--color-summary-strip)] px-3.5 py-2.5 text-[12px] font-medium text-[var(--color-on-secondary-container)] shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-[var(--color-secondary)]" />
      <span>Offline mode — showing cached app</span>
    </div>
  );
}
