'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { HOME_PATH } from '@/application/shell/screenRegister';
import { useSession } from '@/presentation/components/shell/SessionProvider';

/** Sign-in page (shell spec SC-SH-06). Signed-in users go straight to the home screen. */
export default function SignInPage() {
  const router = useRouter();
  const { status, signIn } = useSession();
  // The shell renders this page only in the browser (after the session check), so window is defined.
  const [failed] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('sign_in') === 'failed',
  );

  useEffect(() => {
    if (status === 'authenticated') router.replace(HOME_PATH);
  }, [status, router]);

  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="text-center font-mono">
        <h1 className="text-4xl font-bold text-primary mb-6">CRYPTO CREDIT</h1>
        {failed && (
          <p role="alert" className="text-danger mb-6">
            Sign-in could not be completed. Start again.
          </p>
        )}
        <button
          type="button"
          onClick={() => signIn(HOME_PATH)}
          className="px-6 py-3 rounded bg-primary text-background font-bold"
        >
          Sign in
        </button>
      </div>
    </main>
  );
}
