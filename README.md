# dsh-plugin-session-delete

**会话彻底删除插件** — 在 DeepSeek Harness 侧边栏每个会话的 **⋮ 菜单**中新增「删除会话」：
一键**彻底删除**该会话及其在磁盘上的全部记录，而不是仅仅归档。

Permanently delete a session (conversation) from the three-dot menu: stops the
live agent and erases every artifact the session owns on disk.

## 功能 / Features

- ⋮ 菜单 → **删除会话**（红色危险项），带二次确认对话框
- 删除**运行中**的会话：安全中断智能体（含后台任务）
- 删除的是当前会话时，自动新建空白会话承接
- 多标签页实时同步（session/erased → host/session-removed 广播）
- 磁盘零残留：
  - 会话日志目录（`~/.dsh/sessions/<project>/<sessionId>/`，含 zstd 压缩日志与临时文件），空项目目录一并清理
  - 投影缓存行（`~/.dsh/storages/session_projcache.json`）
  - 工作区登记与归档集合（`~/.dsh/storages/workspace.json`）
  - spill 缓存目录（尽力而为）

## 安装 / Install

需要 Bash + Node.js + pnpm（`dsh plugin` 依赖 pnpm，与其他插件安装方式一致）。

```bash
git clone https://github.com/easyzandf/dsh-plugin-session-delete.git
cd dsh-plugin-session-delete
./install.sh            # 默认 profile 为 web；可用 ./install.sh <profile>
# 重启 dsh 服务后生效：
#   Ctrl-C 停掉正在运行的 dsh，再运行 dsh web（或 dsh --profile <profile>）
```

install.sh 做两件事：
1. **`dsh plugin --profile <p> add <repo>`** —— 把插件装为 profile 依赖；包声明了
   `dsh.bundle.patch`，加载器会自动把它纳入 bundle 层并挂载 `session-delete` 行。
2. **`node scripts/apply-patches.mjs apply`** —— 幂等地打上三处核心接缝补丁
   （已打过会自动跳过）。

### 也可以手动分步安装

```bash
dsh plugin --profile web add github:easyzandf/dsh-plugin-session-delete
node scripts/apply-patches.mjs apply
```

## 卸载 / Uninstall

```bash
./uninstall.sh         # 移除 profile 依赖 + 回滚三处核心补丁，重启后完全还原
```

## 核心接缝（为什么需要补丁）/ Core seams

本插件的删除能力依赖三处**通用核心基础设施**（官方 deepseek-harness 尚未提供）：
安装脚本会对本机核心包做精确、幂等的字符串补丁（`scripts/apply-patches.mjs`，
支持 `check` / `apply` / `revert` 三种模式）：

| 补丁 | 文件 | 作用 |
|---|---|---|
| 1 | `dsh-agent-loop` | 公开 `AgentLoop.disposeAgent(id)` —— 按 id 安全销毁 agent（删除运行中会话必需） |
| 2 | `dsh-client-ui-workspace` | ⋮ 菜单在插件提供能力时才渲染「删除会话」项（可插拔） |
| 3 | `dsh-host-apiproxy` | 转发 `session/erased` → `host/session-removed`（多标签页同步） |

```bash
node scripts/apply-patches.mjs check    # 查看补丁状态（不写文件）
node scripts/apply-patches.mjs revert   # 还原官方原版
```

> 若官方 deepseek-harness 未来合并了这些接缝，补丁会自动跳过（幂等），插件照常工作。

## 工作原理 / How it works

- **Host 半部**（`lib/index.js`）：`SessionDeleteService`（Typert Remote 服务，
  命名空间 `sessionDelete`，网关自动发现）编排删除：停 agent → 删日志 → 清投影缓存
  → 清工作区登记 → 清 spill → 广播 `session/erased`。
- **Browser 半部**（`lib/client.js`）：挂载 Remote 描述符，提供 `sessionDelete`
  服务；确认对话框渲染在 `shell.overlay` 槽位（Modal 自带 portal 到 body）。

## 兼容性 / Compatibility

- 目标：DSH `0.1.0-rc.8`（web profile）。补丁脚本按精确字符串匹配，核心版本漂移时会
  明确报错（`check` 模式可预检）。
- 需要 `@deepseek-ai/dsh-api-gateway` 的 Typert Remote 机制（web 默认组合已包含）。

## 许可证 / License

MIT
