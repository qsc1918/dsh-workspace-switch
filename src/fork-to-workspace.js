/**
 * Create a NEW conversation by forking a completed prefix of the source, then place that child
 * in the target Workspace. Nothing in this module calls a model or edits the source session.
 * The individual operations are official APIs, but together they are not a transaction.
 */
import { randomUUID } from 'node:crypto';
import { failure, validateForkRequest } from './policy.js';

const PARTIAL = 'partial-fork';

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

// rc.2 stops standalone tails at step starts too and resolves the cut over stored events.
// See the installed rc.2 dsh-api-session-controller fork-cut.ts.
export function latestCompletedPrefixBoundary(events) {
  const endsTail = (event) => event.type === 'turn/start' || event.type === 'step/start' || event.type === 'agent/inbox/spliced'
    || (event.type === 'user/message' && event.surfaceOp === 'append');
  let lastTurnEnd;
  for (let index = events.length - 1; index >= 0; index -= 1) {
    if (events[index].type === 'turn/end') { lastTurnEnd = events[index]; break; }
  }
  if (lastTurnEnd === undefined) return undefined;
  let boundary = lastTurnEnd.seq;
  for (const next of events.slice(boundary + 1)) {
    if (endsTail(next)) break;
    boundary = next.seq;
  }
  return events[boundary]?.seq === boundary ? boundary : undefined;
}

function sourceBusy(ctx, sessionId) {
  const live = ctx.agents.get(sessionId);
  return live !== undefined && (live.status !== 'idle' || live.inbox.hasPending);
}

function sourceRejected(ctx, sessionId) {
  if (ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
    return failure('session-archived', 'Restore the archived source conversation before forking it.');
  }
  if (sourceBusy(ctx, sessionId)) {
    return failure('session-busy', 'The source conversation is running or has pending input. Wait until it is idle with no queued input.');
  }
  return undefined;
}

function pathFailure(error) {
  const code = error && typeof error === 'object' ? error.code : undefined;
  const detail = messageOf(error);
  if (code === 'ENOENT' || code === 'ENOTDIR' || /not a directory/i.test(detail)) {
    return failure('path-not-found', 'The target folder does not exist or is not a directory.');
  }
  return failure('path-invalid', 'DSH could not use that target folder as a Workspace.');
}

function partial(code, stage, text, workspaceId, childId) {
  return failure(code, `${text} Stopped at the ${stage} stage; it was not retried automatically.`, {
    stage,
    workspaceId,
    ...(childId === undefined ? {} : { childId }),
  });
}

/**
 * @param {any} ctx Host context with the injected public services.
 * @param {unknown} request Untrusted wire request: { sessionId, path }.
 */
