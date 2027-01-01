import test from 'node:test';
import assert from 'node:assert/strict';
import { performForkToWorkspace, latestCompletedPrefixBoundary } from '../src/fork-to-workspace.js';

const SOURCE = 'session-source';
const PATH = 'F:\\targets\\after';
const EVENTS = [
  { seq: 0, type: 'session/start' }, { seq: 1, type: 'turn/start' },
  { seq: 2, type: 'user/message', surfaceOp: 'append' }, { seq: 3, type: 'turn/end' },
  { seq: 4, type: 'session/title' }, { seq: 5, type: 'agent/inbox/spliced' },
];
function setup(overrides = {}) {
  const calls = [];
  const child = { flush: async () => calls.push('flush'), close: async () => calls.push('close') };
  const ws = { id: 'ws-target', defaultEnvironmentId: 'env-target', title: 'after', sessionIds: [], ...overrides.ws };
  const agent = { session: {}, status: 'idle', inbox: { hasPending: false } };
  let installedModelSelection = 0;
  let publishedId;
  let directory = 'F:\\old';
  const ctx = {
    sessionQuery: { observeSession: async (id) => {
      calls.push(['observe', id]);
      if (overrides.observeError) throw overrides.observeError;
      return { header: { id: SOURCE, cwd: 'F:\\old' }, events: EVENTS, projections: { values: { agentPreset: 'standard' } },
        data: { fork: async (id, opts) => { calls.push(['fork', id, opts]); return child; } },
        [Symbol.dispose]() { calls.push('dispose'); } };
    } },
    get: (key) => key === 'agentPresets' ? (overrides.presets === null ? undefined : overrides.presets ?? { resolve: async (id) => ({ id: id ?? 'default' }), mount: async (agentCtx, id) => calls.push(['mount', id]) }) : undefined,
    agentDefaultModel: { currentSelection: () => ({ provider: 'host-provider', model: 'host-model', reasoningEffort: 'high' }) },
    agents: {
      get: (id) => publishedId === undefined ? undefined : id === publishedId ? agent : undefined,
      createFromData: async (data, options) => {
        calls.push(['publish', data, options]);
        if (overrides.publishError) throw overrides.publishError;
        await options.setup({});
        publishedId = calls.find(c => Array.isArray(c) && c[0] === 'fork')[1];
        return { agent, dispose() {} };
      },
    },
    workspaceRegistry: { archivedSessionIds: [], create: async (p) => { calls.push(['create', p]); if (overrides.wsError) throw overrides.wsError; return ws; },
      environments: { mainDirectory: (id) => { calls.push(['main-directory', id]); if (overrides.envError) throw overrides.envError; return overrides.actualPath ?? 'F:\\real-target'; } } },
    workingDirectory: { get: () => directory, set: async (a, p) => { calls.push(['set', a, p]); if (overrides.setError) throw overrides.setError; directory = p; return p; } },
    ...overrides.ctx,
  };
  ws.attachSession = async (id) => { calls.push(['attach', id]); if (overrides.attachError) throw overrides.attachError; ws.sessionIds.push(id); };
  return { calls, ctx, child, ws, agent, install: () => { installedModelSelection += 1; calls.push('install-model-selection'); }, count: () => installedModelSelection };
}
const request = (extra = {}) => ({ sessionId: SOURCE, path: PATH, ...extra });

test('official default boundary: standalone events include title but stop before turns, steps, messages and inbox input', () => {
  assert.equal(latestCompletedPrefixBoundary(EVENTS), 4);
  assert.equal(latestCompletedPrefixBoundary(EVENTS.slice(0, 5).map((e, i) => e.seq === 4 ? { ...e, type: 'turn/start' } : e)), 3);
  assert.equal(latestCompletedPrefixBoundary(EVENTS.slice(0, 5).map((e, i) => e.seq === 4 ? { ...e, type: 'user/message', surfaceOp: 'append' } : e)), 3);
  assert.equal(latestCompletedPrefixBoundary(EVENTS.slice(0, 5).map((e, i) => e.seq === 4 ? { ...e, type: 'step/start' } : e)), 3);
  assert.equal(latestCompletedPrefixBoundary([{ seq: 0, type: 'turn/end' }, { seq: 1, type: 'step/start' }, { seq: 2, type: 'session/title' }]), 0);
  assert.equal(latestCompletedPrefixBoundary([{ seq: 0, type: 'turn/start' }, { seq: 1, type: 'turn/end' }]), 1);
  assert.equal(latestCompletedPrefixBoundary([{ seq: 0, type: 'turn/start' }]), undefined);
  assert.equal(latestCompletedPrefixBoundary([]), undefined);
  assert.equal(latestCompletedPrefixBoundary([{ seq: 0, type: 'turn/end' }, { seq: 2, type: 'turn/end' }]), undefined);
});

