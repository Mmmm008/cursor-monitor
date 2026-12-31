# Cursor Monitor

在浏览器中查看本机 Cursor CLI 与 IDE 的对话、工具调用、文件差异和模型用量。适合在后台运行编程任务时跟进进度，或在任务结束后逐轮复盘。独立社区工具，与 Cursor 官方无隶属关系。

## 运行截图

以下截图来自运行中的 Cursor Monitor，使用虚构项目和模拟会话数据。

![查看对话、工具调用状态与回放进度](docs/images/chat.png)

| 查看代码变更 | 查看模型用量和会话排行 |
| --- | --- |
| [![逐文件对比修改前后的代码](docs/images/diff.png)](docs/images/diff.png) | [![按项目与日期统计 Token](docs/images/usage.png)](docs/images/usage.png) |

## 让 Agent 帮你安装并启动

把下面这段话复制给能操作本机终端的编程 Agent：

```text
请在我的电脑上下载并启动 Cursor Monitor，仓库是 https://github.com/Mmmm008/cursor-monitor 。

1. 检查操作系统、Node.js 和 npm。使用 Node.js 22.18 以上的 22.x 或 24 LTS。缺少依赖时先告诉我，不要自行更改系统配置。
2. 只从该仓库最新正式 GitHub Release 下载 cursor-monitor-v版本号.zip 和同名 .zip.sha256 文件。计算 ZIP 的 SHA-256 并比对，缺失或不匹配就停止。解压到用户目录下独立、长期保留的工具目录，不覆盖已有文件。
3. 阅读 README 和启动脚本。Windows 运行 start.cmd，macOS 运行 sh start.command，Linux 运行 sh start.sh。保持服务运行，只监听 127.0.0.1。如果 17890 端口已占用，先核实是否已有实例，不要终止其他程序。
4. 验证页面和 /api/ide/status 可访问，打开本地页面并告诉我安装位置、访问地址及停止方法。默认不要改动我的 Hooks 或上传会话数据。
5. 提醒我如需 IDE 采集，在侧栏打开开关后重启 Cursor 并创建新对话。如需 CLI 采集，在项目目录运行 npm run install-hooks。
```

## 快速开始

需要 Node.js 22.18 以上的 22.x 或 Node.js 24 LTS，以及 npm。将源码放在长期保留的目录。首次运行需要联网安装依赖。

| 系统 | 在项目根目录运行 |
| --- | --- |
| Windows | 双击 `start.cmd`，或在 PowerShell 运行 `.\start.cmd` |
| macOS | `sh start.command`，也可先执行 `chmod +x start.command` 再双击 |
| Linux | `sh start.sh` |

