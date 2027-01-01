# dsh-workspace-switch

为 DeepSeek Harness（DSH）提供一个本地插件：**新建 fork 到工作区**。它把已有会话的最近完整回合复制成一个新会话，再把**新会话**归入目标 Workspace。它不移动原会话，也不修改原会话的历史、标题或归属。

当前版本 **`0.3.0`**，适配 `DSH 0.4.0-rc.2`，在 Windows 的隔离 profile 中验证。插件仍以新的会话 ID 归属目标 Workspace，不把源 ID 移过去。

### 本次 rc.2 适配

- **修复“实际已创建，界面却报 `partial-fork / directory`”**：rc.2 的 Workspace 不再有目录字段 `path`；内部注册表通过 `defaultEnvironmentId` 指向环境，再调用 `environments.mainDirectory(...)` 读取主目录。旧代码在 fork 发布后读取 `workspace.path`，得到 `undefined` 并误报失败。现在插件在创建任何 fork **之前**从官方环境 API 读取目录；读不到则报 `incomplete / target-directory`、列出工作区 ID，不发布新会话。成功返回的路径来自官方服务，Windows 斜杠表示可能被规范化。
- 同步 rc.2 的默认前缀规则：独立事件尾部遇到 `step/start` 也停止，并通过 `data.readEvents` 在 `persistedEventCount`/光标范围内取实际持久化事件，不用冷读取补出的内存结束事件制造 fork 边界。
- 更新 `engines.dsh` 和 DSH 对等依赖范围到 `>=0.4.0-rc.2 <0.4.0`，Cordis 对等依赖为 `~4.3.0`。rc.2 之前的版本不再是受支持范围。
- 新增侧栏会话 **`…` 菜单 → “新建 fork 到工作区”**。它使用 rc.2 原生 `contextMenus` 贡献，并弹出独立对话框；会话 ID 取自被点击的行，不要求先在主面板打开该会话。原有对话标题栏文件夹加号入口保留（标题栏不是侧栏三点菜单）。
- 修正对话框状态：校验失败的路径提示现在可见；从侧栏唤起的对话框立即打开；新会话成功打开并选中后，底部“正在刷新并打开…”仅在实际进行中显示，随后消失。成功提交后的刷新、自动打开仍属于 best-effort，失败时保留已创建的新会话并提示手动查找，不自动重试。

## 使用

1. 选择一个**未归档、空闲且没有待处理输入**的普通对话。该对话应至少有一个已完成回合。
2. 打开侧栏对应会话行的 **`…` 菜单**，选择“新建 fork 到工作区”（英文界面为 “New fork in a workspace”）；也可点击该会话标题栏 utilities 区域的文件夹加号图标。若 Workspace 已折叠，先展开即可找到会话。侧栏入口在 rc.2 中是新建入口，只点开原来的“分叉会话”不归目标工作区。
3. 输入**本机已有文件夹的绝对路径**并确认。插件不会创建目录、移动或重命名文件。
4. 等待结果。成功时显示新会话 ID、工作区及复制边界；界面会尝试刷新列表并打开新会话。若刷新或打开失败，提示新会话可能已经创建，请先在侧栏查找，不要再次提交。

已有目标 Workspace 会复用，保留自定义标题和已有成员。新 Workspace 使用官方默认名称（目录末级名）。空白会话、没有完成回合的会话、正在运行或仍有排队输入（包括系统通知）的会话会被拒绝；归档会话须先恢复。子代理、side、rewind 或委托等有 `origin` / `parentSession` 的源不受支持。

## 它如何工作