test('rc.2 stored-only boundary ignores an in-memory interrupted closer beyond persistedEventCount', async () => {
  const t = setup(); const original = t.ctx.sessionQuery.observeSession;
  t.ctx.sessionQuery.observeSession = async () => {
    const o = await original(SOURCE);
    return { ...o, persistedEventCount: 3,
      events: [...EVENTS.slice(0, 3), { seq: 3, type: 'turn/end', data: { reason: { kind: 'interrupted' } } }, { seq: 4, type: 'session/title' }],
      data: { ...o.data, readEvents: async (...args) => {
        assert.deepEqual(args, [0, 3]); return o.events.slice(0, 3).map((e, i) => e.type === 'turn/end' ? { ...e, seq: i, data: { reason: { kind: 'interrupted' } } } : e);
      } } };
  };
  const result = await performForkToWorkspace(t.ctx, request(), t.install);
  assert.equal(result.code, 'fork-unavailable'); assert.equal(t.calls.includes('dispose'), true);
  assert.equal(t.calls.some(c => Array.isArray(c) && c[0] === 'create'), false);
});

test('creates a NEW fork, flushes before ownership transfer, attaches and repairs only the child', async () => {
  const t = setup();
  const result = await performForkToWorkspace(t.ctx, request({ unexpected: 'ignored by policy projection' }), t.install);
  assert.equal(result.ok, true);
  assert.equal(t.count(), 1);
  assert.equal(result.sourceSessionId, SOURCE);
  assert.match(result.sessionId, /^session-[0-9a-f-]{36}$/);
  assert.notEqual(result.sessionId, SOURCE);
  assert.equal(result.workspaceId, 'ws-target');
  assert.equal(result.workspacePath, 'F:\\real-target');
  assert.equal(result.workspaceTitle, 'after');
  assert.equal(result.boundarySeq, 4);
  assert.equal(result.directoryRepaired, true);
  assert.deepEqual(t.calls.map(c => Array.isArray(c) ? c[0] : c), ['observe', 'create', 'main-directory', 'fork', 'flush', 'publish', 'install-model-selection', 'mount', 'attach', 'set', 'dispose']);
  assert.deepEqual(t.calls.find(c => Array.isArray(c) && c[0] === 'main-directory'), ['main-directory', 'env-target']);
  const fork = t.calls.find(c => Array.isArray(c) && c[0] === 'fork');
  assert.deepEqual(fork[2], { at: 4, meta: { cwd: 'F:\\real-target', agentPreset: 'standard' } });
  const publish = t.calls.find(c => Array.isArray(c) && c[0] === 'publish');
  assert.equal(publish[1], t.child);
  assert.deepEqual(publish[2].agentOptions, { provider: 'host-provider', model: 'host-model' });
  assert.equal(publish[2].mode, 'create');
  assert.equal(t.calls.indexOf('flush') < t.calls.indexOf(publish), true);
  const repair = t.calls.find(c => Array.isArray(c) && c[0] === 'set');
  assert.equal(repair[1], t.agent);
  assert.equal(repair[2], 'F:\\real-target');
  assert.equal(t.calls.some(c => Array.isArray(c) && c[0] === 'set' && c[1] !== t.agent), false);
  assert.ok(t.calls.indexOf(t.calls.find(c => c[0] === 'main-directory')) < t.calls.indexOf(t.calls.find(c => c[0] === 'fork')));
  assert.equal(t.ws.sessionIds[0], result.sessionId);
  assert.deepEqual(t.ws.sessionIds, [result.sessionId]);
  assert.equal(t.calls.at(-1), 'dispose');
});

test('already-canonical target needs no notice, and an existing workspace title is never written', async () => {
  const t = setup({ ws: { title: 'Custom name' } });
  t.ctx.workingDirectory.get = () => 'F:\\real-target';
  const r = await performForkToWorkspace(t.ctx, request(), t.install);
  assert.equal('path' in t.ws, false); // rc.2 workspaces expose environments, not a directory field
  assert.equal(r.ok, true);
  assert.equal(r.workspaceTitle, 'Custom name');
  assert.equal(r.directoryRepaired, false);
  assert.equal(t.calls.some(c => Array.isArray(c) && c[0] === 'set'), false);
  assert.equal(t.calls.filter(c => Array.isArray(c) && c[0] === 'create').length, 1);
  assert.deepEqual(t.calls.find(c => Array.isArray(c) && c[0] === 'create'), ['create', PATH]); // No title or force flag.
  assert.equal(t.calls.at(-1), 'dispose');
});

