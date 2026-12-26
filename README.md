# dsh-workspace-switch

为 DeepSeek Harness（DSH）提供一个本地插件：**新建 fork 到工作区**。它把已有会话的最近完整回合复制成一个新会话，再把**新会话**归入目标 Workspace。它不移动原会话，也不修改原会话的历史、标题或归属。

面向 `DSH 0.3.0-rc.4` 编写，并在 Windows 上以隔离 profile 验证。包版本是 `0.2.0`；这不是成熟度声明。`rc.4` 不支持将同一会话 ID 从一个 Workspace 迁到另一个，因此这里创建新的会话 ID。

## 使用

1. 打开一个**未归档、空闲且没有待处理输入**的普通对话。该对话应至少有一个已完成回合。
2. 点击对话标题栏 utilities 区域的文件夹加号图标，标签为“新建 fork 到工作区”（英文界面为 “New fork in a workspace”）。
3. 输入**本机已有文件夹的绝对路径**并确认。插件不会创建目录、移动或重命名文件。
4. 等待结果。成功时显示新会话 ID、工作区及复制边界；界面会尝试刷新列表并打开新会话。若刷新或打开失败，提示新会话可能已经创建，请先在侧栏查找，不要再次提交。

已有目标 Workspace 会复用，保留自定义标题和已有成员。新 Workspace 使用官方默认名称（目录末级名）。空白会话、没有完成回合的会话、正在运行或仍有排队输入（包括系统通知）的会话会被拒绝；归档会话须先恢复。子代理、side、rewind 或委托等有 `origin` / `parentSession` 的源不受支持。

## 它如何工作

- Host Remote：`workspaceSwitch/forkToWorkspace({ sessionId, path })`。路径和 ID 在 Host 校验；路径规范化、目录存在性和返回的工作区名称由官方服务决定。
- 插件先观察源会话，选择与 rc.4 默认 fork 一致的**最近完整回合边界**。例如源有第一个已完成回合 `seq 3..8`，随后又开始未完成回合 `seq 9..11`，新会话只继承 `0..8`，随后有 `session/end-seed { inherited: true }`，不包含第二回合。
- 新建独立 ID（`session-<uuid>`），通过官方 fork/flush 和 AgentRegistry 创建新 Agent，再将新会话 attach 到目标 Workspace。不会从源删除、转移或复制同一 ID 的成员关系。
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

当前验证使用安装版 rc.4、隔离 `DSH_HOME` 和 profile `switchtest`，未修改用户正在使用的 profile 或安装版核心。下面是本次隔离安装采用的方法；它不是桌面安装器的完整说明。

```powershell
$env:DSH_HOME='F:\dsh-workspace-switch\.test-home'
$dsh='C:\dsh-versions\dsh-0.3.0-rc.4\node_modules\@deepseek-ai\dsh\lib\bin.js'

# 将已经构建好的本地目录作为 bundle 安装到隔离 profile。
node $dsh plugin --profile switchtest add F:\dsh-workspace-switch

# 仅激活 base 的 profile 还需要 Web shell。
node $dsh plugin --profile switchtest add @deepseek-ai/dsh-web-app@0.3.0-rc.4

# 正常启动（不加载任何测试 fixture）。
node $dsh --profile switchtest --port 0 --no-open
```

隔离安装时，自定义 bundle 的 `plugin add` 成功；安装 `dsh-web-app` 的 pnpm 曾因 `koffi@3.1.1` 的 ignored build script 返回退出码 1，之后依赖已写入，需将 `@deepseek-ai/dsh-web-app` 加入该隔离 profile 的 `package.json` 的 `dsh.profile.bundles`。**没有批准任何安装脚本。** 不要将隔离 `.test-home` 配置覆盖到真实 profile；没有在真实用户 profile 上安装、重启或点击验收。

发布内容由 `package.json` 的 `files` 白名单限制，不包含 `.test-home` 或 `test`。`engines` 声明 Node `>=20`、DSH `>=0.3.0-rc.4 <0.4.0`；实际运行只验证了 Windows + Node v24.21.0 + rc.4，不表示其他版本已兼容。

## 验证记录

### 已真实执行

