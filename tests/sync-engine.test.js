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
  assert.deepEqual(calls.map(([, options]) => options), [
    { forceFull: false, refreshActivities: true },
    { forceFull: false, refreshActivities: true }
  ]);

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

test('Playback resume runs one preserved full cycle after a player closes', async () => {
  const time = clock();
  const calls = [];
  const playbackListeners = [];
  let release;
  const blocked = new Promise((resolve) => { release = resolve; });
  const modules = ['watchlist-sync', 'likes-sync'].map((id) => ({
    id, start() {}, stop() {},
    async poll(options) {
      calls.push([id, options]);
      if (calls.length === 1) await blocked;
      return { state: 'complete' };
    }
  }));
  const engine = createSyncEngine({
    provider: provider(), modules,
    playback: { onEvent(listener) { playbackListeners.push(listener); return () => {}; } },
    startupDelayMs: 999_999, now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer
  });
  await engine.start();
  const full = engine.poll({ refreshActivities: true, forceFull: true });
  playbackListeners[0]({ type: 'player:start' });
  assert.deepEqual(await engine.poll({ targets: 'likes-sync' }), { state: 'deferred-playback' });
  release();
  await full;
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 2);

  playbackListeners[0]({ type: 'player:close' });
  playbackListeners[0]({ type: 'player:close' });
  playbackListeners[0]({ type: 'player:destroy' });
  playbackListeners[0]({ type: 'player:external' });
  assert.equal([...time.timers.values()].filter((timer) => timer.delay === 1_000).length, 1);
  await time.advance(999);
  assert.equal(calls.length, 2);
  await time.advance(1);
  assert.deepEqual(calls.slice(2), [
    ['watchlist-sync', { forceFull: true, refreshActivities: true }],
    ['likes-sync', { forceFull: true, refreshActivities: true }]
  ]);
  await engine.stop();
});

test('Sync Engine uses distinct lifecycle and participant identities and normalizes Set targets', async () => {
  const time = clock();
  const calls = [];
  const make = (id, participantId, participant = true) => ({
    id, ...(participantId ? { syncParticipantId: participantId } : {}), start() {}, stop() {},
    ...(participant ? { async poll() { calls.push(id); return { state: 'complete' }; } } : {})
  });
  const engine = createSyncEngine({
    provider: provider(),
    modules: [make('watchlist-service', null, false), make('watchlist-sync-engine', 'watchlist-sync'), make('likes-sync')],
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer
  });
  assert.deepEqual(engine.listModules(), ['watchlist-service', 'watchlist-sync-engine', 'likes-sync']);
  assert.deepEqual(engine.listParticipants(), ['watchlist-sync', 'likes-sync']);
  await engine.start();
  await engine.poll({ targets: new Set(['watchlist-sync']) });
  assert.deepEqual(calls, ['watchlist-sync-engine']);
  await engine.stop();
});

test('Sync Engine retries only transient failed participants and suppresses quota retries', async () => {
  const time = clock();
  let watchCalls = 0;
  let likesCalls = 0;
  const watch = { id: 'watchlist-sync-engine', syncParticipantId: 'watchlist-sync', start() {}, stop() {}, async poll() { watchCalls += 1; return { state: 'failed', status: 503 }; }, shouldRetry: (result) => result.status >= 500 };
  const likes = { id: 'likes-sync', start() {}, stop() {}, async poll() { likesCalls += 1; return { state: 'complete' }; } };
  const engine = createSyncEngine({ provider: provider(), modules: [watch, likes], startupDelayMs: 999_999, now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer });
  await engine.start();
  await engine.poll();
  assert.equal(watchCalls, 1);
  assert.equal(likesCalls, 1);
  await time.advance(RETRY_DELAYS_MS[0]);
  assert.equal(watchCalls, 2);
  assert.equal(likesCalls, 1);
  await engine.stop();

  const quota = { id: 'watchlist-sync-engine', syncParticipantId: 'watchlist-sync', start() {}, stop() {}, async poll() { return { state: 'failed', status: 429, code: 'user_limit_exceeded' }; }, shouldRetry: () => false };
  const quotaEngine = createSyncEngine({ provider: provider(), modules: [quota], now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer });
  await quotaEngine.start();
  await quotaEngine.poll();
  assert.equal(quotaEngine.getState().retrying.length, 0);
  await quotaEngine.stop();
});