test('rejects invalid input before touching any service', async () => {
  for (const bad of [null, [], {}, { sessionId: ' ', path: PATH }, { sessionId: 'x'.repeat(513), path: PATH },
    { sessionId: SOURCE, path: 'relative' }, { sessionId: SOURCE, path: ' ' }, { sessionId: SOURCE, path: 'x'.repeat(32769) },
    { sessionId: SOURCE, path: PATH + '\0x' }, { sessionId: 5, path: PATH }]) {
    let touched = false;
    const r = await performForkToWorkspace({ get() { touched = true; } }, bad);
    assert.equal(r.ok, false); assert.equal(touched, false);
  }
});

test('source guards: missing, archived, busy, pending input, and special origins create nothing', async () => {
  const missing = Object.assign(new Error('gone'), { code: 'SESSION_QUERY_SESSION_NOT_FOUND' });
  const t = setup({ observeError: missing });
  assert.equal((await performForkToWorkspace(t.ctx, request(), t.install)).code, 'session-not-found');
  assert.equal(t.calls.some(c => Array.isArray(c) && c[0] === 'create'), false);
  const a = setup(); a.ctx.workspaceRegistry.archivedSessionIds = [SOURCE];
  assert.equal((await performForkToWorkspace(a.ctx, request(), a.install)).code, 'session-archived'); assert.equal(a.calls.length, 0);
  for (const status of ['running', 'idle']) for (const pending of [false, true]) {
    if (status === 'idle' && !pending) continue;
    const b = setup(); b.ctx.agents.get = () => ({ status, inbox: { hasPending: pending } });
    assert.equal((await performForkToWorkspace(b.ctx, request(), b.install)).code, 'session-busy'); assert.equal(b.calls.length, 0);
  }
  for (const origin of ['subagent', 'side', 'rewind']) {
    const c = setup(); const original = c.ctx.sessionQuery.observeSession;
    c.ctx.sessionQuery.observeSession = async () => ({ ...(await original(SOURCE)), header: { id: SOURCE, origin } });
    assert.equal((await performForkToWorkspace(c.ctx, request(), c.install)).code, 'unsupported-session'); assert.equal(c.calls.includes('dispose'), true);
  }
});

test('blank or unfinished conversations are refused without manufacturing a boundary', async () => {
  for (const events of [[], [{ seq: 0, type: 'turn/start' }]]) {
    const t = setup(); const original = t.ctx.sessionQuery.observeSession;
    t.ctx.sessionQuery.observeSession = async () => ({ ...(await original(SOURCE)), events });
    assert.equal((await performForkToWorkspace(t.ctx, request(), t.install)).code, 'fork-unavailable');
    assert.equal(t.calls.some(c => Array.isArray(c) && c[0] === 'create'), false);
    assert.equal(t.calls.includes('dispose'), true);
  }
});

test('uses the official composition setup, preserves resolved preset, and accepts a Host without presets', async () => {
  const t = setup();
  const r = await performForkToWorkspace(t.ctx, request(), t.install);
  assert.equal(r.ok, true);
  assert.equal(t.count(), 1);
  assert.deepEqual(t.calls.find(c => Array.isArray(c) && c[0] === 'mount'), ['mount', 'standard']);
  // The setup installs model selection before the preset is mounted.
  assert.ok(t.calls.indexOf('install-model-selection') < t.calls.indexOf(t.calls.find(c => Array.isArray(c) && c[0] === 'mount')));
  const noPreset = setup({ presets: null }); const original = noPreset.ctx.sessionQuery.observeSession;
  noPreset.ctx.sessionQuery.observeSession = async () => ({ ...(await original(SOURCE)), projections: { values: {} } });
  const r2 = await performForkToWorkspace(noPreset.ctx, request(), noPreset.install);
  assert.equal(r2.ok, true);
  assert.equal('agentPreset' in noPreset.calls.find(c => c[0] === 'fork')[2].meta, false);
  assert.equal(noPreset.count(), 1);
  assert.equal(noPreset.calls.some(c => Array.isArray(c) && c[0] === 'mount'), false);
});

test('preset and model preflight refuse before creating a workspace; mount failures are reported', async () => {
  const missing = setup({ presets: { resolve: async () => { throw new Error('missing preset'); } } });
  assert.equal((await performForkToWorkspace(missing.ctx, request(), missing.install)).code, 'preset-unavailable');
  assert.equal(missing.calls.some(c => Array.isArray(c) && c[0] === 'create'), false);
  const broken = setup({ presets: { resolve: async () => ({ id: 'standard', broken: 'bad' }) } });
  assert.equal((await performForkToWorkspace(broken.ctx, request(), broken.install)).code, 'preset-unavailable');
  const noPresets = setup({ presets: null });
  assert.equal((await performForkToWorkspace(noPresets.ctx, request(), noPresets.install)).code, 'preset-unavailable');
  const noModel = setup(); noModel.ctx.agentDefaultModel.currentSelection = () => ({});
  assert.equal((await performForkToWorkspace(noModel.ctx, request(), noModel.install)).code, 'model-unavailable');
  assert.equal(noModel.calls.some(c => Array.isArray(c) && c[0] === 'create'), false);
  const mount = setup(); const original = mount.ctx.get;
  mount.ctx.get = (key) => {
    const value = original(key);
    if (value) value.mount = async () => { throw new Error('mount failed'); };
    return value;
  };
  const r = await performForkToWorkspace(mount.ctx, request(), mount.install);
  assert.equal(r.ok, false); assert.equal(r.code, 'partial-fork'); assert.equal(r.stage, 'publish');
  assert.match(r.childId, /^session-/); assert.equal(mount.count(), 1);
});