- **实际填充会话的 fork 成功**：在仅用于测试的隔离 Host 中，用官方 Session/Agent/Workspace API 写入两条合成源记录（不提交真实用户提示、不运行模型）。第一条成功 fork 的返回边界为 8，新会话包含源 `0..8` 的完整有效事件前缀和 `session/end-seed`，不包含源后续 `seq 9..12`。源标题、原有效目录、历史前缀和原 Workspace 成员保持；新会话有独立 ID、目标有效目录、正常 prompt/turn 计数、空标题和空闲 inbox。自定义目标标题保持不变；测试中的空白成员是 fixture 建立的，不是 fork 创建或修改的。
- **真实客户端网关路由成功**：在 Node VM 中加载插件浏览器工厂，把导出的真实 descriptor 通过 rc.4 `dsh-typert-registry` 与 `dsh-api-gateway` 的客户端模块 `remote.$mount` 挂载；实际调用 `remote.workspaceSwitch.forkToWorkspace` 经认证 loopback HTTP 创建第二个新会话和目标 Workspace，并解码成功结果；经同一网关对空白源得到真实 `fork-unavailable` 业务拒绝。对 invalid-request 的挂载调用实际到了 Host，并返回业务拒绝 `invalid-request`；不能把它描述为客户端 codec 在本地拒绝。
- **真实拒绝不改业务状态**：相对路径、不存在的目录、文件路径、不存在的源、空请求、空白源，以及一个由官方 setter 留下待处理系统通知的空闲源，分别得到对应拒绝。对照快照确认所有既有 Workspace 的标题、成员和 ID 不变，会话列表不变；待处理通知仍在，没有由插件清空或触发模型。该快照用官方 `workspace/create` 复用既有路径进行观察；`fork-repair-target` 在首次拒绝请求之前由观察脚本注册，是测试基线的一部分，不计作 fork 结果。
- **重启持久化**：停止带 fixture 的隔离 Host，再用不带 `--patch` 的正常隔离配置启动。两条成功 fork 的新会话、边界事件、空标题、preset、目标目录、Workspace 成员关系和自定义标题仍在；两条源及其原归属仍在。官方恢复过程会为合成源中 fixture 人为留下的未完成第二回合追加 `turn/end { kind: "interrupted" }`；这是恢复行为，不是 fork 修改源，也不进入已创建的 child。重启后测试未调用模型；列表中的 `agentAvailable` 为 false、projection 可由持久化读取，不能据此声称 Agent 已恢复或完成了一个真实模型回合。
- **`npm test`：33 个测试全部通过，0 失败**；四个 JS 源文件通过 `node --check`。`test/policy.test.mjs`、`test/fork-to-workspace.test.mjs`、`test/client.test.mjs` 用测试替身/Node VM 核对参数验证、成功顺序、preset 和 Host 默认模型选择、完成边界、原路径与修复目录两种情况、成功/拒绝结果形状、尚未发布和已发布后的失败归属、首次 close 所有权、UI 解码及源码接线。部分测试名称较宽泛；实际请求校验只接受非数组对象和字符串字段，并非对对象原型做额外限制。单元测试不等于真实浏览器或真实模型验收。

### 尚未实测

- **真实浏览器**中的按钮、Portal 弹窗、布局、焦点、Tab/Escape、错误提示与刷新/打开动作；Node VM 加载工厂并挂载网关不等于渲染 React 或运行完整 UI `apply(ctx)`。网络中断/异常网关/超时下的界面状态目前只有单元测试覆盖。
- 真实模型续聊、模型上下文、reasoning 设置、工具 cwd、源最后的模型选择以及新会话之后的标题生成。
- **`directoryRepaired: true` 的完整真实 fork**：代码仅在单测中覆盖修复路径。真实 Host 上验证的是朴素无修复 fork 和官方 setter 留下的待处理通知拒绝；未声称已完成需修复目录的完整真实流程，亦未验证通知消费后能再次 fork。
- `incomplete` / `partial-fork` 的真实故障注入、磁盘满、并发冲突及恢复后重试。它们只有单测；没有为测试而破坏工作区或持久化数据。
- 实际桌面安装器/已在使用 profile 的安装与启用、停用和卸载后的行为、npm 发布、POSIX 主机、其他 DSH/Node 版本或远程多用户部署。路径模块在 Windows 上运行，POSIX 绝对路径只经过无文件系统的单元测试。

## 开发与文件

- `src/index.js`：Host 服务与 `workspaceSwitch/forkToWorkspace` Remote。
- `src/policy.js`：无文件系统副作用的请求校验和失败结果 helper。
- `src/fork-to-workspace.js`：源 guard、完成边界、预检、fork/flush/发布/attach、新 Agent 的目录修复及失败分类。
- `src/client.js`：标题栏入口、Portal 表单、结果严格解析、Gateway 挂载及 UI 请求接线。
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
