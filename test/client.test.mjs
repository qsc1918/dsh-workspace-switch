import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/client.js', import.meta.url), 'utf8');
/** Evaluate the plain module-loader wrapper. Pure helper/wiring tests only: no React render, DOM events or browser claim. */
function loadClient() {
  let registration;
  const context = vm.createContext({ window: { __ModuleLoader__: { load(value) { registration = value; } } } });
  new vm.Script(source, { filename: 'client.js' }).runInContext(context);
  assert.equal(registration.id, 'dsh-workspace-switch');
  assert.equal(typeof registration.factory, 'function');
  const module = registration.factory((name) => {
    if (name === 'react') return { createElement: () => null, useState: () => [], useEffect: () => {}, useRef: () => ({}), useId: () => 'test', Fragment: 'fragment' };
    throw new Error('Unexpected top-level require: ' + name);
  });
  return { registration, module };
}
const { module } = loadClient();
const helpers = module.__workspaceSwitchTest;
const clone = value => JSON.parse(JSON.stringify(value));
const decode = value => clone(helpers.decodeForkResult(value));
const validate = value => clone(helpers.validatePathInput(value));
const success = { ok: true, sourceSessionId: 'session-source', sessionId: 'session-child', workspaceId: 'ws-123', workspacePath: 'D:\\new', workspaceTitle: 'new', boundarySeq: 4, directoryRepaired: false };
const refusal = { ok: false, code: 'session-busy', message: 'Wait.' };

test('module registration is side-effect free and declares the gateway, sessions and navigation injections', () => {
  assert.equal(module.name, 'dsh-workspace-switch');
  assert.deepEqual(Array.from(module.inject), ['slots', 'sessions', 'uiWorkspace']);
  assert.equal(typeof module.apply, 'function');
  assert.equal(typeof helpers.decodeForkResult, 'function');
  assert.equal(typeof helpers.parseForkRequest, 'function');
  assert.equal(typeof helpers.parseForkResult, 'function');
});

test('evaluation does not need DOM, fetch or timers', () => {
  const context = vm.createContext({ window: { __ModuleLoader__: { load() {} } } });
  new vm.Script(source, { filename: 'client.js' }).runInContext(context);
});

test('new contract contains no in-place relocation or same-session UI', () => {
  assert.doesNotMatch(source, /performRelocate|service\.relocate|decodeRelocateResult|validateRelocateRequest|sameDirectory|workspaceUnchanged|previousDirectory/);
  assert.doesNotMatch(source, /ctx\.sessions\.binding|projectionsBySession/);
  assert.match(source, /service\.forkToWorkspace\(\{ sessionId, path: check\.path \}\)/);
  assert.match(source, /remote\.\$mount\(\{ package: NS, descriptors: \[DESCRIPTOR\] \}\)/);
  assert.match(source, /ctx\.sessions\.refreshProjections\(value\.sessionId\)/);
  assert.match(source, /ctx\.uiWorkspace\.openSession\(value\.sessionId\)/);
  assert.match(source, /newSession|dialog\.newSession/);
});

test('strict descriptor is a direct, one-request fork method with parsers on both sides', () => {
  const { descriptor } = helpers;
  assert.equal(descriptor.service, 'workspaceSwitch');
  assert.equal(descriptor.namespace, 'workspaceSwitch');
  assert.equal(descriptor.method, 'forkToWorkspace');
  assert.deepEqual(clone(descriptor.invocation), { kind: 'direct' });
  assert.equal(descriptor.parameters.length, 1);
  assert.equal(descriptor.parameters[0].wire, 'request');
  assert.equal(descriptor.parameters[0].source, 'json');
  assert.equal(descriptor.parameters[0].codec.mode, 'strict');
  assert.equal(descriptor.result.mode, 'strict');
  assert.equal(typeof descriptor.result.create, 'function');
  assert.equal(typeof descriptor.parameters[0].codec.create, 'function');
  const parseInput = descriptor.parameters[0].codec.create().parse;
  const parseOutput = descriptor.result.create().parse;
  const request = { sessionId: 'session-source', path: 'C:\\projects\\app' };
  assert.deepEqual(clone(parseInput(request)), request);
  assert.deepEqual(clone(parseOutput(success)), success);
  assert.deepEqual(clone(parseOutput(refusal)), refusal);
});

test('input parser rejects extra or malformed fields and preserves the trimmed path', () => {
  const parse = helpers.descriptor.parameters[0].codec.create().parse;
  for (const bad of [null, [], {}, { sessionId: 'session-source' }, { ...{ sessionId: 'session-source', path: 'C:\\a' }, extra: true },
    { sessionId: '   ', path: 'C:\\a' }, { sessionId: 'session-source', path: 'relative' }, { sessionId: 'session-source', path: ' C:\\a ' }]) {
    assert.throws(() => parse(bad));
  }
  const request = { sessionId: 'session-source', path: 'C:\\a' };
  assert.deepEqual(clone(parse(request)), request);
});