test('Sync Engine does not own playback lifecycle and clears deferred resume on stop', async () => {
  const time = clock();
  const listeners = [];
  let starts = 0;
  let stops = 0;
  const engine = createSyncEngine({
    provider: provider(), modules: [{ id: 'likes-sync', start() {}, stop() {}, async poll() { return { state: 'complete' }; } }],
    playback: { start() { starts += 1; }, stop() { stops += 1; }, onEvent(listener) { listeners.push(listener); return () => {}; } },
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer
  });
  await engine.start();
  assert.equal(starts, 0);
  listeners[0]({ type: 'player:start' });
  assert.equal((await engine.poll()).state, 'deferred-playback');
  listeners[0]({ type: 'player:close' });
  await engine.stop();
  await time.advance(1_000);
  assert.equal(stops, 0);
});

test('Sync Engine startup rollback clears timers and all subscriptions after activity failure', async () => {
  const time = clock();
  let playbackUnsubscribed = 0;
  let stopped = 0;
  const engine = createSyncEngine({
    provider: provider(),
    modules: [{ id: 'likes-sync', start() {}, stop() { stopped += 1; } }],
    activity: { onChange() { throw new Error('activity registration failed'); } },
    playback: { onEvent() { return () => { playbackUnsubscribed += 1; }; } },
    startupDelayMs: 5_000, now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer
  });
  await assert.rejects(engine.start(), /activity registration failed/);
  assert.equal(stopped, 1);
  assert.equal(playbackUnsubscribed, 1);
  assert.equal(engine.isStarted(), false);
  assert.equal(time.timers.size, 0);
});

test('Sync Engine startup rollback removes partial visibility registration', async () => {
  const time = clock();
  let activityUnsubscribed = 0;
  let playbackUnsubscribed = 0;
  let visibilityRemoved = 0;
  const root = { document: {
    hidden: false,
    addEventListener() { throw new Error('visibility registration failed'); },
    removeEventListener() { visibilityRemoved += 1; }
  } };
  const engine = createSyncEngine({
    provider: provider(), root,
    modules: [{ id: 'likes-sync', start() {}, stop() {} }],
    activity: { onChange() { return () => { activityUnsubscribed += 1; }; } },
    playback: { onEvent() { return () => { playbackUnsubscribed += 1; }; } },
    startupDelayMs: 5_000, now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer
  });
  await assert.rejects(engine.start(), /visibility registration failed/);
  assert.equal(activityUnsubscribed, 1);
  assert.equal(playbackUnsubscribed, 1);
  assert.equal(visibilityRemoved, 1);
  assert.equal(engine.isStarted(), false);
  assert.equal(time.timers.size, 0);
});

test('Sync Engine coalesces targeted requests by participant and preserves flags', async () => {
  const time = clock();
  const calls = [];
  let release;
  const blocked = new Promise((resolve) => { release = resolve; });
  const make = (id) => ({
    id, start() {}, stop() {},
    async poll(options) { calls.push([id, options]); if (calls.length === 1) await blocked; return { state: 'complete' }; }
  });
  const engine = createSyncEngine({ provider: provider(), modules: [make('watchlist-sync'), make('likes-sync'), make('history-sync')],
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer, startupDelayMs: 999_999 });
  await engine.start();
  const first = engine.poll({ targets: 'watchlist-sync' });
  const second = engine.poll({ targets: new Set(['likes-sync']), forceFull: true, refreshActivities: true });
  release();
  await Promise.all([first, second]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls.map(([id]) => id), ['watchlist-sync', 'likes-sync']);
  assert.deepEqual(calls.slice(1).map(([, options]) => options), [{ forceFull: true, refreshActivities: true }]);
  await engine.stop();
});

