import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyncEngine, RETRY_DELAYS_MS } from '../src/sync/sync-engine.js';

function provider() {
  return { id: 'simkl', capabilities: {}, request: async () => ({}) };
}

function clock() {
  let time = 0;
  let id = 0;
  const timers = new Map();
  return {
    now: () => time,
    setTimer(fn, delay) { const token = ++id; timers.set(token, { fn, delay, due: time + delay }); return token; },
    clearTimer(token) { timers.delete(token); },
    async advance(delay) {
      time += delay;
      const due = [...timers.entries()].filter(([, timer]) => timer.due <= time);
      for (const [token, timer] of due) { timers.delete(token); await timer.fn(); }
    },
    timers
  };
}

test('Sync Engine coordinates ordered participants and central startup scheduling', async () => {
  const time = clock();
  const calls = [];
  const activityListeners = [];
  const activity = {
    value: { component: 'main', type: null },
    current() { return this.value; },
    onChange(listener) { activityListeners.push(listener); return () => activityListeners.splice(activityListeners.indexOf(listener), 1); }
  };
  const participant = (id, order) => ({
    id, syncOrder: order, start() {}, stop() {},
    async poll(options) { calls.push([id, options]); return { state: 'complete' }; }
  });
  const engine = createSyncEngine({
    provider: provider(), modules: [participant('likes-sync', 10), participant('watchlist-sync', 0)],
    activity, now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer
  });
  await engine.start();
  await time.advance(5_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls.map(([id]) => id), ['watchlist-sync', 'likes-sync']);

  activity.value = { component: 'favorite', type: 'like' };
  activityListeners[0]({ current: activity.value, previous: { component: 'main', type: null } });
  await engine.poll({ refreshActivities: true });
  assert.equal(calls.length >= 4, true);
  assert.equal(calls[2][1].refreshActivities, true);
  assert.equal(calls[3][0], 'likes-sync');
  await engine.stop();
});

test('Sync Engine defers requests while playback is active', async () => {
  const time = clock();
  const calls = [];
  let fail = true;
  const playbackListeners = [];
  const participant = (id) => ({
    id, start() {}, stop() {},
    async poll() { calls.push(id); if (id === 'watchlist-sync' && fail) return { state: 'failed', status: 503 }; return { state: 'complete' }; },
    shouldRetry(result) { return result.state === 'failed' && result.status >= 500; }
  });
  const engine = createSyncEngine({
    provider: provider(), modules: [participant('watchlist-sync'), participant('likes-sync')],
    playback: { onEvent(listener) { playbackListeners.push(listener); return () => {}; }, start() {}, stop() {} },
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer
  });
  await engine.start();
  playbackListeners[0]({ type: 'player:start' });
  assert.deepEqual(await engine.poll(), { state: 'deferred-playback' });
  await engine.stop();
});
