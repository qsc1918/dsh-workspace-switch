import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PATH_LENGTH, MAX_SESSION_ID_LENGTH, failure, validateForkRequest } from '../src/policy.js';

const id = 'session-123';
const ok = (sessionId, path) => ({ ok: true, sessionId, path });

test('accepts local absolute folder paths and trims the request strings', () => {
  for (const path of ['C:\\projects\\app', 'D:/work/app with spaces/项目', '\\\\server\\share\\project', '\\\\?\\C:\\very\\long\\project', '/tmp/project']) {
    assert.deepEqual(validateForkRequest({ sessionId: `  ${id}  `, path: ` \t${path}\n ` }), ok(id, path));
  }
});

test('projects only validated fields and does not mutate the request', () => {
  const input = { sessionId: id, path: 'C:\\app', title: 'ignored', extra: { anything: true } };
  assert.deepEqual(validateForkRequest(input), ok(id, 'C:\\app'));
  assert.equal(input.sessionId, id); assert.equal(input.path, 'C:\\app');
  assert.equal('title' in validateForkRequest(input), false);
});

test('rejects non-plain-object, missing, and non-string fields before any filesystem work', () => {
  for (const input of [undefined, null, true, 0, NaN, 'text', Symbol('x'), [], [id, 'C:\\app']]) {
    assert.deepEqual(validateForkRequest(input), failure('invalid-request', 'The request must contain a source sessionId and a target folder path.'));
  }
  for (const input of [{}, { sessionId: id }, { path: 'C:\\app' }, { sessionId: 1, path: 'C:\\app' }, { sessionId: id, path: null }, { sessionId: id, path: ['C:\\app'] }]) {
    assert.deepEqual(validateForkRequest(input), failure('invalid-request', 'The source sessionId and target folder path must be strings.'));
  }
});

test('rejects empty, overlong, NUL-containing or whitespace-only IDs at the boundary', () => {
  for (const sessionId of ['', '   ', '\t\n', 'a\0b', 'a'.repeat(MAX_SESSION_ID_LENGTH + 1)]) {
    assert.equal(validateForkRequest({ sessionId, path: 'C:\\app' }).code, 'invalid-session-id');
  }
  assert.equal(validateForkRequest({ sessionId: 'a'.repeat(MAX_SESSION_ID_LENGTH), path: 'C:\\app' }).ok, true);
});

test('rejects empty, overlong or NUL-containing paths at the boundary', () => {
  for (const path of ['', '  \t\n', 'C:\\app\0hidden', 'a'.repeat(MAX_PATH_LENGTH + 1)]) {
    assert.equal(validateForkRequest({ sessionId: id, path }).code, 'invalid-path');
  }
  assert.equal(validateForkRequest({ sessionId: id, path: 'C:\\' + 'a'.repeat(MAX_PATH_LENGTH - 3) }).ok, true);
});

test('rejects relative and drive-relative paths without resolving them here', () => {
  for (const path of ['.', '..', 'app', './app', '../app', 'folder/subfolder', 'C:app', 'C:', '~/app', 'relative\\folder']) {
    assert.equal(validateForkRequest({ sessionId: id, path }).code, 'invalid-path', path);
  }
});

test('validation is read-only and preserves absolute path spelling for the Workspace service', () => {
  assert.equal(validateForkRequest({ sessionId: id, path: 'C:\\existing\\..\\folder\\' }).path, 'C:\\existing\\..\\folder\\');
});

test('failure has a stable code, message and optional explicit detail', () => {
  assert.deepEqual(failure('partial-fork', 'Inspect the child.', { childId: 'session-x', stage: 'attach' }), { ok: false, code: 'partial-fork', message: 'Inspect the child.', childId: 'session-x', stage: 'attach' });
  assert.deepEqual(failure('session-busy', 'Wait.'), { ok: false, code: 'session-busy', message: 'Wait.' });
});