test('Sync Engine unions multiple targeted trailing requests without rerunning the in-flight target', async () => {
  const time = clock();
  const calls = [];
  let release;
  const blocked = new Promise((resolve) => { release = resolve; });
  const make = (id) => ({
    id, start() {}, stop() {},
    async poll(options) { calls.push([id, options]); if (calls.length === 1) await blocked; return { state: 'complete' }; }
  });
  const engine = createSyncEngine({ provider: provider(), modules: [make('watchlist-sync'), make('likes-sync'), make('history-sync')],
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer, startupDelayMs: 999_999 });
  await engine.start();
  const first = engine.poll({ targets: 'watchlist-sync' });
  const likes = engine.poll({ targets: 'likes-sync' });
  const history = engine.poll({ targets: 'history-sync' });
  release();
  await Promise.all([first, likes, history]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls.map(([id]) => id), ['watchlist-sync', 'likes-sync', 'history-sync']);
  await engine.stop();
});

test('A full request dominates a targeted request during coalescing', async () => {
  const time = clock();
  const calls = [];
  let release;
  const blocked = new Promise((resolve) => { release = resolve; });
  const make = (id) => ({ id, start() {}, stop() {}, async poll(options) {
    calls.push([id, options]);
    if (calls.length === 1) await blocked;
    return { state: 'complete' };
  } });
  const engine = createSyncEngine({ provider: provider(), modules: [make('watchlist-sync'), make('likes-sync'), make('history-sync')],
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer, startupDelayMs: 999_999 });
  await engine.start();
  const full = engine.poll({ refreshActivities: true });
  const targeted = engine.poll({ targets: 'likes-sync' });
  release();
  await Promise.all([full, targeted]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls.map(([id]) => id), ['watchlist-sync', 'likes-sync', 'history-sync', 'watchlist-sync', 'likes-sync', 'history-sync']);
  await engine.stop();
});

test('Targeted sync does not advance the global last-cycle timestamp', async () => {
  const time = clock();
  const participant = { id: 'watchlist-sync', start() {}, stop() {}, async poll() { return { state: 'complete' }; } };
  const engine = createSyncEngine({ provider: provider(), modules: [participant], startupDelayMs: 999_999,
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer });
  await engine.start();
  time.advance(1);
  await engine.poll({ forceFull: true });
  const globalCycleAt = engine.getState().lastCycleAt;
  time.advance(100);
  await engine.poll({ targets: 'watchlist-sync', refreshActivities: true });
  assert.equal(engine.getState().lastCycleAt, globalCycleAt);
  await engine.stop();
});

test('Sync Engine runs the bounded retry sequence and removes exhausted state', async () => {
  const time = clock();
  let calls = 0;
  const participant = {
    id: 'watchlist-sync', start() {}, stop() {},
    async poll() { calls += 1; return { state: 'failed', status: 503 }; },
    shouldRetry(result) { return result.status >= 500; }
  };
  const engine = createSyncEngine({ provider: provider(), modules: [participant], startupDelayMs: 999_999,
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer });
  await engine.start();
  await engine.poll();
  for (const delay of RETRY_DELAYS_MS) {
    const retryTimer = [...time.timers.values()].find((timer) => timer.delay === delay);
    assert.ok(retryTimer);
    await time.advance(delay);
  }
  assert.equal(calls, RETRY_DELAYS_MS.length + 1);
  assert.deepEqual(engine.getState().retrying, []);
  await engine.stop();
  assert.equal(time.timers.size, 0);
});

test('Only mature participant retries run and the central timer re-arms for later work', async () => {
  const time = clock();
  const calls = [];
  const attempts = { watchlist: 0, likes: 0 };
  const participant = (id) => ({
    id, start() {}, stop() {},
    async poll() {
      attempts[id] += 1;
      calls.push([id, time.now()]);
      return attempts[id] === 1 ? { state: 'failed', status: 503 } : { state: 'complete' };
    },
    shouldRetry(result) { return result.status >= 500; }
  });
  const engine = createSyncEngine({ provider: provider(), modules: [participant('watchlist'), participant('likes')],
    startupDelayMs: 999_999, now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer });
  await engine.start();
  await engine.poll({ targets: 'watchlist' });
  await time.advance(1_000);
  await engine.poll({ targets: 'likes' });
  await time.advance(RETRY_DELAYS_MS[0] - 1_000);
  assert.deepEqual(calls.slice(-1).map(([id]) => id), ['watchlist']);
  assert.equal([...time.timers.values()].some((timer) => timer.delay === 1_000), true);
  await time.advance(999);
  assert.equal(calls.at(-1)[0], 'watchlist');
  await time.advance(1);
  assert.equal(calls.at(-1)[0], 'likes');
  assert.deepEqual(engine.getState().retrying, []);
  await engine.stop();
});