- Host Remote：`workspaceSwitch/forkToWorkspace({ sessionId, path })`。路径和 ID 在 Host 校验；路径规范化、目录存在性和返回的工作区名称由官方服务决定。
- 插件先观察源会话，选择与 rc.2 默认 fork 一致的**最近完整回合边界**：仅对已持久化事件取边界，独立事件尾部（例如标题）可以跟到边界之后；遇到新回合、新步骤、追加的用户消息或 inbox 输入就停止。例如有第一个已完成回合 `seq 3..8`、随后开始未完成回合 `seq 9..11` 时，新会话只继承 `0..8`，随后有 `session/end-seed { inherited: true }`，不包含第二回合。若源本身也是 fork，其继承的标记可能已经在复制前缀中；rc.2 会为自己的新子会话再追加一个带 `inherited: true` 的标记，这是正常的层级标记，不是重复复制。
- 新建独立 ID（`session-<uuid>`），通过官方持久化 `data.fork`、初始 `flush` 和 `agents.createFromData` 创建新 Agent，再将新会话 attach 到目标 Workspace。Workspace 的成员按会话 ID 记账，不要求会话目录等于 Workspace 目录。不会从源删除、转移或复制同一 ID 的成员关系。
- 保留源会话解析出的 Agent preset；使用 **Host 当前默认模型**的 provider/model。它不承诺沿用源最后使用的模型或 `reasoningEffort`，也不把模型选择视为已运行模型。
- 新会话 header 和初始 projection 使用目标目录。如果继承的事件重放后有效 `workingDirectory` 仍是别的目录，插件只对**新 Agent** 调用官方 `workingDirectory.set`，然后确认返回值，并设置 `directoryRepaired: true`。这会产生持久的目录变更及一条系统通知；它不唤醒空闲 Agent。带待处理通知的会话可能暂时被本插件视为 busy。
- 原会话的标题、Agent preset、消息和原 Workspace 成员关系不会因 fork 被改写。新会话初始标题为空，不等于复制源标题；也不承诺新会话以后由模型生成的标题。

## 返回和失败

成功返回恰好八个字段：

```json
{
  "ok": true,
  "sourceSessionId": "session-source",
  "sessionId": "session-new-id",
  "workspaceId": "workspace-id",
  "workspacePath": "D:\\projects\\app",
  "workspaceTitle": "app",
  "boundarySeq": 8,
  "directoryRepaired": false
}
```

普通拒绝返回 `{ ok: false, code, message }`。主要 `code`：

| 类别 | `code` |
| --- | --- |
| 参数 | `invalid-request`、`invalid-session-id`、`invalid-path` |
| 源 | `session-not-found`、`session-archived`、`session-busy`、`unsupported-session`、`fork-unavailable` |
| 环境 | `preset-unavailable`、`model-unavailable`、`unavailable`、`internal` |
| 目标路径 | `path-not-found`、`path-invalid` |

**流程不是事务，也不是可安全盲重试的幂等操作。** 预检失败不创建 Workspace。Workspace 已创建/复用后的失败返回 `incomplete`（可能只剩 Workspace 或目标目录归属）；新会话发布后失败返回 `partial-fork`。这两种结果包含 `stage`、`workspaceId`，后者还包含 `childId`。流程不会自动重试，也不会 dispose 官方已持有的 Agent handle。请检查结果中报告的工作区/新会话后，再决定是否再次创建；再次调用不会复用上一次的新会话，会创建新的 fork。

界面把网络错误、网关失败和无法识别的结果视为**未确认**，不当作普通业务拒绝。如果提交结果未知，先检查是否已有新会话；再次提交会再创建一个 fork。界面提交期间会阻止重复提交；当前没有取消按钮或自动超时。插件只新增此 Remote 和 UI，不移除或修补其他功能；停用插件会隐藏入口，但不会撤销已经创建的工作区或新会话（停用路径未实测）。安装或启用时还需满足 DSH 的服务依赖；不提供这些服务时会报告 `unavailable` 或相应业务拒绝，而不是绕过官方流程。

## 隔离安装说明

当前验证使用已安装的桌面版 `0.4.0-rc.2`、一个全新的隔离 `DSH_HOME` 和 profile `switchtest`。**本次没有安装到用户的 `desktop` profile，也没有改动安装版核心。** 下面是本次隔离安装采用的方法，不是桌面安装器的完整说明。

