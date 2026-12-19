import type { User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SalesRegisterScreen } from './components/SalesRegisterScreen';
import { signInWithGoogle, subscribeAuthState } from './lib/firebase';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Match Android's isSystemInDarkTheme() behavior
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = (dark: boolean) => {
      document.documentElement.classList.toggle('dark', dark);
    };
    apply(mq.matches);
    const onChange = (e: MediaQueryListEvent) => apply(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setIsCheckingAuth(false);
    });
    return unsubscribe;
  }, []);

  async function handleSignIn() {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in was cancelled. Please try again.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up was blocked by the browser. Please allow pop-ups and retry.');
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to sign in with Google right now. Please try again.',
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  }

  if (isCheckingAuth) {
    return (
      <>
        <div className="min-h-screen w-full flex items-center justify-center bg-[var(--color-background)]">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--color-primary)]" />
        </div>
        <OfflineIndicator />
      </>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen
          onSignIn={handleSignIn}
          isSigningIn={isSigningIn}
          errorMessage={authError}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      <SalesRegisterScreen key={user.uid} user={user} />
      <OfflineIndicator />
    </>
  );
}
