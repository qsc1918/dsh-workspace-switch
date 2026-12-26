/** Host plugin for DSH 0.3.0-rc.4. Forks a new conversation into a target Workspace; never moves the source. */
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { installModelSelection } from '@deepseek-ai/dsh-agent';
import { performForkToWorkspace } from './fork-to-workspace.js';

const SERVICE_KEY = 'workspaceSwitch';
const METHOD = 'forkToWorkspace';
const markerInitializers = [];
Remote(METHOD)(void 0, {
  kind: 'method', name: METHOD, static: false, private: false,
  addInitializer(initializer) { markerInitializers.push(initializer); },
});

export class WorkspaceSwitchService extends TypertRemoteService {
  static inject = ['sessionQuery', 'agents', 'agentDefaultModel', 'workingDirectory', 'workspaceRegistry'];
  constructor(ctx) {
    super(ctx, SERVICE_KEY);
    for (const initializer of markerInitializers) initializer.call(this);
  }
  /** @param {{sessionId: string, path: string}} request */
  async forkToWorkspace(request) {
    return performForkToWorkspace(this.ctx, request, installModelSelection);
  }
}

export function apply(ctx) {
  ctx.plugin(WorkspaceSwitchService);
}