test('path failures are classified; failures after a fork report partial state and never retry', async () => {
  const missing = Object.assign(new Error('nope'), { code: 'ENOENT' });
  const a = setup({ wsError: missing });
  const r = await performForkToWorkspace(a.ctx, request(), a.install);
  assert.equal(r.code, 'path-not-found'); assert.equal(r.childId, undefined); assert.equal(a.calls.includes('dispose'), true);
  const b = setup({ wsError: new Error('invalid path') });
  assert.equal((await performForkToWorkspace(b.ctx, request(), b.install)).code, 'path-invalid');
  // A missing environment lookup is a confirmed preparation failure, never a newly-created fork.
  for (const override of [{ envError: new Error('environment unavailable') }, { actualPath: '' }, { actualPath: 42 }]) {
    const bad = setup(override);
    const r = await performForkToWorkspace(bad.ctx, request(), bad.install);
    assert.equal(r.ok, false); assert.equal(r.code, 'incomplete'); assert.equal(r.stage, 'target-directory');
    assert.equal(r.workspaceId, 'ws-target'); assert.equal(r.childId, undefined);
    assert.ok(r.message.length > 0);
    assert.equal(bad.calls.some(c => Array.isArray(c) && c[0] === 'fork'), false);
    assert.equal(bad.calls.includes('dispose'), true);
  }
  for (const [override, stage] of [['publishError', 'publish'], ['attachError', 'attach'], ['setError', 'directory']]) {
    const t = setup({ [override]: new Error(stage + ' failed') });
    if (override === 'attachError') t.ctx.workingDirectory.get = () => 'F:\\real-target';
    const result = await performForkToWorkspace(t.ctx, request(), t.install);
    assert.equal(result.ok, false); assert.equal(result.code, 'partial-fork'); assert.equal(result.stage, stage);
    assert.match(result.childId, /^session-/); assert.equal(result.workspaceId, 'ws-target');
    assert.equal(t.calls.filter(c => Array.isArray(c) && c[0] === 'fork').length, 1);
    assert.equal(t.calls.filter(c => Array.isArray(c) && c[0] === 'publish').length, 1);
    assert.equal(t.calls.at(-1), 'dispose');
    if (override === 'publishError') assert.equal(t.calls.includes('close'), false); // Ownership passed to the registry.
    if (override === 'attachError') assert.equal(t.calls.includes('close'), false);
  }
});

test('data-fork and flush failures release the not-yet-owned writable data, and no child ID is claimed', async () => {
  for (const kind of ['fork-data', 'flush']) {
    const t = setup(); const original = t.ctx.sessionQuery.observeSession;
    let id;
    t.ctx.sessionQuery.observeSession = async () => {
      const o = await original(SOURCE);
      o.data.fork = async (childId, options) => {
        id = childId;
        if (kind === 'fork-data') throw new Error('disk full');
        return t.child;
      };
      return o;
    };
    if (kind === 'flush') t.child.flush = async () => { throw new Error('flush failed'); };
    const r = await performForkToWorkspace(t.ctx, request(), t.install);
    assert.equal(r.ok, false); assert.equal(r.code, 'incomplete'); assert.equal(r.stage, kind); assert.equal(r.childId, undefined);
    assert.match(id, /^session-/); assert.equal(t.calls.includes('close'), kind === 'flush'); assert.equal(t.calls.includes('dispose'), true);
  }
});

test('a source that becomes busy during preflight is refused after Workspace creation with no fork', async () => {
  const t = setup(); let busy = false;
  t.ctx.agents.get = () => busy ? { status: 'running', inbox: { hasPending: false } } : undefined;
  const get = t.ctx.get;
  t.ctx.get = (key) => {
    const value = get(key);
    if (value) {
      const resolve = value.resolve;
      value.resolve = async (...args) => { busy = true; return resolve(...args); };
      t.ctx.agents.get = () => busy ? { status: 'running', inbox: { hasPending: false } } : undefined;
    }
    return value;
  };
  const r = await performForkToWorkspace(t.ctx, request(), t.install);
  assert.equal(r.ok, false); assert.equal(r.code, 'incomplete'); assert.equal(r.stage, 'guard');
  assert.equal(t.calls.includes('fork'), false); assert.equal(t.calls.includes('dispose'), true);
});
