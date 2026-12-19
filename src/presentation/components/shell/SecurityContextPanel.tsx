'use client';

/**
 * Security Context panel (GUI-01; TSE specs/apps/shared/app_security_context_panel_screen_spec.md).
 * Shows only what GetSecurityContext returns; the BFF has already redacted it.
 */

import React, { useEffect, useState } from 'react';
import type { SecurityContext } from '@/application/ports/IBffClient';
import { useSession } from './SessionProvider';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1 border-b border-border">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-text-primary text-right">{value}</dd>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h3 className="text-primary font-bold mb-2">{title}</h3>
      <dl>{children}</dl>
    </section>
  );
}

export function SecurityContextPanel({ screenId, onClose }: { screenId: string; onClose: () => void }) {
  const { client } = useSession();
  const [context, setContext] = useState<SecurityContext | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    client
      .getSecurityContext(screenId)
      .then((c) => !cancelled && setContext(c))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [client, screenId]);

  return (
    <aside
      role="dialog"
      aria-label="Security Context"
      className="fixed top-0 right-0 h-full w-[28rem] max-w-full overflow-y-auto bg-background-secondary border-l border-border p-6 font-mono text-sm z-50"
    >
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-lg text-text-primary">Security Context</h2>
        <button type="button" onClick={onClose} className="text-text-secondary hover:text-primary">
          Close
        </button>
      </div>
      {failed && <p role="alert">The security context could not be loaded.</p>}
      {!failed && !context && <p>Loading{'\u2026'}</p>}
      {context && (
        <>
          <Group title="Identification">
            <Row label="User" value={context.identification.userDisplayName} />
            <Row label="User ID" value={context.identification.userId} />
            <Row label="Identity provider" value={context.identification.identityProvider} />
            <Row label="Authentication" value={context.identification.authMethods.join(', ') || '\u2014'} />
            <Row label="Session started" value={context.identification.sessionStartedAt} />
            <Row label="Session expires" value={context.identification.sessionExpiresAt} />
            <Row
              label="Step-up"
              value={
                context.identification.stepUpActive
                  ? `Active until ${context.identification.stepUpExpiresAt ?? '\u2014'}`
                  : 'Not active'
              }
            />
          </Group>
          <Group title="Authorisation">
            <Row label="Roles" value={context.authorisation.roles.join(', ') || '\u2014'} />
            <Row label="Policy bundle" value={context.authorisation.policyBundleVersion} />
            {context.authorisation.actions.length === 0 && <Row label="Actions on this screen" value="None" />}
            {context.authorisation.actions.map((a) => (
              <Row
                key={a.action}
                label={a.action}
                value={`${a.permitted ? 'Permitted' : 'Not permitted'}${
                  a.highConsequence ? ` \u00b7 ${a.requiresStepUp ? 'step-up' : ''}${a.requiresStepUp && a.requiresP21Approval ? ' + ' : ''}${a.requiresP21Approval ? 'second approver' : ''}` : ''
                }`}
              />
            ))}
          </Group>
          <Group title="Communication security">
            <Row label="Browser to BFF" value={context.communication.clientTlsVersion} />
            <Row label="Certificate subject" value={context.communication.serverCertSubject} />
            <Row label="Certificate issuer" value={context.communication.serverCertIssuer} />
            <Row label="Certificate expires" value={context.communication.serverCertNotAfter ?? '\u2014'} />
            <Row label="Fingerprint" value={context.communication.serverCertFingerprintPrefix} />
            <Row label="BFF to services" value={context.communication.serviceMtlsStatus} />
          </Group>
          <Group title="Runtime environment">
            <Row label="Environment" value={context.runtime.environment} />
            <Row label="Data rule" value={context.runtime.environmentDataRule} />
            <Row label="App build" value={context.runtime.appBuildVersion} />
            <Row label="BFF build" value={context.runtime.bffBuildVersion} />
            <Row label="Build signature" value={context.runtime.buildSignatureVerified ? 'Verified' : 'Not verified'} />
            <Row label="Region" value={context.runtime.hostingRegion} />
            {context.runtime.standIns.map((s) => (
              <Row key={s.owner} label={`Stand-in: ${s.owner}`} value={s.behaviour} />
            ))}
          </Group>
        </>
      )}
    </aside>
  );
}