```powershell
$env:DSH_HOME='F:\dsh-workspace-switch\.test-home\rc2-home'
$dsh='C:\Users\abc\AppData\Local\Programs\DeepSeek Harness\resources\app.asar\dsh\node_modules\@deepseek-ai\dsh\lib\bin.js'
$exe='C:\Users\abc\AppData\Local\Programs\DeepSeek Harness\DeepSeek Harness.exe'

# 将已经构建好的本地目录作为 bundle 安装到隔离 profile。
$env:ELECTRON_RUN_AS_NODE='1'
& $exe $dsh plugin --profile switchtest add F:\dsh-workspace-switch

# 仅激活 base 的 profile 还需要同版本的 Web shell。
& $exe $dsh plugin --profile switchtest add @deepseek-ai/dsh-web-app@0.4.0-rc.2

# 正常启动（不加载任何测试 fixture）；生产环境由桌面外壳启动，不需要这组测试环境变量。
& $exe $dsh --profile switchtest --port 0 --no-open
```

隔离安装时，本地 bundle 的 `plugin add` 成功。安装 `dsh-web-app` 时，pnpm 因 `koffi@3.1.1` 的 ignored build script 退出 1，但依赖已经写入；本次在**隔离 profile** 中手动将 `@deepseek-ai/dsh-web-app` 加入 `dsh.profile.bundles`，随后正常启动并加载。为测试 fixture 和客户端网关，还在隔离 profile 显式添加了同版本 `dsh-agent`、`dsh-api-gateway`、`dsh-typert-registry` 与 Cordis `4.3.0` 对等依赖；它们不是普通安装所需的新增插件。**没有批准任何安装脚本。** 不要将隔离 `.test-home` 配置覆盖到真实 profile。

发布内容由 `package.json` 的 `files` 白名单限制，不包含 `.test-home` 或 `test`。`engines` 声明 Node `>=20`、DSH `>=0.4.0-rc.2 <0.4.0`；实际运行验证的是 Windows + 已安装的 rc.2 桌面运行时（Node v24.22.3）与系统 Node v24.21.0 的测试/校验，不表示其他版本已兼容。

## 验证记录

### 本次 rc.2 已真实执行

- **修复前的问题可复现，修复后成功**：Windows 上隔离 rc.2 Host 的 Workspace 实体没有 `.path`（RPC 视图才带这个便捷字段），旧版因此会在已创建后报 `partial-fork / directory`。0.3.0 通过 `defaultEnvironmentId` 读取环境主目录；真实的 Host RPC 和实际客户端网关两条路径都返回成功，新会话、Workspace 成员及目标目录由官方状态核实，并非只在界面隐藏了错误。
- **真实 `0.4.0-rc.2` Host 的 fork 与边界**：用 test-only fixture 的官方 Session API 写入合成对话（没有真实用户提示或模型调用）。默认边界是 `seq 8`：新会话继承源 `0..8`，后跟自己的继承标记，不包含源未完成第二回合和标题；源标题、原目录和历史保持，目标标题“KEEP rc2 custom target”保留。真实客户端网关通过 rc.2 `dsh-api-gateway` 与 `dsh-typert-registry` 挂载 descriptor 后又成功创建新会话，对真正空白源返回 `fork-unavailable`，无模型调用。实际浏览器入口见下条。
- **真实浏览器及最终代码重验**：在隔离 rc.2 页面用独立的无头 Chrome（Chrome 159）验收。**正常重启后**，在侧栏展开 Workspace，打开已填充会话的 `…`，可见“新建 fork 到工作区”；选中后只出现一个绑定该行 ID 的弹窗，输入相对路径时提示可见。提交真实已有目录后，浏览器只发送一次创建请求；界面显示成功，无错误提示，刷新/打开的进行中文案随后收起，新会话被选中且显示继承的对话内容。关闭弹框并刷新页面，新会话仍在且被选中。合成源、标题、preset、目录统计和 inbox 没有被该操作修改。无头 Chrome 与隔离 rc.2 渲染的是实际客户端页面，但不是用户的 desktop 窗口，也没有验证各平台/主题/无障碍组合。
- **重启持久化**：Host 的多个成功 child（包括浏览器创建及官方普通 `session/fork` 生成的额外合成源）在关闭 fixture、以不带 `--patch` 的正常隔离配置重启后仍存在；Workspace 的环境 ID、自定义标题、长期成员、child 的目标有效目录、空标题、preset 和空 inbox 经官方 projection 核对。合成源中未完成的回合会由官方恢复补 `turn/end { interrupted }`；这是源恢复，不进入已经存在的 child。浏览器最终创建的新会话 `session-ac5785a8-e091-43b7-a122-4c1d9f7fa00e` 在重启前后核对。重启后 `agentAvailable:false` 是持久化读取状态；没有调用模型，也没有据此声称 Agent 已恢复。
- **集成和单元检查**：**`npm test`：36 个测试全部通过，0 失败**；四个 JS 源文件通过 `node --check`。测试覆盖 no-`.path` 的环境契约、受信路径读取失败时不发布、默认边界和 `readEvents` 持久化范围、preset/默认模型 preflight、原样与修复目录、成功及失败结果形状、所有权/释放、标题栏和三点菜单接线、弹窗打开/关闭/刷新提示。Node VM 客户端网关的 invalid-request 是实际到 Host 后得到业务拒绝，不能称作客户端本地 codec 拒绝。

