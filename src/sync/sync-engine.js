import { assertProvider } from '../providers/contracts.js';

export const RETRY_DELAYS_MS = [15_000, 30_000, 60_000, 120_000, 240_000];
const ACTIVE_LIST_REFRESH_MS = 15 * 60 * 1000;

function isSupportedListActivity(activity) { return String(activity?.component || '').toLowerCase() === 'favorite'; }
function normalizeFailure(error) { return { state: 'failed', status: Number(error?.status) || 0, code: String(error?.apiCode || error?.code || ''), message: String(error?.message || 'unknown').slice(0, 180), error }; }

export function createSyncEngine({ provider, modules = [], activity = null, playback = null, root = typeof window !== 'undefined' ? window : null, logger = null, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout, startupDelayMs = 5_000, activeListRefreshMs = ACTIVE_LIST_REFRESH_MS } = {}) {
  const activeProvider = assertProvider(provider);
  const registered = new Map();
  const startedModules = [];
  const participants = [];
  let started = false, transition = null, startupTimer = null, activeListTimer = null, retryTimer = null, playbackResumeTimer = null;
  let visibilityHandler = null, unsubscribeActivity = null, unsubscribePlayback = null, playbackActive = false;
  let lastCycleAt = 0, cyclePromise = null, cycleOptions = null, trailing = null;
  const retryState = new Map();

  for (const module of modules) {
    if (!module || typeof module.id !== 'string' || typeof module.start !== 'function') throw new TypeError('Every feature module must expose id and start()');
    if (registered.has(module.id)) throw new Error('Duplicate feature module: ' + module.id);
    registered.set(module.id, module);
    if (typeof module.poll === 'function') {
      const participantId = module.syncParticipantId || module.id;
      if (participants.some((participant) => (participant.syncParticipantId || participant.id) === participantId)) {
        throw new Error('Duplicate sync participant: ' + participantId);
      }
      participants.push(module);
    }
  }
  participants.sort((left, right) => (Number(left.syncOrder) || 0) - (Number(right.syncOrder) || 0));
  function log(level, event, details = {}) { logger?.[level]?.('sync_engine.' + event, details); }
  function isVisible() { return !root?.document?.hidden; }
  function currentActivity() { return typeof activity?.current === 'function' ? activity.current() : activity?.current || null; }
  function participantId(participant) { return participant?.syncParticipantId || participant?.id; }
  function mergeOptions(left, right) {
    if (left == null && right == null) return null;
    if (left == null) return {
      forceFull: right.forceFull === true,
      refreshActivities: right.refreshActivities === true,
      targets: new Set(right.targets || [])
    };
    if (right == null) return {
      forceFull: left.forceFull === true,
      refreshActivities: left.refreshActivities === true,
      targets: new Set(left.targets || [])
    };
    const leftTargets = new Set(left.targets || []);
    const rightTargets = new Set(right.targets || []);
    // An empty target set is the shared/full cycle. It must dominate any
    // targeted request being coalesced with it.
    const targets = !leftTargets.size || !rightTargets.size
      ? new Set()
      : new Set([...leftTargets, ...rightTargets]);
    return {
      forceFull: left.forceFull === true || right.forceFull === true,
      refreshActivities: left.refreshActivities === true || right.refreshActivities === true,
      targets
    };
  }
  function mergePending(cycle, pending, incoming) {
    // A full in-flight cycle is an intent token that must carry through to
    // trailing work. A targeted cycle has already covered its targets, so only
    // new pending requests belong in the next cycle.
    return cycle?.targets.size === 0
      ? mergeOptions(mergeOptions(cycle, pending), incoming)
      : mergeOptions(pending, incoming);
  }
  function normalizeRequest(options = {}) {
    if (typeof options === 'string' || Array.isArray(options) || options instanceof Set) options = { targets: options };
    const targets = options.target || options.participant || options.participants || options.targets;
    const values = targets instanceof Set ? [...targets] : Array.isArray(targets) ? targets : targets ? [targets] : [];
    return { forceFull: options.forceFull === true, refreshActivities: options.refreshActivities === true, targets: new Set(values.map((value) => typeof value === 'string' ? value : participantId(value)).filter(Boolean)) };
  }
  function scheduleRetry() {
    if (retryTimer !== null) clearTimer(retryTimer);
    retryTimer = null;
    const due = [...retryState.values()].sort((a, b) => a.dueAt - b.dueAt)[0];
    if (!due || !started) return;
    retryTimer = setTimer(() => { retryTimer = null; const targets = [...retryState.entries()].filter(([, state]) => state.dueAt <= now()).map(([id]) => id); if (!targets.length) return scheduleRetry(); void requestSync({ targets }); }, Math.max(0, due.dueAt - now()));
  }
  function scheduleParticipantRetry(participant) {
    const id = participantId(participant);
    const previous = retryState.get(id), attempt = previous?.attempt || 0;
    if (attempt >= RETRY_DELAYS_MS.length) {
      retryState.delete(id);
      scheduleRetry();
      return;
    }
    retryState.set(id, { attempt: attempt + 1, dueAt: now() + RETRY_DELAYS_MS[attempt] });
    log('warn', 'participant_retry_scheduled', { id, attempt: attempt + 1, delayMs: RETRY_DELAYS_MS[attempt] });
    scheduleRetry();
  }
  async function runCycle(options) {
    const results = [], targeted = options.targets.size > 0;
    for (const participant of participants) {
      if (targeted && !options.targets.has(participantId(participant))) continue;
      let result;
      try { result = await participant.poll({ forceFull: options.forceFull, refreshActivities: options.refreshActivities }); }
      catch (error) { result = normalizeFailure(error); }
      const id = participantId(participant);
      results.push({ id, result });
      if (participant.shouldRetry?.(result) === true) scheduleParticipantRetry(participant);
      else retryState.delete(id);
    }
    if (!targeted) lastCycleAt = now();
    return { state: 'complete', results, at: lastCycleAt };
  }
  function requestSync(options = {}) {
    const normalized = normalizeRequest(options);
    if (!started) return Promise.resolve({ state: 'stopped' });
    if (playbackActive) {
      trailing = mergePending(cycleOptions, trailing, normalized);
      return Promise.resolve({ state: 'deferred-playback' });
    }
    if (cyclePromise) {
      trailing = mergePending(cycleOptions, trailing, normalized);
      return cyclePromise;
    }
    cycleOptions = normalized;
    cyclePromise = runCycle(normalized).finally(() => {
      cyclePromise = null;
      cycleOptions = null;
      if (trailing && started && !playbackActive) { const next = trailing; trailing = null; void requestSync(next); }
      scheduleRetry();
    });
    return cyclePromise;
  }
  function scheduleActiveRefresh() {
    if (activeListTimer !== null) clearTimer(activeListTimer);
    activeListTimer = null;
    if (!started || !isSupportedListActivity(currentActivity())) return;
    activeListTimer = setTimer(async () => {
      activeListTimer = null;
      if (!started || !isSupportedListActivity(currentActivity())) return;
      if (isVisible()) await requestSync({ refreshActivities: true });
      scheduleActiveRefresh();
    }, activeListRefreshMs);
  }
  function onActivityChange(change) {
    const current = change?.current || null, previous = change?.previous || null;
    scheduleActiveRefresh();
    if (!isSupportedListActivity(current)) return;
    const entered = !isSupportedListActivity(previous) || current.component !== previous.component || current.type !== previous.type || change?.initial === true;
    if (entered) void requestSync({ refreshActivities: true });
  }
  function onPlaybackEvent(event) {
    if (event?.type === 'player:start') playbackActive = true;
    if (!['player:destroy', 'player:close', 'player:external'].includes(event?.type)) return;
    playbackActive = false;
    if (trailing) {
      const next = trailing;
      trailing = null;
      if (playbackResumeTimer !== null) clearTimer(playbackResumeTimer);
      playbackResumeTimer = setTimer(() => { playbackResumeTimer = null; if (started) void requestSync(next); }, 1_000);
    }
  }
  function onVisibilityChange() {
    if (isVisible() && (!lastCycleAt || now() - lastCycleAt >= activeListRefreshMs)) void requestSync({ refreshActivities: true });
    if (isVisible()) scheduleActiveRefresh();
  }
  async function stopStartedModules() {
    const errors = [];
    for (const module of startedModules.splice(0).reverse()) { if (typeof module.stop !== 'function') continue; try { await module.stop(); log('info', 'feature_stopped', { id: module.id, provider: activeProvider.id }); } catch (error) { errors.push({ id: module.id, message: error?.message || 'unknown' }); } }
    started = false;
    return errors;
  }
  async function cleanup({ stopModules = true } = {}) {
    for (const timer of ['startupTimer', 'activeListTimer', 'retryTimer', 'playbackResumeTimer']) {
      if (timer === 'startupTimer' && startupTimer !== null) clearTimer(startupTimer);
      if (timer === 'activeListTimer' && activeListTimer !== null) clearTimer(activeListTimer);
      if (timer === 'retryTimer' && retryTimer !== null) clearTimer(retryTimer);
      if (timer === 'playbackResumeTimer' && playbackResumeTimer !== null) clearTimer(playbackResumeTimer);
    }
    startupTimer = activeListTimer = retryTimer = playbackResumeTimer = null;
    try { unsubscribeActivity?.(); } catch (error) { log('warn', 'activity_unsubscribe_failed', { message: error?.message || 'unknown' }); }
    unsubscribeActivity = null;
    if (root?.document?.removeEventListener && visibilityHandler) {
      try { root.document.removeEventListener('visibilitychange', visibilityHandler); }
      catch (error) { log('warn', 'visibility_unsubscribe_failed', { message: error?.message || 'unknown' }); }
    }
    visibilityHandler = null;
    try { unsubscribePlayback?.(); } catch (error) { log('warn', 'playback_unsubscribe_failed', { message: error?.message || 'unknown' }); }
    unsubscribePlayback = null;
    trailing = null;
    cycleOptions = null;
    retryState.clear();
    playbackActive = false;
    if (!stopModules) { started = false; return []; }
    return stopStartedModules();
  }
  return Object.freeze({
    provider: activeProvider, requestSync, poll: requestSync,
    async start(context = {}) {
      if (started) return; if (transition) return transition;
      transition = (async () => {
        let currentModule = null;
        try {
          if (playback?.onEvent) unsubscribePlayback = playback.onEvent(onPlaybackEvent);
          for (const module of registered.values()) { currentModule = module; await module.start({ ...context, provider: activeProvider }); startedModules.push(module); log('info', 'feature_started', { id: module.id, provider: activeProvider.id }); }
          started = true;
          startupTimer = setTimer(() => { startupTimer = null; if (!lastCycleAt) void requestSync({ refreshActivities: true }); }, startupDelayMs);
          if (activity?.onChange) unsubscribeActivity = activity.onChange(onActivityChange);
          if (root?.document?.addEventListener) { visibilityHandler = onVisibilityChange; root.document.addEventListener('visibilitychange', visibilityHandler); }
        } catch (error) {
          log('error', 'feature_start_failed', { id: currentModule?.id || 'unknown', message: error?.message || 'unknown' });
          await cleanup();
          throw error;
        }
        finally { transition = null; }
      })();
      return transition;
    },
    async stop() {
      if (transition) await transition; if (!started && !startedModules.length) return;
      const errors = await cleanup();
      if (errors.length) { const error = new Error('One or more feature modules failed to stop'); error.code = 'FEATURE_STOP_FAILED'; error.failures = errors; throw error; }
    },
    listModules() { return [...registered.keys()]; }, listParticipants() { return participants.map(participantId); }, isStarted() { return started; }, getStartedModules() { return startedModules.map((module) => module.id); }, getState() { return { started, lastCycleAt, playbackActive, retrying: [...retryState.keys()] }; }
  });
}