export async function performForkToWorkspace(ctx, request, installModelSelection) {
  const input = validateForkRequest(request);
  if (!input.ok) return input;
  const { sessionId, path } = input;
  if (typeof installModelSelection !== 'function') {
    return failure('unavailable', 'The Host model-selection setup helper is unavailable. No fork was created.');
  }

  let observed;
  try {
    let model;
    let resolvedPreset;
    let setup;
    let boundary;
    try {
    const rejected = sourceRejected(ctx, sessionId);
    if (rejected) return rejected;
    try {
      observed = await ctx.sessionQuery.observeSession(sessionId);
    } catch (error) {
      if (error && typeof error === 'object' && error.code === 'SESSION_QUERY_SESSION_NOT_FOUND') {
        return failure('session-not-found', 'The source conversation was not found.');
      }
      throw error;
    }
    boundary = latestCompletedPrefixBoundary(typeof observed.data?.readEvents === 'function'
      ? await observed.data.readEvents(0, typeof observed.persistedEventCount === 'number' ? observed.persistedEventCount : typeof observed.cursor === 'number' ? observed.cursor + 1 : undefined)
      : observed.events);
    const header = observed.header;
    if (!header || header.id !== sessionId) throw new Error('The observation did not describe the requested source conversation.');
    const again = sourceRejected(ctx, sessionId);
    if (again) return again;
    if (header.origin !== undefined || header.parentSession !== undefined) {
      return failure('unsupported-session', 'Only ordinary conversations can be forked here. Subagent, side, rewind and delegated sessions are not supported.');
    }
    if (boundary === undefined) {
      return failure('fork-unavailable', 'This conversation has no completed turn to fork. Finish a turn first; a blank conversation is not copied.');
    }
    if (!observed.projections || !observed.projections.values) {
      throw new Error('The source observation did not include its Agent preset projection.');
    }
    const sourcePreset = observed.projections.values.agentPreset ?? undefined;
    if (sourcePreset !== undefined && typeof sourcePreset !== 'string') throw new Error('The source Agent preset projection is malformed.');
    const presets = typeof ctx.get === 'function' ? ctx.get('agentPresets') : undefined;
    if (sourcePreset !== undefined && presets === undefined) {
      return failure('preset-unavailable', 'The source uses an Agent preset, but this Host does not provide the preset registry. No fork was created.');
    }
    if (presets !== undefined) {
      let resolved;
      try { resolved = await presets.resolve(sourcePreset); } catch (error) {
        return failure('preset-unavailable', `The source Agent preset could not be resolved: ${messageOf(error)}`);
      }
      if (!resolved || typeof resolved.id !== 'string' || resolved.id === '' || resolved.broken !== undefined) {
        return failure('preset-unavailable', 'The source Agent preset is unavailable or broken. No fork was created.');
      }
      resolvedPreset = resolved.id;
    }
    // Mirror the official composition's two public setup steps here:
    // install the official model-selection hook and, when a registry exists, mount the preset.
    if (resolvedPreset !== undefined) {
      const presetId = resolvedPreset;
      setup = async (agentCtx) => {
        installModelSelection(agentCtx);
        await presets.mount(agentCtx, presetId);
      };
    } else {
      setup = (agentCtx) => { installModelSelection(agentCtx); };
    }
    const selection = ctx.agentDefaultModel.currentSelection();
    if (!selection || typeof selection.provider !== 'string' || selection.provider === ''
      || typeof selection.model !== 'string' || selection.model === '') {
      return failure('model-unavailable', 'The Host has no usable default model. No fork was created.');
    }
    // Like the official fork, pass the Host's current default provider/model, not the source's last choice.
    model = { provider: selection.provider, model: selection.model };
    } catch (error) {
      return failure('internal', `The source could not be prepared for forking: ${messageOf(error)}`);
    }

    let workspace;
    let workspacePath;
    try {
      // No title argument: a new Workspace gets the official default name, and an existing one keeps its name.
      workspace = await ctx.workspaceRegistry.create(path);
    } catch (error) {
      return pathFailure(error);
    }
    try {
      // rc.2 owns directories through the default environment, not Workspace.path.
      // Read it before publishing a fork so a missing registry contract cannot create an orphan.
      workspacePath = ctx.workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId);
      if (typeof workspacePath !== 'string' || workspacePath === '') throw new Error('The target Workspace has no usable main directory.');
    } catch (error) {
      return partial('incomplete', 'target-directory', `DSH could not confirm the target Workspace directory: ${messageOf(error)}`, workspace.id);
    }

    const workspaceId = workspace.id;
    const childId = `session-${randomUUID()}`;
    let child;
    let stage = 'guard';
    try {
      const rejected = sourceRejected(ctx, sessionId);
      if (rejected) {
        return partial('incomplete', 'guard', 'The target Workspace may have been created or reused, but no fork was started because the source became unavailable.', workspaceId);
      }
      stage = 'fork-data';
      child = await observed.data.fork(childId, {
        at: boundary,
        meta: {
          cwd: workspacePath,
          ...(resolvedPreset === undefined ? {} : { agentPreset: resolvedPreset }),
        },
      });
      stage = 'flush';
      await child.flush(); // Required before the Session Store takes ownership of this writable data.
      stage = 'publish';
      // The AgentRegistry owns `child` from this call onward, including when setup or publication fails.
      await ctx.agents.createFromData(child, { mode: 'create', agentOptions: model, setup });
      stage = 'attach';
      await workspace.attachSession(childId);
      stage = 'directory';
      const agent = ctx.agents.get(childId);
      if (agent === undefined) throw new Error('The new Agent is not available for directory verification.');
      let directoryRepaired = false;
      if (ctx.workingDirectory.get(agent.session) !== workspacePath) {
        directoryRepaired = true;
        // Replayed workspace-root/change events can leave a fork on its source directory even
        // though its header already names the target. Correct only the newly published Agent.
        const committed = await ctx.workingDirectory.set(agent, workspacePath);
        if (committed !== workspacePath || ctx.workingDirectory.get(agent.session) !== workspacePath) {
          throw new Error('The new Agent did not confirm the target working directory after correction.');
        }
      }
      return {
        ok: true,
        sourceSessionId: sessionId,
        sessionId: childId,
        workspaceId,
        workspacePath,
        workspaceTitle: workspace.title,
        boundarySeq: boundary,
        directoryRepaired,
      };
    } catch (error) {
      if (child !== undefined && (stage === 'fork-data' || stage === 'flush')) {
        // Before the ownership transfer we still hold the writable data handle.
        try { await child.close(); } catch (_) { /* Preserve the primary failure. */ }
      }
      // Before publication this is an incomplete fork, not a known visible child. From
      // publication onward report the child ID: even a failed setup may have left a Session.
      const published = stage !== 'guard' && stage !== 'fork-data' && stage !== 'flush';
      return partial(published ? PARTIAL : 'incomplete', stage, messageOf(error), workspaceId, published ? childId : undefined);
    }
  } finally {
    if (observed !== undefined) {
      try { observed[Symbol.dispose](); } catch (_) { /* A lease-release failure cannot undo a created child. */ }
    }
  }
}
