/**
 * Port to the browser's passkey API (WebAuthn). Options and credentials are in the JSON form the Approval Verifier
 * uses (base64url for binary fields), so nothing above this port handles ArrayBuffers.
 */

export type WebAuthnJson = Record<string, unknown>;

export interface IPasskeyAuthenticator {
  /** False when the browser has no WebAuthn support; the screen then explains and offers nothing to sign. */
  available(): boolean;
  /** navigator.credentials.create with PublicKeyCredentialCreationOptions (JSON form). */
  create(options: WebAuthnJson): Promise<WebAuthnJson>;
  /** navigator.credentials.get with PublicKeyCredentialRequestOptions (JSON form). */
  get(options: WebAuthnJson): Promise<WebAuthnJson>;
}