test('result parser requires every success field and the new identity to differ from the source', () => {
  const parse = helpers.descriptor.result.create().parse;
  for (const key of ['sourceSessionId', 'sessionId', 'workspaceId', 'workspacePath', 'workspaceTitle']) {
    for (const bad of [undefined, null, '', false]) assert.throws(() => parse({ ...success, [key]: bad }), undefined, key);
  }
  for (const bad of [undefined, null, '', false, -1, 1.5, '4']) {
    assert.throws(() => parse({ ...success, boundarySeq: bad }), undefined, 'boundarySeq');
  }
  for (const bad of [undefined, null, '', 1, 'false']) {
    assert.throws(() => parse({ ...success, directoryRepaired: bad }), undefined, 'directoryRepaired');
  }
  assert.throws(() => parse({ ...success, sessionId: success.sourceSessionId }));
  assert.throws(() => parse({ ...success, boundarySeq: -1 }));
  assert.throws(() => parse({ ...success, boundarySeq: 1.5 }));
  assert.throws(() => parse({ ...success, extra: true }));
  assert.equal(parse({ ...success, directoryRepaired: true }).directoryRepaired, true);
});

test('partial forks identify the possible child and Workspace; plain refusals cannot invent them as successes', () => {
  const partial = { ok: false, code: 'partial-fork', message: 'Check the child.', stage: 'attach', childId: 'session-child', workspaceId: 'ws-123' };
  assert.deepEqual(decode(partial), { kind: 'refusal', value: partial });
  for (const bad of [{ ...partial, childId: undefined }, { ...partial, workspaceId: undefined }, { ...partial, stage: '' }, { ...partial, childId: 'x'.repeat(513) }]) {
    assert.deepEqual(decode(bad), { kind: 'malformed' });
  }
  const incomplete = { ok: false, code: 'incomplete', message: 'Check the workspace.', stage: 'guard', workspaceId: 'ws-123' };
  assert.deepEqual(decode(incomplete), { kind: 'refusal', value: incomplete });
  for (const bad of [null, [], {}, { ok: true }, { ok: false }, { ok: false, code: '', message: 'x' }, { ok: false, code: 'x', message: 5 }, { ...refusal, extra: true }]) {
    assert.deepEqual(decode(bad), { kind: 'malformed' });
  }
});

test('gateway success is unwrapped exactly once, including a business refusal value', () => {
  assert.deepEqual(decode({ ok: true, value: success }), { kind: 'success', value: success });
  assert.deepEqual(decode({ ok: true, value: refusal }), { kind: 'refusal', value: refusal });
  for (const bad of [{ ok: true }, { ok: true, value: null }, { ok: true, value: success, extra: 1 }, { ok: true, value: { ok: true, value: success } },
    { ok: true, value: { ...success, ok: false } }, { ok: false, value: success }]) {
    assert.deepEqual(decode(bad), { kind: 'malformed' }, JSON.stringify(bad));
  }
});

test('gateway failures are uncertain outcomes, not a refusal to blindly retry or a reason to report success', () => {
  assert.deepEqual(decode({ ok: false, error: { code: 'gateway/transport', message: 'closed' } }), { kind: 'gateway', code: 'gateway/transport', message: 'closed' });
  assert.deepEqual(decode({ ok: false, error: { code: 'gateway/internal' } }), { kind: 'gateway', code: 'gateway/internal', message: '' });
  assert.deepEqual(decode({ ok: false, error: { code: '', message: 'unknown' } }), { kind: 'malformed' });
  assert.match(source, /decoded\.kind === 'network' \|\| decoded\.kind === 'gateway' \? 'dialog\.network'/);
});

test('path hint accepts drive, UNC and POSIX absolute forms after trimming', () => {
  for (const path of ['C:\\projects\\app', 'd:/projects/app', '\\\\server\\share\\app', '/home/me/app']) {
    assert.deepEqual(validate(`  ${path}\n`), { ok: true, path });
  }
});

test('path hint rejects empty, relative and drive-relative input before calling the Host', () => {
  for (const raw of ['', '  ', undefined, null, 42, {}]) assert.deepEqual(validate(raw), { ok: false, code: 'missing' }, String(raw));
  for (const raw of ['.', '../app', 'app', 'C:app', 'C:']) assert.equal(validate(raw).code, 'absolute');
});

test('path hint rejects NUL and overlong input and accepts the exact maximum', () => {
  assert.equal(validate('C:\\bad\0name').code, 'invalid');
  assert.equal(validate('C:\\' + 'x'.repeat(32765)).ok, true);
  assert.equal(validate('C:\\' + 'x'.repeat(32766)).code, 'tooLong');
});

