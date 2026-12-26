/** Request validation and failure helpers shared by the Host and its tests. */
import { isAbsolute } from 'node:path';

export const MAX_PATH_LENGTH = 32768;
export const MAX_SESSION_ID_LENGTH = 512;

/**
 * @param {string} code
 * @param {string} message
 * @param {Record<string, unknown>} [extra]
 */
export function failure(code, message, extra = {}) {
  return { ok: false, code, message, ...extra };
}

/**
 * Validate untrusted wire input without touching the filesystem.
 * @param {unknown} request
 */
export function validateForkRequest(request) {
  if (request === null || typeof request !== 'object' || Array.isArray(request)) {
    return failure('invalid-request', 'The request must contain a source sessionId and a target folder path.');
  }
  const { sessionId: rawId, path: rawPath } = /** @type {Record<string, unknown>} */ (request);
  if (typeof rawId !== 'string' || typeof rawPath !== 'string') {
    return failure('invalid-request', 'The source sessionId and target folder path must be strings.');
  }
  const sessionId = rawId.trim();
  const path = rawPath.trim();
  if (sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_LENGTH || sessionId.includes('\0')) {
    return failure('invalid-session-id', 'The source conversation ID is empty or malformed.');
  }
  if (path.length === 0 || path.length > MAX_PATH_LENGTH || path.includes('\0')) {
    return failure('invalid-path', 'Enter a non-empty folder path without control characters.');
  }
  if (!isAbsolute(path)) {
    return failure('invalid-path', 'Enter an absolute folder path.');
  }
  return { ok: true, sessionId, path };
}
