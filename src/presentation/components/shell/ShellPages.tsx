import React from 'react';

export function NotAuthorised({ screenName, role }: { screenName: string; role: string }) {
  return (
    <section className="max-w-xl mx-auto mt-16 text-center font-mono">
      <h1 className="text-xl text-text-primary mb-4">Not authorised</h1>
      <p className="text-text-secondary">
        You need the role <code>{role}</code> to open {screenName}.
      </p>
    </section>
  );
}

export function NotFound() {
  return (
    <section className="max-w-xl mx-auto mt-16 text-center font-mono">
      <h1 className="text-xl text-text-primary mb-4">Page not found</h1>
    </section>
  );
}

export function SessionEnded({ onSignIn }: { onSignIn: () => void }) {
  return (
    <section role="alert" className="max-w-xl mx-auto mt-16 text-center font-mono">
      <p className="text-text-primary mb-6">Your session has ended. Sign in again.</p>
      <button type="button" onClick={onSignIn} className="px-4 py-2 rounded bg-primary text-background font-bold">
        Sign in
      </button>
    </section>
  );
}

export function ScreenPlaceholder({ screenId, name, builtIn }: { screenId: string; name: string; builtIn: string }) {
  return (
    <section className="max-w-xl mx-auto mt-16 text-center font-mono">
      <h1 className="text-xl text-text-primary mb-4">
        {name} ({screenId})
      </h1>
      <p className="text-text-secondary">This screen is not built yet. It arrives with the {builtIn} milestone.</p>
    </section>
  );
}
