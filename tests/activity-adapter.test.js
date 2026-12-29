import test from 'node:test';
import assert from 'node:assert/strict';
import { createLampaActivityAdapter } from '../src/lampa/activity-adapter.js';

test('Lampa activity adapter reports transitions into and out of Watch Later', () => {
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

  assert.equal(changes.length, 0);
  active = { component: 'favorite', type: 'wath' };
  timerCallback();
  assert.deepEqual(changes, [{ watchLaterActive: true }]);

  timerCallback();
  assert.equal(changes.length, 1);

  active = { component: 'full' };
  timerCallback();
  assert.deepEqual(changes[1], { watchLaterActive: false });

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

test('Lampa activity adapter reports the initial Later view and tolerates a missing Timer API', () => {
  const changes = [];
  const Lampa = {
    Activity: { active: () => ({ component: 'favorite', type: 'wath' }) },
    Listener: { send() {} }
  };
  const adapter = createLampaActivityAdapter({ Lampa });
  const unsubscribe = adapter.onChange((change) => changes.push(change));

  assert.deepEqual(changes, [{ watchLaterActive: true, initial: true }]);
  unsubscribe();
});
