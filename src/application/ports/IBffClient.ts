/**
 * Port to the BFF (crypto-credit-api-py). Shapes follow TSE app_mvp_bff_endpoints.md section 2 and the Security Context
 * panel BFF spec. Money and prices arrive as decimal strings and stay strings here.
 */

import type {
  CollateralValuation,
  ConcentrationAnalysis,
  DrawdownAnalysis,
  DrawdownQuery,
  LtvQuery,
  LtvTimeSeries,
  PortfolioSecuredness,
  SecurednessQuery,
} from '@/application/dtos/screens';
import type { SessionSummary } from '@/application/shell/session';
import type { Environment } from '@/application/shell/screenRegister';

export interface ScreenActionPermission {
  readonly action: string;
  readonly psasOp: string;
  readonly permitted: boolean;
  readonly highConsequence: boolean;
  readonly requiresStepUp: boolean;
  readonly requiresP21Approval: boolean;
}

export interface StandIn {
  readonly owner: string;
  readonly provides: string;
  readonly behaviour: string;
}

export interface SecurityContext {
  readonly identification: {
    readonly userDisplayName: string;
    readonly userId: string;
    readonly identityProvider: string;
    readonly authMethods: readonly string[];
    readonly sessionStartedAt: string;
    readonly sessionExpiresAt: string;
    readonly stepUpActive: boolean;
    readonly stepUpExpiresAt: string | null;
  };
  readonly authorisation: {
    readonly roles: readonly string[];
    readonly policyBundleVersion: string;
    readonly actions: readonly ScreenActionPermission[];
    readonly permissionsAvailable: boolean;
  };
  readonly communication: {
    readonly clientTlsVersion: string;
    readonly serverCertSubject: string;
    readonly serverCertIssuer: string;
    readonly serverCertNotAfter: string | null;
    readonly serverCertFingerprintPrefix: string;
    readonly serviceMtlsStatus: string;
  };
  readonly runtime: {
    readonly environment: Environment;
    readonly environmentDataRule: string;
    readonly appBuildVersion: string;
    readonly bffBuildVersion: string;
    readonly buildSignatureVerified: boolean;
    readonly hostingRegion: string;
    readonly standIns: readonly StandIn[];
  };
  readonly generatedAt: string;
}

/** One frame of the collateral valuation stream. Decimal fields are strings. */
export type ValuationFrame = CollateralValuation;

export interface ValuationStream {
  close(): void;
}

export interface IBffClient {
  /** The current session, or null when there is none (401). */
  getSession(): Promise<SessionSummary | null>;
  getSecurityContext(screenId: string): Promise<SecurityContext>;
  /** Ends the session; returns the IdP end-session URL when the BFF gives one. */
  logout(csrfToken: string): Promise<string | null>;
  streamCollateralValuations(onFrame: (frame: ValuationFrame) => void, onError: () => void): ValuationStream;
  /** Screen A: GET /portfolio/securedness (GetPortfolioSecuredness). */
  getPortfolioSecuredness(query: SecurednessQuery, signal?: AbortSignal): Promise<PortfolioSecuredness>;
  /** Screen A: GET /portfolio/concentration (GetConcentrationAnalysis), by asset in the MVP. */
  getConcentration(signal?: AbortSignal): Promise<ConcentrationAnalysis>;
  /** Screen F: GET /history/ltv (GetLtvTimeSeries). */
  getLtvTimeSeries(query: LtvQuery, signal?: AbortSignal): Promise<LtvTimeSeries>;
  /** Screen F: GET /history/drawdown (GetDrawdownAnalysis). */
  getDrawdownAnalysis(query: DrawdownQuery, signal?: AbortSignal): Promise<DrawdownAnalysis>;
}

/** A BFF error body (common.v1.ErrorResponse, standard section 5). */
export class BffError extends Error {
  constructor(
    readonly status: number,
    readonly error: string,
    message: string,
    readonly correlationId: string | null,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'BffError';
  }

  get unauthenticated(): boolean {
    return this.status === 401 || this.error === 'UNAUTHENTICATED';
  }

  get forbidden(): boolean {
    return this.status === 403 || this.error === 'FORBIDDEN';
  }
}