### 尚未验证的范围

- 适用指南核对：读了安装版 rc.2 的升级索引和 Workspace/Agent 相关条目；本插件不声明 LLM 类型映射、不监听 Agent 事件、不用 Forge/Input trigger/CUA 等不相关界面。核对的是安装版实际导出/源码与 cordis_inspect 提供的运行时接口，而非仅凭包版本猜测。升级指南没有给出旧插件 `Workspace.path` 的兼容层；这次是改用当前指定环境的 API。
- 真实 LLM 续聊、模型上下文/工具 cwd 等执行效果、源最后模型/reasoning 的继承（不承诺）、标题生成。没有运行真实模型或提交真实用户提示。
- `directoryRepaired:true` 的真实完整 fork、真实故障注入下的 `incomplete/partial-fork`、磁盘满、并发冲突及故障后恢复仍仅由单元测试或未真实执行。真实的 `incomplete / target-directory` 也没有人为破坏注入。
- 与 rc.2 的完整拒绝矩阵尚未在真实 Host 全部重跑；本轮成功、空白源、浏览器路径提示、源码 preflight 等由真实环境/浏览器覆盖，相对路径、错误目录和已归档等由 Host 单测覆盖。没有为测试修改或清空真实业务队列。
- 已为用户保留桌面 profile、安装文件及正在打开的 DSH 不动；**尚未在 `desktop` profile 安装新版本或重启应用**。发布包、真实桌面窗口、其他 DSH/OS、POSIX 实机、远程多用户等未验收。Windows 的目录回退/规范化只用本机隔离路径与测试替身验证。

## 开发与文件

- `src/index.js`：Host 服务与 `workspaceSwitch/forkToWorkspace` Remote。
- `src/policy.js`：无文件系统副作用的请求校验和失败结果 helper。
- `src/fork-to-workspace.js`：源 guard、完成边界、预检、fork/flush/发布/attach、新 Agent 的目录修复及失败分类。
- `src/client.js`：标题栏及侧栏三点菜单入口、Portal 表单、结果严格解析、Gateway 挂载及 UI 请求接线。
- `locale/*.json`、`icon.svg`、`cordis.patch.yml`、`package.json`：元数据、资源与 bundle 入口。
- `test/*.test.mjs`：Node 单元/VM 测试；`.test-home/` 是隔离测试环境和本机验证记录，不随包发布，也不是运行时依赖。

```powershell
node --check src/index.js
node --check src/client.js
node --check src/policy.js
node --check src/fork-to-workspace.js
npm test
```

MIT，见 [LICENSE](LICENSE)。
