import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOnlineModEpisodeCoordinates } from '../src/features/scrobbling/scrobbling.js';

test('Online Mod zero-based season index maps to Simkl one-based season', () => {
  assert.deepEqual(parseOnlineModEpisodeCoordinates('S0 / Series 1'), {
    season: 1,
    episode: 1
  });
  assert.deepEqual(parseOnlineModEpisodeCoordinates(' S2/Series 17 '), {
    season: 3,
    episode: 17
  });
});

test('Online Mod parser rejects specials, malformed labels, and invalid episode numbers', () => {
  for (const label of [
    'S0 / Special 1',
    'Special 1',
    'S-1 / Series 1',
    'S0 / Series 0',
    'S0 / Series one',
    'Series 1',
    '',
    null,
    1
  ]) {
    assert.equal(parseOnlineModEpisodeCoordinates(label), null, String(label));
  }
});
