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
  MarginDistanceQuery,
  MarginDistanceSeries,
  MarginCallHistory,
  MarginCallQuery,
  PortfolioSecuredness,
  SecurednessQuery,
} from '@/application/dtos/screens';
import type {
  ApprovalChallenge,
  ApproverEntry,
  AuditTrail,
  BookCheck,
  DeployResult,
  LimitCellProposal,
  LimitExceptions,
  LtvLimits,
  LtvLimitsQuery,
  PasskeyChallenge,
  PasskeyRegistrationOptions,
  ProposeResult,
} from '@/application/dtos/ltvLimits';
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

export interface IBffClient extends ILtvLimitsClient {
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
  /** Screen F: GET /history/margin-distance (GetMarginDistanceSeries). */
  getMarginDistanceSeries(query: MarginDistanceQuery, signal?: AbortSignal): Promise<MarginDistanceSeries>;
  /** Screen F: GET /history/drawdown (GetDrawdownAnalysis). */
  getDrawdownAnalysis(query: DrawdownQuery, signal?: AbortSignal): Promise<DrawdownAnalysis>;
  /** Screen F: GET /history/margin-calls (GetMarginCallHistory). */
  getMarginCallHistory(query: MarginCallQuery, signal?: AbortSignal): Promise<MarginCallHistory>;
}

/**
 * Screen G (LTV Limits & Exceptions), step-up and approver passkeys: TSE app_mvp_bff_endpoints.md v0.2.5 sections 2
 * and 5. Commands carry the session's CSRF token.
 */
export interface ILtvLimitsClient {
  getLtvLimits(query: LtvLimitsQuery, signal?: AbortSignal): Promise<LtvLimits>;
  proposeLimitChange(
    csrfToken: string,
    baseVersion: number,
    cells: readonly LimitCellProposal[],
    rationale: string,
  ): Promise<ProposeResult>;
  getApprovalChallenge(csrfToken: string, proposalId: string): Promise<ApprovalChallenge>;
  /** `assertion` is the JSON text {"challenge_id", "credential"} (Screen G BFF spec v0.5.3). */
  approveLimitChange(csrfToken: string, proposalId: string, assertion: string): Promise<void>;
  rejectLimitChange(csrfToken: string, proposalId: string, rationale: string): Promise<void>;
  deployLimitTable(csrfToken: string, proposalId: string, effectiveDate: string): Promise<DeployResult>;
  getBookCheck(proposalId: string | null, aboveLimitOnly: boolean, signal?: AbortSignal): Promise<BookCheck>;
  getLimitExceptions(statuses: readonly string[], signal?: AbortSignal): Promise<LimitExceptions>;
  getLimitAuditTrail(signal?: AbortSignal): Promise<AuditTrail>;
  /** OP-0805: the IdP URL for a fresh sign-in; the BFF brings the browser back to `returnTo`. */
  startStepUp(csrfToken: string, returnTo: string): Promise<string>;
  getPasskeyRegistrationOptions(csrfToken: string): Promise<PasskeyRegistrationOptions>;
  registerPasskey(csrfToken: string, registrationId: string, credential: Record<string, unknown>): Promise<ApproverEntry>;
  getPasskeyActivationChallenge(csrfToken: string, entryId: string, subjectUserId: string): Promise<PasskeyChallenge>;
  activatePasskey(
    csrfToken: string,
    entryId: string,
    challengeId: string,
    assertion: Record<string, unknown>,
  ): Promise<ApproverEntry>;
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

  get stepUpRequired(): boolean {
    return this.error === 'STEP_UP_REQUIRED';
  }

  get forbidden(): boolean {
    return this.status === 403 || this.error === 'FORBIDDEN';
  }
}
