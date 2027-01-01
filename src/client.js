/*
 * dsh-workspace-switch — browser half for DSH 0.4.0-rc.2.
 * A native sidebar menu item or conversation-header trigger opens a portal dialog. The Host creates a NEW fork through the
 * official APIs; this half only validates input, displays the returned child, and asks the
 * official client services to refresh and reveal that child. Plain JS: installed DSH loads this
 * bundle directly; react and react-dom are the only required modules.
 */
window.__ModuleLoader__.load({
  id: 'dsh-workspace-switch',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    const react = require('react');
    const h = react.createElement;
    const NS = 'dsh-workspace-switch';
    const SLOT = 'conversation.session.header.utilities';
    const CSS_KEY = NS + '/client.css';
    const CODE = 'fork-to-workspace';

    const zh = {
      'action.label': '新建 fork 到工作区',
      'dialog.title': '新建 fork 到工作区',
      'dialog.intro': '从当前会话的最近完整回合新建一个 fork，放入目标工作区。原会话及其历史不会被移动、删除、归档或改名。',
      'dialog.source': '原会话 ID',
      'dialog.label': '目标文件夹（绝对路径）',
      'dialog.placeholder': '例如 D:\\projects\\app',
      'dialog.help': '输入本机已有的文件夹，不会新建目录。已有工作区会复用且不改名；新工作区使用官方默认名称。',
      'dialog.keep': '新会话获得新的会话 ID，使用 Host 当前默认模型，并保留源会话的 Agent preset。只复制默认边界以前的完整回合前缀；空白或尚无完成回合的会话不能 fork。',
      'dialog.cancel': '取消',
      'dialog.submit': '新建 fork',
      'dialog.busy': '正在新建 fork…',
      'dialog.close': '关闭',
      'dialog.success': '已新建 fork 到工作区。原会话及其历史仍留在原处。',
      'dialog.newSession': '新会话 ID：{id}',
      'dialog.workspace': '工作区：{title} — {path}',
      'dialog.boundary': '复制到事件序号 {seq}（默认的最近完整回合前缀）。',
      'dialog.repaired': '新会话继承的目录状态已校正到目标文件夹，并排入一条目录变更通知；通知不会自行唤醒空闲的新会话。',
      'dialog.pending': '正在刷新会话列表并打开新会话…',
      'dialog.openFailed': '新会话已经创建，但自动打开或刷新列表失败。请在侧栏手动打开这个新会话，不要再次提交。',
      'dialog.missing': '请输入目标文件夹的绝对路径。',
      'dialog.absolute': '请输入绝对路径，例如 D:\\projects\\app。',
      'dialog.tooLong': '路径过长，无法提交。',
      'dialog.invalid': '路径包含无效字符，无法提交。',
      'dialog.noSession': '没有正在查看的会话，无法新建 fork。',
      'dialog.unavailable': '当前 DSH 未提供 fork 接口，或者所需服务未启用。没有创建 fork。',
      'dialog.network': '未能确认是否已创建新会话。请先查看侧栏；再次提交会再创建一个 fork。',
      'dialog.malformed': 'DSH 返回了无法识别的结果，无法确认是否已创建新会话。请先查看侧栏，不要盲目重试。',
      'error.invalid-request': '请求格式无效，没有创建 fork。',
      'error.invalid-session-id': '原会话 ID 无效，没有创建 fork。',
      'error.invalid-path': '请输入本机已有文件夹的绝对路径。没有创建 fork。',
      'error.path-not-found': '该文件夹不存在，或者它不是文件夹。没有创建 fork。',
      'error.path-invalid': 'DSH 无法使用这个文件夹路径。没有创建 fork。',
      'error.session-not-found': '找不到原会话，没有创建 fork。',
      'error.session-archived': '原会话已归档。请先恢复，再新建 fork。',
      'error.session-busy': '原会话正在运行或仍有排队输入。请等它空闲后再试。没有创建 fork。',
      'error.unsupported-session': '只支持普通会话。子代理、side、rewind 或委托会话不能在这里 fork。没有创建 fork。',
      'error.fork-unavailable': '原会话没有可用的已完成回合。请先完成一个回合；空白会话不会被复制。',
      'error.preset-unavailable': '无法使用原会话的 Agent preset。没有创建 fork。',
      'error.model-unavailable': 'Host 没有可用的默认模型。没有创建 fork。',
      'error.unavailable': '当前 DSH 未提供所需接口或服务。没有创建 fork。',
      'error.internal': '准备源会话时发生了意外错误。没有创建 fork。',
      'error.incomplete': '流程中断，目标工作区可能已创建或复用，但没有创建新会话。请检查工作区和原会话后再决定是否重试。',
      'error.partial-fork': '新会话可能已经创建，但流程没有全部完成。请不要自动重试；先检查下面列出的新会话和工作区。',
      'error.stage': '中断阶段：{stage}',
      'error.child': '新会话 ID：{id}',
      'error.workspaceId': '工作区 ID：{id}',
    };
    const en = {
      'action.label': 'New fork in a workspace',
      'dialog.title': 'New fork in a workspace',
      'dialog.intro': 'Create a fork from the latest completed turn of this conversation and place it in a target Workspace. The source conversation and its history are not moved, deleted, archived, or renamed.',
      'dialog.source': 'Source conversation ID',
      'dialog.label': 'Target folder (absolute path)',
      'dialog.placeholder': 'For example, C:\\projects\\app',
      'dialog.help': 'Enter an existing local folder; no directory is created. An existing Workspace is reused without renaming. A new Workspace gets the official default name.',
      'dialog.keep': 'The new conversation gets a new ID, uses the Host’s current default model, and keeps the source Agent preset. Only the complete-turn prefix before the default boundary is copied. Blank conversations and conversations without a completed turn cannot be forked.',
      'dialog.cancel': 'Cancel',
      'dialog.submit': 'Create fork',
      'dialog.busy': 'Creating the fork…',
      'dialog.close': 'Close',
      'dialog.success': 'A new fork was created in the Workspace. The source conversation and its history remain in place.',
      'dialog.newSession': 'New conversation ID: {id}',
      'dialog.workspace': 'Workspace: {title} — {path}',
      'dialog.boundary': 'Copied through event {seq}, the default latest completed-turn prefix.',
      'dialog.repaired': 'The new conversation’s inherited directory state was corrected to the target folder and a directory-change notice was queued. That notice does not wake the idle child on its own.',
      'dialog.pending': 'Refreshing the conversation list and opening the new conversation…',
      'dialog.openFailed': 'The new conversation was created, but automatically opening it or refreshing the list failed. Open it from the sidebar; do not submit again.',
      'dialog.missing': 'Enter the absolute path of the target folder.',
      'dialog.absolute': 'Enter an absolute path, for example C:\\projects\\app.',
      'dialog.tooLong': 'The path is too long to submit.',
      'dialog.invalid': 'The path contains invalid characters and cannot be submitted.',
      'dialog.noSession': 'There is no conversation in view to fork.',
      'dialog.unavailable': 'This DSH does not provide the fork interface, or a required service is unavailable. No fork was created.',
      'dialog.network': 'Whether a new conversation was created could not be confirmed. Check the sidebar first; submitting again creates another fork.',
      'dialog.malformed': 'DSH returned an unrecognized result, so whether a new conversation was created cannot be confirmed. Check the sidebar before retrying.',
      'error.invalid-request': 'The request was malformed. No fork was created.',
      'error.invalid-session-id': 'The source conversation ID is invalid. No fork was created.',
      'error.invalid-path': 'Enter the absolute path of an existing local folder. No fork was created.',
      'error.path-not-found': 'That folder does not exist or is not a folder. No fork was created.',
      'error.path-invalid': 'DSH cannot use that folder path. No fork was created.',
      'error.session-not-found': 'The source conversation was not found. No fork was created.',
      'error.session-archived': 'The source conversation is archived. Restore it before creating a fork.',
      'error.session-busy': 'The source conversation is running or has queued input. Wait until it is idle. No fork was created.',
      'error.unsupported-session': 'Only ordinary conversations are supported. Subagent, side, rewind, and delegated conversations cannot be forked here. No fork was created.',
      'error.fork-unavailable': 'The source has no completed turn to fork from. Finish a turn first; a blank conversation is not copied.',
      'error.preset-unavailable': 'The source Agent preset is unavailable. No fork was created.',
      'error.model-unavailable': 'The Host has no usable default model. No fork was created.',
      'error.unavailable': 'This DSH does not provide a required interface or service. No fork was created.',
      'error.internal': 'An unexpected error occurred while preparing the source. No fork was created.',
      'error.incomplete': 'The flow stopped. The target Workspace may have been created or reused, but no new conversation was created. Check the Workspace and source before deciding whether to retry.',
      'error.partial-fork': 'The new conversation may already exist, but not every step finished. Do not retry automatically; inspect the new conversation and Workspace below first.',
      'error.stage': 'Stopped at stage: {stage}',
      'error.child': 'New conversation ID: {id}',
      'error.workspaceId': 'Workspace ID: {id}',
    };

    const CSS = `
      .dsh-ws-root { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 24px; box-sizing: border-box; font-family: inherit; }
      .dsh-ws-mask { position: absolute; inset: 0; background: var(--dsw-alias-bg-mask-1, rgba(0,0,0,.42)); }
      .dsh-ws-dialog { position: relative; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px; width: min(500px, 100%); max-height: 100%; overflow-y: auto; padding: 24px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-panel, 16px); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-prominent); font-size: 13px; line-height: 20px; }
      .dsh-ws-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
      .dsh-ws-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; }
      .dsh-ws-x, .dsh-ws-trigger { display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
      .dsh-ws-x { flex: none; width: 28px; height: 28px; border-radius: var(--dsw-radius-sm, 8px); }
      .dsh-ws-trigger { width: 28px; height: 28px; border-radius: 28px; color: var(--dsw-alias-label-tertiary); }
      .dsh-ws-x:hover, .dsh-ws-trigger:hover, .dsh-ws-x:focus-visible, .dsh-ws-trigger:focus-visible { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .dsh-ws-x:focus-visible, .dsh-ws-trigger:focus-visible, .dsh-ws-input:focus-visible, .dsh-ws-btn:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-alias-state-business-primary, #4c8dff); outline-offset: 2px; }
      .dsh-ws-trigger[disabled] { opacity: .4; cursor: not-allowed; }
      .dsh-ws-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .dsh-ws-label { font-size: 12px; line-height: 18px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
      .dsh-ws-path { box-sizing: border-box; display: block; max-width: 100%; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm, 8px); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: 12px/18px ui-monospace, SFMono-Regular, Consolas, monospace; overflow-wrap: anywhere; white-space: pre-wrap; user-select: text; }
      .dsh-ws-muted { color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
      .dsh-ws-input { box-sizing: border-box; width: 100%; min-width: 0; height: 36px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-sm, 8px); background: var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; }
      .dsh-ws-input::placeholder { color: var(--dsw-alias-label-tertiary); opacity: 1; }
      .dsh-ws-input[aria-invalid="true"] { border-color: var(--dsw-alias-state-error-primary, #d14343); }
      .dsh-ws-input:disabled { opacity: .55; }
      .dsh-ws-help { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsh-ws-status { margin: 0; padding: 9px 11px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm, 8px); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; white-space: pre-wrap; }
      .dsh-ws-status[data-tone="error"] { border-color: var(--dsw-alias-state-error-primary, #d14343); }
      .dsh-ws-status[data-tone="success"] { border-color: var(--dsw-alias-state-success-primary, #23844b); }
      .dsh-ws-note { margin: 0; padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l2); font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsh-ws-foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
      .dsh-ws-btn { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; min-height: 32px; padding: 0 14px; border: 1px solid transparent; border-radius: var(--dsw-radius-md, 10px); font: inherit; font-size: 13px; cursor: pointer; background: transparent; color: var(--dsw-alias-label-primary); }
      .dsh-ws-btn[data-kind="ghost"] { border-color: var(--dsw-alias-border-l2); }
      .dsh-ws-btn[data-kind="primary"] { background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
      .dsh-ws-btn[data-kind="ghost"]:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
      .dsh-ws-btn[data-kind="primary"]:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
      .dsh-ws-btn:disabled { opacity: .4; cursor: not-allowed; }
      @media (max-width: 480px) { .dsh-ws-root { padding: 12px; } .dsh-ws-dialog { padding: 18px; gap: 14px; } }
      @media (prefers-reduced-motion: reduce) { .dsh-ws-root *, .dsh-ws-root *::before, .dsh-ws-root *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }
    `;

    function prefersChinese() {
      try {
        const lang = (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || '';
        const nav = (typeof navigator !== 'undefined' && navigator && navigator.language) || '';
        return /^zh(?:-|$)/i.test(lang) || /^zh(?:-|$)/i.test(nav);
      } catch (_) { return false; }
    }
    function format(value, params) {
      return value.replace(/\{(\w+)\}/g, (match, name) => Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match);
    }
    function translator(bound) {
      const fallback = prefersChinese() ? zh : en;
      return (key, params) => {
        let value;
        if (typeof bound === 'function') { try { value = bound(key, params); } catch (_) { value = undefined; } }
        if (typeof value !== 'string' || value === '' || value === key) value = Object.prototype.hasOwnProperty.call(fallback, key) ? fallback[key] : key;
        return params ? format(value, params) : value;
      };
    }
    function isRecord(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
    function isId(value) { return typeof value === 'string' && value !== '' && value.length <= 512 && !value.includes('\0'); }

    /** Quick input check. The Host repeats validation and owns filesystem canonicalization. */
    function validatePathInput(raw) {
      const path = typeof raw === 'string' ? raw.trim() : '';
      if (path === '') return { ok: false, code: 'missing' };
      if (path.length > 32768) return { ok: false, code: 'tooLong' };
      if (path.includes('\0')) return { ok: false, code: 'invalid' };
      const windows = /^[A-Za-z]:[\\/]/.test(path) || path.startsWith('\\\\');
      if (!windows && !path.startsWith('/')) return { ok: false, code: 'absolute' };
      return { ok: true, path };
    }
    function parseForkRequest(value) {
      if (!isRecord(value) || Object.keys(value).some(key => key !== 'sessionId' && key !== 'path')) throw new TypeError('Expected only sessionId and path.');
      if (!isId(value.sessionId) || value.sessionId.trim() !== value.sessionId) throw new TypeError('sessionId must be a non-empty ID.');
      const check = validatePathInput(value.path);
      if (check.ok !== true || check.path !== value.path) throw new TypeError('path must be a trimmed absolute folder path.');
      return { sessionId: value.sessionId, path: value.path };
    }
    function parseForkResult(value) {
      if (!isRecord(value) || typeof value.ok !== 'boolean') throw new TypeError('Expected a fork result object.');
      if (value.ok === true) {
        if (Object.keys(value).length !== 8) throw new TypeError('Expected exactly the documented success fields.');
        if (!isId(value.sourceSessionId) || !isId(value.sessionId) || !isId(value.workspaceId)
          || value.sessionId === value.sourceSessionId || typeof value.workspacePath !== 'string' || value.workspacePath === ''
          || typeof value.workspaceTitle !== 'string' || value.workspaceTitle === ''
          || !Number.isSafeInteger(value.boundarySeq) || value.boundarySeq < 0
          || typeof value.directoryRepaired !== 'boolean') throw new TypeError('Expected a complete fork-to-workspace success.');
      } else {
        if (typeof value.code !== 'string' || value.code === '' || typeof value.message !== 'string') throw new TypeError('Expected a fork refusal code and message.');
        if (value.code === 'partial-fork') {
          if (!isId(value.childId) || !isId(value.workspaceId) || typeof value.stage !== 'string' || value.stage === '') throw new TypeError('A partial fork must identify the child and Workspace.');
        }
        if (value.childId !== undefined && !isId(value.childId)) throw new TypeError('The optional childId is invalid.');
        if (value.workspaceId !== undefined && !isId(value.workspaceId)) throw new TypeError('The optional workspaceId is invalid.');
        if (value.stage !== undefined && (typeof value.stage !== 'string' || value.stage === '')) throw new TypeError('The optional stage is invalid.');
        const allowed = value.code === 'partial-fork' || value.code === 'incomplete'
          ? ['ok', 'code', 'message', 'stage', 'childId', 'workspaceId'] : ['ok', 'code', 'message'];
        if (Object.keys(value).some(key => !allowed.includes(key))) throw new TypeError('Unexpected refusal field.');
      }
      return value;
    }
    /** Unwrap one Gateway envelope, or decode a plain business result, without guessing. */
    function decodeForkResult(result) {
      if (!isRecord(result)) return { kind: 'malformed' };
      try {
        if (result.ok === true && Object.keys(result).length === 2 && 'value' in result) {
          const value = parseForkResult(result.value);
          return { kind: value.ok === true ? 'success' : 'refusal', value };
        }
        // A Gateway failure is not a Host business refusal. The RPC may have been
        // interrupted after creation, so surface it as an uncertain outcome.
        if (result.ok === false && Object.keys(result).length === 2 && isRecord(result.error)
          && typeof result.error.code === 'string' && result.error.code !== ''
          && (result.error.message === undefined || typeof result.error.message === 'string')) {
          return { kind: 'gateway', code: result.error.code, message: result.error.message || '' };
        }
        const value = parseForkResult(result);
        return value.ok === true ? { kind: 'success', value } : { kind: 'refusal', value };
      } catch (_) { return { kind: 'malformed' }; }
    }
    function codec(typeSymbol, parse) {
      return { mode: 'strict', typeSymbol: NS + '#' + typeSymbol, create: () => ({ parse }) };
    }
    const DESCRIPTOR = {
      id: NS + '#workspaceSwitch/forkToWorkspace', service: 'workspaceSwitch', namespace: 'workspaceSwitch', method: 'forkToWorkspace',
      description: 'Create a new conversation by forking the default completed-turn prefix, and attach it to a target Workspace.',
      invocation: { kind: 'direct' },
      parameters: [{ name: 'request', wire: 'request', source: 'json', codec: codec('ForkRequest', parseForkRequest) }],
      result: codec('ForkResult', parseForkResult),
    };
    const mounts = new WeakMap();
    function forkService(ctx) {
      let current;
      try { current = typeof ctx.get === 'function' ? ctx.get('remote.workspaceSwitch') : undefined; } catch (_) { current = undefined; }
      if (current && typeof current.forkToWorkspace === 'function') return Promise.resolve(current);
      if (mounts.has(ctx)) return mounts.get(ctx);
      const pending = (async () => {
        let remote;
        try { remote = typeof ctx.get === 'function' ? ctx.get('remote') : undefined; } catch (_) { remote = undefined; }
        if (!remote || typeof remote.$mount !== 'function') return undefined;
        try { await remote.$mount({ package: NS, descriptors: [DESCRIPTOR] }); } catch (_) { return undefined; }
        let viaGet;
        try { viaGet = typeof ctx.get === 'function' ? ctx.get('remote.workspaceSwitch') : undefined; } catch (_) { viaGet = undefined; }
        if (viaGet && typeof viaGet.forkToWorkspace === 'function') return viaGet;
        try { const viaRemote = remote.workspaceSwitch; if (viaRemote && typeof viaRemote.forkToWorkspace === 'function') return viaRemote; } catch (_) { /* not mounted */ }
        return undefined;
      })().then((service) => {
        // A missing gateway may become ready later. Only retain a usable namespace.
        if (!service) mounts.delete(ctx);
        return service;
      }, () => { mounts.delete(ctx); return undefined; });
      mounts.set(ctx, pending);
      return pending;
    }

    function apply(ctx) {
      ctx.effect(() => {
        if (typeof document === 'undefined' || !document || !document.head) return () => {};
        let style = document.querySelector('style[data-plugin-css="' + CSS_KEY + '"]');
        if (!style) {
          style = document.createElement('style');
          style.setAttribute('data-plugin', NS);
          style.setAttribute('data-plugin-css', CSS_KEY);
          style.textContent = CSS;
          document.head.appendChild(style);
        }
        return () => { if (style && style.parentNode) style.parentNode.removeChild(style); };
      }, 'workspace-switch.styles');

      let locale;
      try { locale = typeof ctx.get === 'function' ? ctx.get('locale') : undefined; } catch (_) { locale = undefined; }
      if (locale && typeof locale.register === 'function') ctx.effect(() => locale.register(NS, { zh, en }), 'workspace-switch.locales');
      const t = translator(locale && typeof locale.bind === 'function' ? locale.bind(NS) : undefined);

      // The native contextMenus contribution opens a separate dialog host in shell.overlay.
      // The clicked session stays captured even when it is not the conversation in view.
      // Both the header button and the menu dialog render the same Action implementation.
      const menuBridge = { show: null };
      function MenuHost() {
        const [menuSessionId, setMenuSessionId] = react.useState('');
        menuBridge.show = setMenuSessionId;
        if (!menuSessionId) return null;
        return h(Action, {
          key: menuSessionId, menu: true, sessionId: menuSessionId,
          onClosed: () => setMenuSessionId(current => current === menuSessionId ? '' : current),
        });
      }

      function Action(props) {
        const { sessionId } = props;
        const [open, setOpen] = react.useState(props.menu === true);
        const [draft, setDraft] = react.useState('');
        const [phase, setPhase] = react.useState('idle');
        const [message, setMessage] = react.useState('');
        const [result, setResult] = react.useState(null);
        const [invalid, setInvalid] = react.useState(false);
        const [postNote, setPostNote] = react.useState('');
        const [refreshing, setRefreshing] = react.useState(false);
        const triggerRef = react.useRef(null);
        const dialogRef = react.useRef(null);
        const inputRef = react.useRef(null);
        const pendingRef = react.useRef(false);
        const mountedRef = react.useRef(true);
        const previousFocusRef = react.useRef(null);
        const dialogId = react.useId();
        const titleId = dialogId + '-title';
        const helpId = dialogId + '-help';
        const introId = dialogId + '-intro';
        const errorId = dialogId + '-status';
        const sessionRef = react.useRef(sessionId);
        const sequenceRef = react.useRef(0);
        const initialSessionRef = react.useRef(sessionId);
        sessionRef.current = sessionId;

        react.useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
        react.useEffect(() => {
          if (initialSessionRef.current === sessionId) return; // A menu-host dialog starts open; only a later switch resets it.
          initialSessionRef.current = sessionId;
          sequenceRef.current += 1; pendingRef.current = false; // a new session discards an older session's in-flight UI intent
          setOpen(false); setPhase('idle'); setMessage(''); setResult(null); setInvalid(false); setDraft(''); setPostNote(''); setRefreshing(false);
        }, [sessionId]);
        react.useEffect(() => {
          if (!open) return undefined;
          const prior = previousFocusRef.current || document.activeElement;
          const root = dialogRef.current;
          if (!root) return undefined;
          const focusable = () => Array.from(root.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]')).filter(el => !el.closest('[hidden]'));
          const initial = root.querySelector('[data-ws-autofocus]') || focusable()[0] || root;
          try { initial.focus({ preventScroll: true }); } catch (_) {}
          const keydown = (event) => {
            if (event.defaultPrevented || event.isComposing) return;
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!event.repeat) close(); return; }
            if (event.key !== 'Tab') return;
            const items = focusable();
            if (items.length === 0) { event.preventDefault(); root.focus(); return; }
            const first = items[0], last = items[items.length - 1];
            if (!root.contains(document.activeElement) || (event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
          };
          document.addEventListener('keydown', keydown);
          const overflow = document.body.style.overflow;
          document.body.style.overflow = 'hidden';
          return () => {
            document.removeEventListener('keydown', keydown);
            document.body.style.overflow = overflow;
            // Menu-host dialogs keep priorFocusRef unset; the shared menu restores its opener.
          };
        }, [open]);

        function close() {
          if (pendingRef.current) return;
          if (props.menu && typeof props.onClosed === 'function') { props.onClosed(); return; }
          setOpen(false); setPhase('idle'); setMessage(''); setResult(null); setInvalid(false); setDraft(''); setPostNote(''); setRefreshing(false);
        }
        function openDialog() {
          previousFocusRef.current = props.menu ? previousFocusRef.current : (triggerRef.current || document.activeElement);
          setMessage(''); setResult(null); setInvalid(false); setPhase('idle'); setDraft(''); setPostNote(''); setRefreshing(false); setOpen(true);
        }

        async function submit(event) {
          if (event) event.preventDefault();
          if (pendingRef.current) return;
          if (!isId(sessionId)) { setMessage(t('dialog.noSession')); setInvalid(false); setPhase('error'); return; }
          const check = validatePathInput(draft);
          if (!check.ok) { setMessage(t('dialog.' + check.code)); setInvalid(true); setPhase('error'); return; }
          const token = ++sequenceRef.current;
          pendingRef.current = true; setPhase('busy'); setMessage(''); setResult(null); setInvalid(false); setPostNote(''); setRefreshing(false);
          let decoded;
          try {
            const service = await forkService(ctx);
            if (!service) decoded = { kind: 'refusal', value: { ok: false, code: 'unavailable', message: '' } };
            else decoded = decodeForkResult(await service.forkToWorkspace({ sessionId, path: check.path }));
          } catch (_) { decoded = { kind: 'network' }; }
          if (!mountedRef.current || sequenceRef.current !== token || sessionRef.current !== sessionId) return;
          pendingRef.current = false;
          if (decoded.kind === 'success') {
            const value = decoded.value;
            if (value.sourceSessionId !== sessionId) { setMessage(t('dialog.malformed')); setInvalid(false); setPhase('error'); return; }
            // The Host's committed success is final. Refresh and navigation are best-effort
            // follow-ups whose state must settle so a completed flow never stays "refreshing".
            setResult(value); setInvalid(false); setDraft(value.workspacePath); setMessage(t('dialog.success')); setPhase('success'); setRefreshing(true);
            let uiFailed = false;
            try {
              if (ctx.sessions && typeof ctx.sessions.refreshProjections === 'function') await ctx.sessions.refreshProjections(value.sessionId);
              if (ctx.sessions && typeof ctx.sessions.refresh === 'function') await ctx.sessions.refresh();
            } catch (_) { uiFailed = true; }
            if (!mountedRef.current || sequenceRef.current !== token || sessionRef.current !== sessionId) return;
            // A refresh failure does not prevent navigation: these remain separate best-effort actions.
            try {
              if (!ctx.uiWorkspace || typeof ctx.uiWorkspace.openSession !== 'function') throw new Error('Navigation unavailable');
              ctx.uiWorkspace.openSession(value.sessionId);
            } catch (_) { uiFailed = true; }
            if (!mountedRef.current || sequenceRef.current !== token || sessionRef.current !== sessionId) return;
            setPostNote(uiFailed ? t('dialog.openFailed') : '');
            setRefreshing(false);
          } else if (decoded.kind === 'refusal') {
            const refusal = decoded.value;
            const key = 'error.' + refusal.code;
            const known = Object.prototype.hasOwnProperty.call(en, key);
            setInvalid(refusal.code === 'invalid-path' || refusal.code === 'path-not-found' || refusal.code === 'path-invalid');
            const detail = [];
            if (refusal.stage) detail.push(t('error.stage', { stage: refusal.stage }));
            if (refusal.childId) detail.push(t('error.child', { id: refusal.childId }));
            if (refusal.workspaceId) detail.push(t('error.workspaceId', { id: refusal.workspaceId }));
            setMessage((known ? t(key) : t('dialog.unavailable')) + (detail.length ? '\n' + detail.join('\n') : '') + (known || !refusal.message ? '' : '\n' + refusal.message));
            setPhase('error');
          } else {
            setInvalid(false);
            setMessage(t(decoded.kind === 'network' || decoded.kind === 'gateway' ? 'dialog.network' : 'dialog.malformed'));
            setPhase('error');
          }
        }

        const trigger = h('button', {
          ref: triggerRef, type: 'button', className: 'dsh-ws-trigger', 'aria-label': t('action.label'), title: t('action.label'),
          'aria-haspopup': 'dialog', 'aria-expanded': open, onClick: openDialog, disabled: !sessionId,
        }, h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
          h('path', { d: 'M3.5 7.5a1.5 1.5 0 0 1 1.5-1.5h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z' }),
          h('path', { d: 'M8.5 14h7m0 0-2.2-2.2M15.5 14l-2.2 2.2' }),
          h('path', { d: 'M12 9v4m0 0-2-2m2 2 2-2' })));

        if (!open) return props.menu ? null : trigger;
        let portalTarget = typeof document !== 'undefined' ? document.body : null;
        let createPortal;
        try { createPortal = require('react-dom').createPortal; } catch (_) { createPortal = null; }
        if (!portalTarget || typeof createPortal !== 'function') return trigger;

        const pending = phase === 'busy';
        const statusText = message || (pending ? t('dialog.busy') : '');
        const status = statusText ? h('p', { id: errorId, className: 'dsh-ws-status', role: phase === 'error' ? 'alert' : 'status', 'aria-live': 'polite', 'data-tone': phase === 'error' ? 'error' : phase === 'success' ? 'success' : 'info' }, statusText) : null;
        const successDetails = result && phase === 'success' ? h('div', { className: 'dsh-ws-field' },
          h('span', { className: 'dsh-ws-path' }, t('dialog.newSession', { id: result.sessionId })),
          h('span', { className: 'dsh-ws-path' }, t('dialog.workspace', { title: result.workspaceTitle, path: result.workspacePath })),
          h('span', { className: 'dsh-ws-muted' }, t('dialog.boundary', { seq: result.boundarySeq })),
          result.directoryRepaired ? h('span', { className: 'dsh-ws-muted' }, t('dialog.repaired')) : null) : null;
        const dialog = h('div', { className: 'dsh-ws-root' },
          h('div', { className: 'dsh-ws-mask', onClick: close, 'aria-hidden': 'true' }),
          h('div', { className: 'dsh-ws-dialog', ref: dialogRef, role: 'dialog', 'aria-modal': 'true', 'aria-busy': pending ? 'true' : undefined, 'aria-labelledby': titleId, 'aria-describedby': introId + ' ' + helpId, tabIndex: -1 },
            h('div', { className: 'dsh-ws-head' },
              h('h2', { id: titleId, className: 'dsh-ws-title' }, t('dialog.title')),
              h('button', { type: 'button', className: 'dsh-ws-x', 'aria-label': t('dialog.close'), onClick: close, disabled: pending }, h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', 'aria-hidden': 'true' }, h('path', { d: 'M6 6l12 12M18 6 6 18' })))),
            h('p', { id: introId, className: 'dsh-ws-help' }, t('dialog.intro')),
            h('div', { className: 'dsh-ws-field' },
              h('span', { className: 'dsh-ws-label' }, t('dialog.source')),
              h('span', { className: 'dsh-ws-path' }, sessionId)),
            h('form', { onSubmit: submit, noValidate: true, style: { display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 } },
              h('div', { className: 'dsh-ws-field' },
                h('label', { className: 'dsh-ws-label', htmlFor: dialogId + '-input' }, t('dialog.label')),
                h('input', { ref: inputRef, id: dialogId + '-input', className: 'dsh-ws-input', type: 'text', value: draft, onChange: (e) => { setDraft(e.target.value); setInvalid(false); if (phase === 'error' || phase === 'success') { setPhase('idle'); setMessage(''); setResult(null); setPostNote(''); } }, placeholder: t('dialog.placeholder'), autoComplete: 'off', spellCheck: false, 'aria-describedby': helpId + (statusText ? ' ' + errorId : ''), 'aria-invalid': invalid ? 'true' : undefined, disabled: pending, 'data-ws-autofocus': '' })),
              h('p', { id: helpId, className: 'dsh-ws-help' }, t('dialog.help')),
              status,
              successDetails,
              refreshing ? h('p', { className: 'dsh-ws-muted', role: 'status', 'aria-live': 'polite' }, t('dialog.pending')) : null,
              postNote ? h('p', { className: 'dsh-ws-status', role: 'alert', 'data-tone': 'error' }, postNote) : null,
              h('div', { className: 'dsh-ws-foot' },
                phase === 'success'
                  ? h('button', { type: 'button', className: 'dsh-ws-btn', 'data-kind': 'primary', onClick: close }, t('dialog.close'))
                  : [h('button', { key: 'cancel', type: 'button', className: 'dsh-ws-btn', 'data-kind': 'ghost', onClick: close, disabled: pending }, t('dialog.cancel')),
                     h('button', { key: 'submit', type: 'submit', className: 'dsh-ws-btn', 'data-kind': 'primary', disabled: pending }, pending ? t('dialog.busy') : t('dialog.submit'))])),
            h('p', { className: 'dsh-ws-note' }, t('dialog.keep'))));
        return h(react.Fragment, null, props.menu ? null : trigger, createPortal(dialog, portalTarget));
      }

      ctx.slots.inject(SLOT, () => ctx.slots.register({
        name: SLOT, id: CODE, order: -3, locale: NS,
        inject: () => ({ t }),
      }, Action));
      ctx.inject(['contextMenus'], (menuCtx) => {
        const dispose = menuCtx.contextMenus.register({
          id: NS + '.sidebar', target: 'session', order: 320,
          resolve: (target) => [{
            id: NS + '.fork', label: t('action.label'), icon: { key: 'workspace.fork' },
            failureLabel: t('dialog.unavailable'),
            run: () => { menuCtx.contextMenus.close(); if (isId(target.sessionId) && menuBridge.show) menuBridge.show(target.sessionId); },
          }],
        });
        menuCtx.effect(() => dispose, 'workspace-switch.sidebar-menu');
      });
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: CODE + '.dialog', order: -100, locale: NS }, MenuHost));
    }

    exports.apply = apply;
    exports.inject = ['slots', 'sessions', 'uiWorkspace'];
    exports.name = NS;
    exports.__workspaceSwitchTest = { decodeForkResult, validatePathInput, parseForkRequest, parseForkResult, descriptor: DESCRIPTOR, dictionaries: { zh, en } };
    return module.exports;
  },
});