test('every Host refusal code has both Chinese and English localized copy', () => {
  const codes = ['invalid-request', 'invalid-session-id', 'invalid-path', 'path-not-found', 'path-invalid', 'session-not-found', 'session-archived', 'session-busy',
    'unsupported-session', 'fork-unavailable', 'preset-unavailable', 'model-unavailable', 'unavailable', 'internal', 'incomplete', 'partial-fork'];
  for (const dictionary of Object.values(helpers.dictionaries)) {
    for (const code of codes) assert.equal(typeof dictionary['error.' + code], 'string', code);
    assert.equal(typeof dictionary['dialog.newSession'], 'string');
    assert.equal(typeof dictionary['dialog.openFailed'], 'string');
  }
  assert.match(helpers.dictionaries.zh['dialog.intro'], /原会话.*不会.*移动/);
  assert.match(helpers.dictionaries.zh['dialog.keep'], /新的会话 ID/);
  assert.match(helpers.dictionaries.zh['dialog.success'], /已新建 fork 到工作区/);
  assert.doesNotMatch(source, /切换工作目录|workspaceUnchanged/);
});

test('dialog wiring uses a native button, portal, pending guard and refresh before opening the child', () => {
  assert.match(source, /createPortal\(dialog, portalTarget\)/);
  assert.match(source, /const pendingRef = react\.useRef\(false\)/);
  assert.match(source, /pendingRef\.current = true; setPhase\('busy'\)/);
  assert.match(source, /if \(pendingRef\.current\) return;/);
  assert.match(source, /role: 'dialog', 'aria-modal': 'true'/);
  assert.match(source, /role: phase === 'error' \? 'alert' : 'status'/);
  assert.match(source, /event\.key === 'Escape'/);
  assert.match(source, /value\.sourceSessionId !== sessionId/);
  assert.match(source, /ctx\.sessions\.refreshProjections\(value\.sessionId\)/);
  assert.ok(source.indexOf('await ctx.sessions.refresh()') < source.indexOf('ctx.uiWorkspace.openSession(value.sessionId)'));
  assert.match(source, /let uiFailed = false/);
  assert.match(source, /The new conversation was created, but automatically opening it or refreshing the list failed/);
  // Success is not a loading state: only the explicit in-flight refresh flag shows that hint.
  assert.match(source, /const \[refreshing, setRefreshing\] = react\.useState\(false\)/);
  assert.match(source, /setMessage\(t\('dialog\.success'\)\); setPhase\('success'\); setRefreshing\(true\)/);
  assert.match(source, /refreshing \? h\('p', \{ className: 'dsh-ws-muted', role: 'status', 'aria-live': 'polite' \}, t\('dialog\.pending'\)\) : null/);
  assert.doesNotMatch(source, /phase === 'success' && !postNote \?/);
  const nav=source.indexOf('ctx.uiWorkspace.openSession(value.sessionId)');
  assert.ok(nav>source.indexOf('await ctx.sessions.refresh()'));
  assert.ok(nav<source.lastIndexOf('setRefreshing(false)'));
  assert.equal((source.match(/setRefreshing\(false\)/g) || []).length >= 4,true,'clears refreshing on settle and on reset/close');
});

test('menu-host dialog starts open and ignores initial header-trigger reset; closing the dialog does not change its source', () => {
  assert.match(source, /const \[open, setOpen\] = react\.useState\(props\.menu === true\)/);
  assert.match(source, /if \(initialSessionRef\.current === sessionId\) return; \/\/ A menu-host dialog starts open; only a later switch resets it\./);
  assert.match(source, /props\.menu \? previousFocusRef\.current : \(triggerRef\.current \|\| document\.activeElement\)/);
  assert.match(source, /if \(props\.menu && typeof props\.onClosed === 'function'\) \{ props\.onClosed\(\); return; \}/);
  assert.match(source, /ctx\.slots\.inject\(SLOT[\s\S]*inject: \(\) => \(\{ t \}\)/, 'header slot only reads its own supplied translation hook');
  assert.match(source, /return h\(react\.Fragment, null, props\.menu \? null : trigger, createPortal\(dialog, portalTarget\)\)/, 'menu-host dialog renders no extra header trigger');
});

test('rc.2 native sidebar menu contribution opens a dialog bound to the clicked session, separately from the open conversation', () => {
  assert.match(source, /ctx\.inject\(\['contextMenus'\]/);
  assert.match(source, /id: NS \+ '\.sidebar', target: 'session', order: 320/);
  assert.match(source, /label: t\('action\.label'\), icon: \{ key: 'workspace\.fork' \}/);
  assert.match(source, /menuCtx\.contextMenus\.close\(\); if \(isId\(target\.sessionId\) && menuBridge\.show\) menuBridge\.show\(target\.sessionId\)/);
  assert.match(source, /const \[menuSessionId, setMenuSessionId\] = react\.useState\(''\)/);
  assert.match(source, /sessionId: menuSessionId,/);
  assert.match(source, /react\.useState\(props\.menu === true\)/);
  assert.match(source, /ctx\.slots\.inject\('shell\.overlay', \(\) => ctx\.slots\.register\(\{ name: 'shell\.overlay', id: CODE \+ '\.dialog', order: -100, locale: NS \}, MenuHost\)\)/);
  assert.equal(module.__workspaceSwitchTest.menuRegistration, undefined);
});
