'use client';

import { HOME_PATH } from '@/application/shell/screenRegister';
import { useSession } from '@/presentation/components/shell/SessionProvider';

export default function SignedOutPage() {
  const { signIn } = useSession();
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="text-center font-mono">
        <p className="text-text-primary mb-6">You have signed out.</p>
        <button type="button" onClick={() => signIn(HOME_PATH)} className="px-6 py-3 rounded bg-primary text-background font-bold">
          Sign in again
        </button>
      </div>
    </main>
  );
}
