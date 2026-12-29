import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPlaybackNormalizer,
  createTemplateSelectionCoordinatesAdapter,
  createOnlineModPluginAdapter
} from '../src/playback/normalizer.js';

test('one balancer adapter is reusable across independently registered playback plugins', () => {
  const sharedBalancer = {
    id: 'shared-balancer',
    resolve(session) {
      return session.balancerCoordinates ? {
        source: 'balancer:shared',
        priority: 200,
        ...session.balancerCoordinates
      } : null;
    }
  };
  const normalizer = createPlaybackNormalizer({
    pluginAdapters: [],
    balancerAdapters: [sharedBalancer]
  });
  const pluginAdapter = (id) => ({
    id,
    resolve(session) {
      return session.plugin === id ? {
        source: 'plugin:' + id,
        priority: 100,
        ...session.pluginCoordinates
      } : null;
    }
  });
  normalizer.registerPluginAdapter(pluginAdapter('plugin-a'));
  normalizer.registerPluginAdapter(pluginAdapter('plugin-b'));

  for (const plugin of ['plugin-a', 'plugin-b']) {
    const result = normalizer.resolve({
      plugin,
      pluginCoordinates: { season: 2, episode: 7 },
      balancerCoordinates: { season: 2, episode: 7 }
    });
    assert.equal(result.state, 'resolved');
    assert.equal(result.season, 2);
    assert.equal(result.episode, 7);
    assert.equal(result.provenance.season, 'balancer:shared');
  }
});

test('normalizer reports conflicting plugin and event coordinates instead of choosing silently', () => {
  const normalizer = createPlaybackNormalizer({
    pluginAdapters: [{
      id: 'test-plugin',
      resolve() {
        return { source: 'plugin:test', priority: 100, season: 1, episode: 5 };
      }
    }],
    balancerAdapters: []
  });
  const result = normalizer.resolve({
    playdata: { season: 2, episode: 5 },
    activity: {}
  });
  assert.equal(result.state, 'conflict');
  assert.equal(result.reason, 'conflicting_episode_coordinates');
});

test('template-selection balancer adapter restores selected coordinates at Player.play boundary', () => {
  let played = null;
  let listed = null;
  const Lampa = {
    Template: {
      get(_name, data) {
        return {
          on() { return this; },
          data
        };
      }
    },
    Player: {
      play(data) { played = data; },
      playlist(items) { listed = items; }
    }
  };
  const adapter = createTemplateSelectionCoordinatesAdapter({ Lampa });
  const normalizer = createPlaybackNormalizer({
    pluginAdapters: [createOnlineModPluginAdapter()],
    balancerAdapters: [adapter]
  });
  normalizer.start();

  const timeline = { position: 0, duration: 100 };
  const itemData = { title: 'The Big Shrink', season: 1, episode: 1 };
  const item = Lampa.Template.get('provider-template', itemData);
  itemData.timeline = timeline;
  item.on('hover:enter', () => {});
  Lampa.Player.play({
    title: 'The Big Shrink',
    timeline,
    playlist: [{ title: 'The Big Shrink', timeline }]
  });
  Lampa.Player.playlist([{ title: 'The Big Shrink', timeline }]);

  assert.equal(played.season, 1);
  assert.equal(played.episode, 1);
  assert.equal(played.lampa_sync_playback.adapter, 'template-selection-coordinates');
  assert.equal(played.playlist[0].episode, 1);
  assert.equal(listed[0].season, 1);

  const result = normalizer.resolve({
    playdata: {
      ...played,
      title: 'The Big Shrink'
    },
    activity: { fields: { component: 'online_mod' } }
  }, {
    card: { title: 'Detective Conan' },
    fields: played
  });
  assert.equal(result.state, 'resolved');
  assert.equal(result.season, 1);
  assert.equal(result.episode, 1);
  assert.equal(result.episodeTitle, 'The Big Shrink');

  normalizer.stop();
  assert.equal(Lampa.Player.play.name, 'play');
});

test('Online Mod adapter suppresses provider labels as episode titles', () => {
  const normalizer = createPlaybackNormalizer({
    pluginAdapters: [createOnlineModPluginAdapter()],
    balancerAdapters: []
  });
  const result = normalizer.resolve({
    playdata: { title: 'S0 / Series 1' },
    activity: { fields: { component: 'online_mod' } }
  }, {
    card: { title: 'Detective Conan' },
    fields: { title: 'S0 / Series 1' }
  });
  assert.equal(result.state, 'resolved');
  assert.equal(result.season, 1);
  assert.equal(result.episode, 1);
  assert.equal(result.episodeTitle, null);
});
