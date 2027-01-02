import test from 'node:test';
import assert from 'node:assert/strict';
import { createLampaActivityAdapter } from '../src/lampa/activity-adapter.js';

test('Lampa activity adapter reports generic component and type transitions', () => {
  let active = { component: 'main' };
  let timerCallback = null;
  let timerRemoved = null;
  const changes = [];
  const Lampa = {
    Activity: { active: () => active },
    Timer: {
      add(interval, callback) {
        assert.equal(interval, 1000);
        timerCallback = callback;
      },
      remove(callback) { timerRemoved = callback; }
    },
    Listener: { send() {} }
  };
  const adapter = createLampaActivityAdapter({ Lampa });
  const unsubscribe = adapter.onChange((change) => changes.push(change));

  assert.deepEqual(changes, [{ current: { component: 'main', type: null }, previous: null, initial: true }]);
  active = { component: 'favorite', type: 'wath' };
  timerCallback();
  assert.deepEqual(changes, [
    { current: { component: 'main', type: null }, previous: null, initial: true },
    { current: { component: 'favorite', type: 'wath' }, previous: { component: 'main', type: null }, initial: false }
  ]);

  timerCallback();
  assert.equal(changes.length, 2);

  active = { component: 'favorite', type: 'custom' };
  timerCallback();
  assert.deepEqual(changes[2], { current: { component: 'favorite', type: 'custom' }, previous: { component: 'favorite', type: 'wath' }, initial: false });

  active = { component: 'full' };
  timerCallback();
  assert.deepEqual(changes[3], { current: { component: 'full', type: null }, previous: { component: 'favorite', type: 'custom' }, initial: false });

  unsubscribe();
  assert.equal(timerRemoved, timerCallback);
});

test('Lampa activity adapter refreshes only the active Watch Later view', () => {
  let active = { component: 'full' };
  const notifications = [];
  const Lampa = {
    Activity: { active: () => active },
    Timer: { add() {}, remove() {} },
    Listener: { send: (...args) => notifications.push(args) }
  };
  const adapter = createLampaActivityAdapter({ Lampa });

  assert.equal(adapter.refreshWatchLater(), false);
  assert.equal(notifications.length, 0);

  active = { component: 'favorite', type: 'wath' };
  assert.equal(adapter.refreshWatchLater(), true);
  assert.deepEqual(notifications, [[
    'state:changed',
    { target: 'favorite', reason: 'read' }
  ]]);
});

test('Lampa activity adapter reports the initial generic activity and tolerates a missing Timer API', () => {
  const changes = [];
  const Lampa = {
    Activity: { active: () => ({ component: 'favorite', type: 'wath' }) },
    Listener: { send() {} }
  };
  const adapter = createLampaActivityAdapter({ Lampa });
  const unsubscribe = adapter.onChange((change) => changes.push(change));

  assert.deepEqual(changes, [{ current: { component: 'favorite', type: 'wath' }, previous: null, initial: true }]);
  unsubscribe();
});