脚本在缺少 Vite 时执行 `npm ci --include=dev`，然后构建并启动本地服务。保持终端开启，访问 [http://127.0.0.1:17890/](http://127.0.0.1:17890/)。Ctrl+C 停止服务。升级依赖后请重新执行完整安装。

也可以手动启动：

```sh
npm ci --include=dev
npm run build
npm start
```

服务只绑定 IPv4 回环地址。端口冲突时在启动前设置环境变量 `CURSOR_MONITOR_PORT`。首次打开没有记录是正常的，请按需开启以下采集方式。

## 连接 Cursor

### IDE

1. 在侧栏底部打开 **Cursor IDE 采集**。
2. 看到成功提示后，完全退出并重启 Cursor，创建新对话并发送一条消息。
3. 回到页面选择标有 IDE 的会话。关闭开关后也请重启 Cursor。

开关读写当前用户的 `~/.cursor/hooks.json`。首次可自动创建文件。修改已有文件会在同目录备份为 `hooks.json.monitor-*.bak`。关闭仅匹配当前安装路径注册的命令，保留其他命令与历史数据。配置必须是合法 JSON。开关显示的是注册状态，不能确认 IDE 进程是否已经重载。

也可使用 `npm run ide:status`、`npm run ide:on` 和 `npm run ide:off`。IDE 仅接收注册后的 Hooks，部分版本缺少用量、工具输出或中间消息。

### CLI

适用于使用 Grok Build 终端运行时、支持 `~/.grok/hooks/*.json` 的 Cursor CLI。先用 `cursor-agent --version` 确认版本。旧版 CLI 数据格式可能不同。

```sh
npm run install-hooks
# 在另一个终端正常使用 Cursor CLI
npm run report
```

安装命令写入 `~/.grok/hooks/cursor-monitor.json`。使用 `npm run remove-hooks` 卸载。若已有同名但内容不同的文件，请先手动核对。IDE 和 CLI 可独立启用。

Hook 命令包含当前 Node 和项目的绝对路径。移动项目、切换 Node 安装路径或删除项目**之前**，先关闭 IDE 采集并卸载 CLI Hooks；移动后再重新开启。关闭网页或停止服务不会停止采集。

## 查看记录

- 在侧栏按项目、指令、标签或会话 ID 搜索。选择会话后可复制本地链接。
- 在「对话」展开工具查看输入和输出。「变更」依赖工具提供的新旧代码，「终端」显示实际退出码和输出。
- 回放以消息和工具调用为步骤，未精确模拟原始耗时。点击「最新」回到实时跟随。
- 悬停在会话或轮次用量上查看明细。未报告的值显示为缺失。推理 Token 是数量，不包含隐藏推理内容。
- 「执行详情」按事件识别技能文件、错误、压缩和子任务。缺少父子 ID 时无法完整嵌套。
- 「用量统计」按会话最后活动日期筛选，统计整场用量。自定义单价为美元 / 百万 Token。缓存读取单独计价，其余输入按输入单价计算。估算不能替代账单。
- 标签和单价保存在浏览器本地存储中。导出 JSON 包含消息、工具参数和输出。

## 数据流与隐私

```text
Cursor Hooks → collect.ts → data/YYYY-MM-DD/*.jsonl
                                  ↓
CLI transcript + usage.json → server.ts → SSE 更新通知 → Vue 页面
```

采集器独立运行，无需启动网页。服务每秒检查日志并按会话 ID 和工具调用 ID 关联记录。CLI 额外读取当前用户 `~/.grok/agent-host/` 下的关联 transcript、usage.json 和推理强度。缺少这些文件时回退到 Hooks。未采集过的旧会话不会自动导入。

**只在可信的单用户机器上运行。** 服务没有身份认证，请勿反向代理、隧道转发或暴露给局域网。开启后会采集多个项目中的消息、路径、代码和终端输出。正则脱敏无法覆盖所有密钥、字节数组和敏感信息。不要提交或公开数据目录、导出文件、设置备份或含真实会话的截图。

如需清理，先关闭两种采集、停止服务，确认后自行清理本项目的 `data/`，并清除浏览器站点数据。这不会删除 Cursor 原始会话。监控服务不主动向外部分析平台上传记录。

## 开发与验证

| 路径 | 用途 |
| --- | --- |
| `web/` | Vue 界面、Markdown 展示与用量面板 |
| `server.ts` | 本机 HTTP、SSE、记录合并 |
| `collect.ts`、`hooks.ts`、`ide.ts`、`register.ts` | 事件写入和 Hook 注册 |
| `insights.ts`、`usage.ts` | 事件分类、技能、子任务和用量 |
| `scripts/`、`tests/` | 启动入口及隔离测试 |

```sh
npm test
npm run build
node tests/ui.mjs
```

浏览器测试需要本机安装 Chrome 且端口 17983 空闲。测试使用临时用户目录，不调用模型。修改前端后重新构建，修改后端后重启服务。请勿将 Vite 开发服务器直接暴露到网络。

已在 Windows 验证。macOS 和 Linux 启动脚本需在对应系统实测。CLI 和 IDE 的事件字段随版本变化，请以本机记录为准。


## 下载与发布

从 [GitHub Releases](https://github.com/Mmmm008/cursor-monitor/releases/latest) 下载版本 ZIP 和对应的 SHA-256 校验文件，解压后按快速开始运行。发布包不包含 Node.js 和依赖。

维护者在默认分支更新版本后推送对应标签，即可自动发布。以下以从 0.1.0 升级到下一补丁版本为例，请确保工作区干净：

```sh
npm version patch
git push origin main --follow-tags
```

GitHub Actions 仅在推送版本标签时运行。标签必须与 package.json 版本一致，例如 v0.1.0。macOS 独立验证。Linux 和 Windows 上的安装、单元测试和构建通过后，工作流从 Git 跟踪文件生成源码 ZIP 与校验文件并创建 Release。正常分支提交不会发版。

## 许可证

[MIT](LICENSE) © 2026 Mmmm008
