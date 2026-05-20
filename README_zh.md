# pi-toolbox

**为 [pi](https://github.com/earendil-works/pi) 设计的实用扩展包。**
Token 用量统计、智能剪贴板、快捷退出、CLAUDE.md 发现——四个独立扩展，一次安装。

---

## 包含内容

### 1. model-stats — 实时 Token 与成本追踪

嵌入在 pi TUI 底部的实时 token 使用监控器。时刻清楚你的花费。

**功能：**
- **实时页脚**：会话 / 今日 / 总计 token 数量和成本，每次 LLM 调用时更新
- **上下文监控**：窗口填充百分比，自动警告着色（>70% 黄色，>90% 红色）
- **模型信息**：当前模型名、提供商、思考级别和订阅状态
- **来源归因**：按来源分解用量——代理轮次、压缩、分支摘要
- **`/stats` 命令**：完整的查询接口，7 个子命令：
  - `/stats` — 全局总计
  - `/stats session` — 当前会话分解
  - `/stats source` — 按来源的柱状图，含百分比
  - `/stats turns` — 每轮成本柱状图
  - `/stats dir [path]` — 按工作目录
  - `/stats model [id]` — 按模型
  - `/stats time today|week|month|YYYY-MM-DD..YYYY-MM-DD`
- **持久化存储**：所有用量记录保存至 `~/.pi/agent/stats/usage.jsonl`（仅追加），配合 `totals.json` 一致性检查点
- **进程安全**：单例监听器模式防止跨子代理会话重复计数

**工作原理：** 订阅 pi 的全局用量监听器（`addUsageListener` 来自 `@earendil-works/pi-ai`）。每次 LLM 调用——代理轮次、压缩、分支摘要——触发回调，更新内存总计并持久化到磁盘。TUI 页脚从内存渲染（渲染时零 I/O）。`/stats` 命令按需读取完整记录文件。

### 2. better-copy — 交互式复制与清理

将助手回复复制到系统剪贴板——可交互选择或一键操作。

**功能：**
- `/cc` — 交互式块选择器：用 j/k 滚动最近助手回复，空格选中行，回车确认
- `/cc all` — 复制完整最近回复（清理格式）
- `/cc raw` — 复制原始文本（不清理）
- `Ctrl+Shift+Y` — 快速复制完整最近回复（已清理）
- 回退链：`pbcopy`（macOS）→ OSC 52 终端转义序列（跨平台）
- 文本清理：去除 markdown 痕迹，规范化空白

### 3. better-exit-quit — 输入即退出

输入 `exit` 或 `quit` 然后回车。就这样。不需要 `/quit`，不需要 `Ctrl+D`，不需要菜单。输入单词即可。

一个钩子，12 行逻辑。零配置。

### 4. read-claude-md — CLAUDE.md 发现与注入

自动发现并加载 CLAUDE.md 指令文件，让 pi 遵循你的项目和个人约定。

**功能：**
- **三级发现**：Global（`~/.claude/CLAUDE.md` + `~/.claude/rules/*.md`）、Project（从 cwd 向上到根的 CLAUDE.md 和 `.claude/CLAUDE.md`）、Local（`CLAUDE.local.md`）
- **级联优先级**：祖先目录先处理，最近的优先——类似 CSS
- **智能注入**：使用对话消息而非系统提示修改，保持 Anthropic 提示缓存在跨轮次间的稳定性
- **子代理感知**：仅在交互式会话中注入（`hasUI`）；子代理跳过注入以避免 token 浪费和缓存碎片化
- **`/claude-md` 命令**：显示所有已发现文件及其作用域（global / project / local）

---

## 安装

```bash
git clone https://github.com/GOODDAYDAY/pi-toolbox.git
cd pi-toolbox
bash install.sh
```

安装脚本将每个扩展包符号链接到 `~/.pi/agent/extensions/`。重启 pi 或运行 `/reload`。

如需仅安装特定扩展，在 `install.sh` 中注释掉不需要的 `install_pkg` 行。

## 使用

所有扩展安装后自动激活。

| 扩展 | 使用方式 |
|---|---|
| **model-stats** | 页脚自动显示。输入 `/stats` 进行详细查询。 |
| **better-copy** | `/cc` 交互式复制，`Ctrl+Shift+Y` 快速复制。 |
| **better-exit-quit** | 在提示符处输入 `exit` 或 `quit`。 |
| **read-claude-md** | 会话启动时自动。输入 `/claude-md` 查看已加载文件。 |

## 包结构

```
pi-toolbox/
├── packages/
│   ├── model-stats/          # 实时 token/成本页脚 + /stats 命令
│   ├── better-copy/          # 交互式剪贴板复制与清理
│   ├── better-exit-quit/     # 输入 "exit" 或 "quit" 退出
│   └── read-claude-md/       # CLAUDE.md 自动发现和注入
├── install.sh
├── README.md
├── README_zh.md
└── LICENSE
```

## 环境要求

- **pi**（https://github.com/earendil-works/pi）v0.74.1 或更高版本——`model-stats` 需要 pi 的 usage listener API（`addUsageListener` 来自 `@earendil-works/pi-ai`）

## 许可证

MIT — 详见 [LICENSE](LICENSE)。
