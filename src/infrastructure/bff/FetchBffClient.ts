/**
 * IBffClient over fetch, same origin under /api/v1. The session cookie travels with `credentials: 'same-origin'`;
 * nothing here reads or stores a token.
 */

import {
  BffError,
  type IBffClient,
  type SecurityContext,
  type ValuationFrame,
  type ValuationStream,
} from '@/application/ports/IBffClient';
import { BFF_PREFIX, type SessionSummary } from '@/application/shell/session';
import type { Environment } from '@/application/shell/screenRegister';

type Json = Record<string, unknown>;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface FetchBffClientOptions {
  readonly fetch?: FetchLike;
  readonly eventSource?: (url: string) => EventSource;
  /** Called whenever a BFF call answers UNAUTHENTICATED, so the shell can end the session (SC-SH-04). */
  readonly onUnauthenticated?: () => void;
}

async function toError(response: Response): Promise<BffError> {
  let body: Json = {};
  try {
    body = (await response.json()) as Json;
  } catch {
    // Not an ErrorResponse body; keep the status.
  }
  return new BffError(
    response.status,
    typeof body.error === 'string' ? body.error : 'INTERNAL',
    typeof body.message === 'string' ? body.message : `Request failed (${response.status})`,
    response.headers.get('x-correlation-id') ?? (typeof body.correlation_id === 'string' ? body.correlation_id : null),
    body.retryable === true,
  );
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function strOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function strs(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function obj(v: unknown): Json {
  return v !== null && typeof v === 'object' ? (v as Json) : {};
}

export function parseSecurityContext(raw: Json): SecurityContext {
  const id = obj(raw.identification);
  const auth = obj(raw.authorisation);
  const comm = obj(raw.communication);
  const rt = obj(raw.runtime);
  return {
    identification: {
      userDisplayName: str(id.user_display_name),
      userId: str(id.user_id),
      identityProvider: str(id.identity_provider),
      authMethods: strs(id.auth_methods),
      sessionStartedAt: str(id.session_started_at),
      sessionExpiresAt: str(id.session_expires_at),
      stepUpActive: id.step_up_active === true,
      stepUpExpiresAt: strOrNull(id.step_up_expires_at),
    },
    authorisation: {
      roles: strs(auth.roles),
      policyBundleVersion: str(auth.policy_bundle_version),
      actions: (Array.isArray(auth.actions) ? auth.actions : []).map((a) => {
        const x = obj(a);
        return {
          action: str(x.action),
          psasOp: str(x.psas_op),
          permitted: x.permitted === true,
          highConsequence: x.high_consequence === true,
          requiresStepUp: x.requires_step_up === true,
          requiresP21Approval: x.requires_p21_approval === true,
        };
      }),
      permissionsAvailable: auth.permissions_available === true,
    },
    communication: {
      clientTlsVersion: str(comm.client_tls_version),
      serverCertSubject: str(comm.server_cert_subject),
      serverCertIssuer: str(comm.server_cert_issuer),
      serverCertNotAfter: strOrNull(comm.server_cert_not_after),
      serverCertFingerprintPrefix: str(comm.server_cert_fingerprint_prefix),
      serviceMtlsStatus: str(comm.service_mtls_status),
    },
    runtime: {
      environment: str(rt.environment) as Environment,
      environmentDataRule: str(rt.environment_data_rule),
      appBuildVersion: str(rt.app_build_version),
      bffBuildVersion: str(rt.bff_build_version),
      buildSignatureVerified: rt.build_signature_verified === true,
      hostingRegion: str(rt.hosting_region),
      standIns: (Array.isArray(rt.stand_ins) ? rt.stand_ins : []).map((s) => {
        const x = obj(s);
        return { owner: str(x.owner), provides: str(x.provides), behaviour: str(x.behaviour) };
      }),
    },
    generatedAt: str(raw.generated_at),
  };
}

export class FetchBffClient implements IBffClient {
  private readonly fetchFn: FetchLike;
  private readonly eventSourceFn: (url: string) => EventSource;
  private readonly onUnauthenticated: () => void;

  constructor(options: FetchBffClientOptions = {}) {
    this.fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
    this.eventSourceFn = options.eventSource ?? ((url) => new EventSource(url));
    this.onUnauthenticated = options.onUnauthenticated ?? (() => undefined);
  }

  private async call(path: string, init: RequestInit = {}): Promise<Json> {
    const response = await this.fetchFn(`${BFF_PREFIX}${path}`, {
      ...init,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json', ...(init.headers ?? {}) },
    });
    if (!response.ok) {
      const error = await toError(response);
      if (error.unauthenticated) this.onUnauthenticated();
      throw error;
    }
    return (await response.json()) as Json;
  }

  async getSession(): Promise<SessionSummary | null> {
    try {
      const body = await this.call('/auth/session');
      return {
        userDisplayName: str(body.user_display_name),
        roles: strs(body.roles),
        sessionExpiresAt: new Date(str(body.session_expires_at)),
        csrfToken: str(body.csrf_token),
      };
    } catch (error) {
      if (error instanceof BffError && error.unauthenticated) return null;
      throw error;
    }
  }

  async getSecurityContext(screenId: string): Promise<SecurityContext> {
    const body = await this.call(`/session/security-context?screen_id=${encodeURIComponent(screenId)}`);
    return parseSecurityContext(body);
  }

  async logout(csrfToken: string): Promise<string | null> {
    const body = await this.call('/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': csrfToken } });
    return strOrNull(body.end_session_url);
  }

  streamCollateralValuations(onFrame: (frame: ValuationFrame) => void, onError: () => void): ValuationStream {
    const source = this.eventSourceFn(`${BFF_PREFIX}/stream/collateral-valuations`);
    source.onmessage = (event: MessageEvent<string>) => {
      try {
        // Parsed as text-preserving JSON: decimal fields are already strings on the wire.
        onFrame(JSON.parse(event.data) as ValuationFrame);
      } catch {
        onError();
      }
    };
    source.onerror = () => onError();
    return { close: () => source.close() };
  }
}
