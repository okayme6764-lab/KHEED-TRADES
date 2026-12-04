/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateDerivCredentials,
  detectDerivApiMode,
  buildDerivWsUrl,
  getDerivWsEndpoints,
  DERIV_WS_HOSTS,
} from './derivApi.ts';

describe('derivApi credential & URL helpers', () => {
  it('accepts alphanumeric App IDs with Personal Access Tokens (pat_...) in options_pat mode', () => {
    const res = validateDerivCredentials(
      '  pat_cd9d0861ded7d5b24abcdef123  ',
      ' 356bNqa5WsAKE0afDGsde '
    );
    assert.equal(res.valid, true);
    assert.equal(res.cleanAppId, '356bNqa5WsAKE0afDGsde');
    assert.equal(res.cleanToken, 'pat_cd9d0861ded7d5b24abcdef123');
    assert.equal(res.apiMode, 'options_pat');
    assert.equal(res.error, undefined);
  });

  it('accepts numeric App IDs with legacy tokens in legacy_v3 mode and trims whitespace/newlines', () => {
    const res = validateDerivCredentials('  mySecret\nDerivToken123  ', ' 65432 ');
    assert.equal(res.valid, true);
    assert.equal(res.cleanAppId, '65432');
    assert.equal(res.cleanToken, 'mySecretDerivToken123');
    assert.equal(res.apiMode, 'legacy_v3');
    assert.equal(res.error, undefined);
  });

  it('routes pat_ tokens with numeric App IDs to options_pat mode', () => {
    assert.equal(detectDerivApiMode('pat_abc12345', '1089'), 'options_pat');
    assert.equal(detectDerivApiMode('legacyToken123', '356bNqa5WsAKE0afDGsde'), 'options_pat');
    assert.equal(detectDerivApiMode('legacyToken123', '1089'), 'legacy_v3');
  });

  it('rejects empty, zero, or invalid App IDs', () => {
    const emptyRes = validateDerivCredentials('validToken123', '');
    assert.equal(emptyRes.valid, false);
    assert.match(emptyRes.error || '', /App ID/);

    const zeroRes = validateDerivCredentials('validToken123', '0');
    assert.equal(zeroRes.valid, false);
    assert.match(zeroRes.error || '', /App ID/);

    const badCharsRes = validateDerivCredentials('validToken123', 'bad!app@id');
    assert.equal(badCharsRes.valid, false);
    assert.match(badCharsRes.error || '', /App ID/);
  });

  it('rejects missing or too-short API tokens', () => {
    const res = validateDerivCredentials('short', '356bNqa5WsAKE0afDGsde');
    assert.equal(res.valid, false);
    assert.match(res.error || '', /Token/i);
  });

  it('constructs the official Deriv WebSocket v3 endpoint with App ID', () => {
    assert.equal(
      buildDerivWsUrl(' 65432 '),
      'wss://ws.derivws.com/websockets/v3?app_id=65432'
    );
  });

  it('generates fallback endpoint order for auto and preferred host modes', () => {
    const autoUrls = getDerivWsEndpoints('65432', 'auto');
    assert.equal(autoUrls.length, DERIV_WS_HOSTS.length);
    assert.equal(autoUrls[0], 'wss://ws.derivws.com/websockets/v3?app_id=65432');
    assert.equal(autoUrls[1], 'wss://green.derivws.com/websockets/v3?app_id=65432');

    const preferredUrls = getDerivWsEndpoints('65432', 'green.derivws.com');
    assert.equal(preferredUrls.length, DERIV_WS_HOSTS.length);
    assert.equal(preferredUrls[0], 'wss://green.derivws.com/websockets/v3?app_id=65432');
    assert.equal(new Set(preferredUrls).size, DERIV_WS_HOSTS.length);
  });
});
