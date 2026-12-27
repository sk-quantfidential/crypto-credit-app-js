/**
 * IPasskeyAuthenticator over navigator.credentials (WebAuthn Level 2/3 JSON forms). The passkey signs the challenge
 * the Approval Verifier bound to the instruction digest; the private key never leaves the authenticator.
 */

import type { IPasskeyAuthenticator, WebAuthnJson } from '@/application/ports/IPasskeyAuthenticator';

export function fromBase64Url(text: string): ArrayBuffer {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function toBase64Url(buffer: ArrayBuffer | null | undefined): string | null {
  if (!buffer) return null;
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function descriptors(list: unknown): PublicKeyCredentialDescriptor[] | undefined {
  if (!Array.isArray(list)) return undefined;
  return list.map((d) => {
    const item = d as { id: string; type?: string; transports?: AuthenticatorTransport[] };
    return { id: fromBase64Url(item.id), type: 'public-key', transports: item.transports };
  });
}

export function requestOptions(json: WebAuthnJson): PublicKeyCredentialRequestOptions {
  return {
    challenge: fromBase64Url(String(json.challenge)),
    rpId: typeof json.rpId === 'string' ? json.rpId : undefined,
    timeout: typeof json.timeout === 'number' ? json.timeout : undefined,
    allowCredentials: descriptors(json.allowCredentials),
    userVerification: (json.userVerification as UserVerificationRequirement | undefined) ?? 'required',
  };
}

export function creationOptions(json: WebAuthnJson): PublicKeyCredentialCreationOptions {
  const user = json.user as { id: string; name: string; displayName: string };
  return {
    challenge: fromBase64Url(String(json.challenge)),
    rp: json.rp as PublicKeyCredentialRpEntity,
    user: { id: fromBase64Url(user.id), name: user.name, displayName: user.displayName },
    pubKeyCredParams: json.pubKeyCredParams as PublicKeyCredentialParameters[],
    timeout: typeof json.timeout === 'number' ? json.timeout : undefined,
    excludeCredentials: descriptors(json.excludeCredentials),
    authenticatorSelection: json.authenticatorSelection as AuthenticatorSelectionCriteria | undefined,
    attestation: (json.attestation as AttestationConveyancePreference | undefined) ?? 'none',
  };
}

export function credentialJson(credential: PublicKeyCredential): WebAuthnJson {
  const response = credential.response as AuthenticatorAttestationResponse & AuthenticatorAssertionResponse;
  const body: WebAuthnJson = { clientDataJSON: toBase64Url(response.clientDataJSON) };
  if ('attestationObject' in response && response.attestationObject) {
    body.attestationObject = toBase64Url(response.attestationObject);
    if (typeof response.getTransports === 'function') body.transports = response.getTransports();
  } else {
    body.authenticatorData = toBase64Url(response.authenticatorData);
    body.signature = toBase64Url(response.signature);
    body.userHandle = toBase64Url(response.userHandle);
  }
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    response: body,
    clientExtensionResults: credential.getClientExtensionResults?.() ?? {},
    authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
  };
}

export class BrowserPasskeyAuthenticator implements IPasskeyAuthenticator {
  available(): boolean {
    return typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined' && !!navigator.credentials;
  }

  async create(options: WebAuthnJson): Promise<WebAuthnJson> {
    const credential = await navigator.credentials.create({ publicKey: creationOptions(options) });
    if (!credential) throw new Error('No passkey was created');
    return credentialJson(credential as PublicKeyCredential);
  }

  async get(options: WebAuthnJson): Promise<WebAuthnJson> {
    const credential = await navigator.credentials.get({ publicKey: requestOptions(options) });
    if (!credential) throw new Error('The passkey did not sign');
    return credentialJson(credential as PublicKeyCredential);
  }
}
