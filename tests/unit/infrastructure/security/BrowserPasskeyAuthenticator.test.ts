import { describe, expect, it } from '@jest/globals';
import {
  credentialJson,
  fromBase64Url,
  requestOptions,
  toBase64Url,
} from '@/infrastructure/security/BrowserPasskeyAuthenticator';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

describe('BrowserPasskeyAuthenticator', () => {
  it('round-trips base64url without padding', () => {
    const buffer = bytes(251, 255, 0, 1);
    const text = toBase64Url(buffer)!;
    expect(text).toBe('-_8AAQ');
    expect(new Uint8Array(fromBase64Url(text))).toEqual(new Uint8Array(buffer));
    expect(toBase64Url(null)).toBeNull();
  });

  it('decodes request options and always asks for user verification', () => {
    const options = requestOptions({ challenge: 'AQID', rpId: 'localhost', allowCredentials: [{ id: 'BAU', type: 'public-key' }] });
    expect(new Uint8Array(options.challenge as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
    expect(options.userVerification).toBe('required');
    expect(new Uint8Array(options.allowCredentials![0].id as ArrayBuffer)).toEqual(new Uint8Array([4, 5]));
  });

  it('encodes an assertion as the JSON the verifier reads', () => {
    const credential = {
      id: 'cred-1',
      rawId: bytes(1),
      type: 'public-key',
      authenticatorAttachment: 'platform',
      getClientExtensionResults: () => ({}),
      response: { clientDataJSON: bytes(2), authenticatorData: bytes(3), signature: bytes(4), userHandle: null },
    } as unknown as PublicKeyCredential;
    expect(credentialJson(credential)).toEqual({
      id: 'cred-1',
      rawId: 'AQ',
      type: 'public-key',
      authenticatorAttachment: 'platform',
      clientExtensionResults: {},
      response: { clientDataJSON: 'Ag', authenticatorData: 'Aw', signature: 'BA', userHandle: null },
    });
  });
});
