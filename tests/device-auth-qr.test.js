import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeviceAuthQrSvg } from '../src/ui/device-auth-qr.js';

test('device authorization QR encodes the complete URL into a local SVG', () => {
  const url = 'https://simkl.com/pin?code=AB12-CD34&state=a%2Fb';
  const svg = createDeviceAuthQrSvg(url);

  assert.equal(typeof svg, 'string');
  assert.match(svg, /^<svg\b/);
  assert.match(svg, /viewBox=/);
  assert.match(svg, /<path\b/);
});

test('device authorization QR gracefully rejects an empty URL', () => {
  assert.equal(createDeviceAuthQrSvg(''), null);
  assert.equal(createDeviceAuthQrSvg(null), null);
});

test('device authorization QR supports a long verification URL', () => {
  const url = 'https://simkl.com/pin?code=' + 'A'.repeat(180) + '&state=' + 'b'.repeat(120);
  const svg = createDeviceAuthQrSvg(url);
  assert.equal(typeof svg, 'string');
  assert.match(svg, /^<svg\b/);
});