test('Activity transitions and active refresh are feature-agnostic', async () => {
  const time = clock();
  const listeners = [];
  const calls = [];
  const document = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const root = { document };
  const activity = {
    value: { component: 'main', type: null }, current() { return this.value; },
    onChange(listener) { listeners.push(listener); return () => listeners.splice(listeners.indexOf(listener), 1); }
  };
  const modules = ['watchlist-sync', 'likes-sync'].map((id) => ({ id, start() {}, stop() {}, async poll(options) { calls.push([id, options]); return { state: 'complete' }; } }));
  const engine = createSyncEngine({ provider: provider(), modules, activity, root, activeListRefreshMs: 900_000,
    startupDelayMs: 999_999, now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer });
  await engine.start();
  for (const type of ['like', 'wath', 'future']) {
    const previous = activity.value;
    activity.value = { component: 'favorite', type };
    listeners[0]({ current: activity.value, previous, initial: false });
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(calls.length, 6);
  assert.equal([...time.timers.values()].filter((timer) => timer.delay === 900_000).length, 1);
  await time.advance(900_000);
  assert.equal(calls.length, 8);
  activity.value = { component: 'main', type: null };
  listeners[0]({ current: activity.value, previous: { component: 'favorite', type: 'future' }, initial: false });
  assert.equal([...time.timers.values()].some((timer) => timer.delay === 900_000), false);
  await engine.stop();
});

test('Foreground visibility polls only after the shared refresh interval', async () => {
  const time = clock();
  const calls = [];
  const visibilityListeners = [];
  const root = { document: {
    hidden: false,
    addEventListener(name, listener) { if (name === 'visibilitychange') visibilityListeners.push(listener); },
    removeEventListener() {}
  } };
  const engine = createSyncEngine({
    provider: provider(), root,
    modules: [{ id: 'watchlist-sync', start() {}, stop() {}, async poll(options) { calls.push(options); return { state: 'complete' }; } }],
    activeListRefreshMs: 900_000, startupDelayMs: 999_999,
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer
  });
  await engine.start();
  time.advance(1);
  await engine.poll({ forceFull: true });
  root.document.hidden = true;
  visibilityListeners[0]();
  root.document.hidden = false;
  await time.advance(899_999);
  visibilityListeners[0]();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 1);
  await time.advance(1);
  visibilityListeners[0]();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], { forceFull: false, refreshActivities: true });
  await engine.stop();
});

test('Hidden active-list refresh rearms and foreground runs one overdue shared cycle', async () => {
  const time = clock();
  const calls = [];
  const activityListeners = [];
  const visibilityListeners = [];
  const activity = {
    value: { component: 'favorite', type: 'like' },
    current() { return this.value; },
    onChange(listener) { activityListeners.push(listener); return () => {}; }
  };
  const root = { document: {
    hidden: false,
    addEventListener(name, listener) { if (name === 'visibilitychange') visibilityListeners.push(listener); },
    removeEventListener() {}
  } };
  const engine = createSyncEngine({
    provider: provider(), root, activity,
    modules: [{ id: 'watchlist-sync', start() {}, stop() {}, async poll(options) { calls.push(options); return { state: 'complete' }; } }],
    activeListRefreshMs: 900_000, startupDelayMs: 999_999,
    now: time.now, setTimer: time.setTimer, clearTimer: time.clearTimer
  });
  await engine.start();
  await engine.poll({ forceFull: true });
  activityListeners[0]({ current: activity.value, previous: { component: 'main' }, initial: false });
  await new Promise((resolve) => setImmediate(resolve));
  const callsBeforeTimer = calls.length;
  root.document.hidden = true;
  await time.advance(900_000);
  assert.equal(calls.length, callsBeforeTimer);
  assert.equal([...time.timers.values()].filter((timer) => timer.delay === 900_000).length, 1);
  root.document.hidden = false;
  visibilityListeners[0]();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, callsBeforeTimer + 1);
  assert.equal([...time.timers.values()].filter((timer) => timer.delay === 900_000).length, 1);
  await engine.stop();
});
