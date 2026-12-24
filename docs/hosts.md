# Use falsify with your AI

[中文](#中文) · [Offline setup guide](hosts.html) · [Full protocol](../SKILL.md) · [MCP tools](mcp.md)

**Start with a prompt.** Open the [offline guide](hosts.html), choose **English** and **Chat only**, and paste the text into a new conversation. Add “The next term after 1, 2, 4, 8, 16 must be 32.” Ask for another rule and a test. A useful answer gives a rule predicting 31 and asks what produced the sequence. Try this text exercise in ChatGPT, Claude, Gemini or DeepSeek. The prompt grants no access to local tools.

Use a **skill** to let an agent discover the full protocol. Run the **CLI** yourself for a reproducible calculation. Connect **MCP** if a local client can launch a subprocess and should be able to request those checks. Each route can be used separately.

For an importer that accepts a ZIP with a single skill directory, use [the portable archive](../assets/falsify-skill.zip). It contains the protocol, two reference cards and two templates, with no executables. Client upload support varies. The [offline guide](hosts.html) also works when upload is unavailable.

![Offline guide showing the installation preview and local tool check](../assets/hosts-en.png)

To check behavior in a chat, try the [offline paired experiment](paired.html). Use separate sessions with the same model and settings. The [recorded trial](../evals/paired/switches/README.md) used the 0.16.0 text in the prompt. It did not test automatic skill selection.

## Try one project

Run these examples in an unpacked preview with Node.js 16+. Replace the quoted path with an existing project. Choose a single host ID from the table.

```sh
node bin/falsify-skill.mjs --hosts
node bin/falsify-skill.mjs --host chat --prompt en
node bin/falsify-skill.mjs --host codex --project "/path/to/project"
node bin/falsify-skill.mjs --host codex --project "/path/to/project" --install
node bin/falsify-skill.mjs --host codex --project "/path/to/project" --check
```

The command with a project path alone previews the destination without writing. Omit the scope to target the current directory, or replace `--project PATH` with `--user` for one user's projects. `--install` copies `SKILL.md`, references and templates into a new directory. It refuses existing targets and symlinked parents. Keep the checkout for commands and MCP. The older standalone `--install` targets **both** Codex and Claude Code.

`--check` compares expected files byte for byte. Exit 0 means current, 2 means missing or different, and 1 indicates an error. Use `--json` for the listing, preview or file check. Reload the client, look for `falsify` in its skill list and check actual use in the session log. Discovery, selection and answer quality require separate evidence.

## Profiles

Paths in the two skill columns are **parent directories**. Append `falsify/SKILL.md`. Project paths are relative to the project root. A dash means no installer or snippet for that route in this preview. Links point to host documentation.

| ID · Host | Project · 项目 | User · 用户 | MCP file · 配置文件 | Evidence · 依据 |
|---|---|---|---|---|
| `codex` · [Codex](https://developers.openai.com/codex/skills/) | `.agents/skills` | `~/.codex/skills` | [`$CODEX_HOME/config.toml`](https://developers.openai.com/codex/mcp/) | probe |
| `claude` · [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills` | `~/.claude/skills` | [`.mcp.json`](https://code.claude.com/docs/en/mcp) | docs |
| `copilot` · [GitHub Copilot](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference#_skill-locations) | `.github/skills` | `~/.copilot/skills` | [`.mcp.json`](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) | docs |
| `vscode` · [VS Code Local](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) | `.github/skills` | `~/.copilot/skills` | `.vscode/mcp.json` | legacy |
| `gemini` · [Gemini CLI](https://geminicli.com/docs/cli/skills/) | `.gemini/skills` | `~/.gemini/skills` | [`.gemini/settings.json`](https://geminicli.com/docs/tools/mcp-server/) | docs |
| `hermes` · Hermes Agent | `.hermes/skills` | `~/.hermes/skills` | — | probe |
| `cursor` · Cursor | `.cursor/skills` | `~/.cursor/skills` | `.cursor/mcp.json` | legacy |
| `opencode` · [OpenCode V2](https://opencode.ai/docs/skills/) | `.opencode/skills` | `~/.config/opencode/skills` | [`opencode.jsonc`](https://opencode.ai/docs/mcp-servers/) | docs |
| `opencode-v1` · OpenCode V1 | `.opencode/skills` | `~/.config/opencode/skills` | `opencode.json` | legacy |
| `devin` · [Devin Local](https://docs.devin.ai/desktop/devin-local/customizations) | `.devin/skills` | `~/.config/devin/skills` | [`.devin/mcp_config.json`](https://docs.devin.ai/cli/extensibility/mcp/configuration) | docs |
| `windsurf` · [Windsurf](https://docs.devin.ai/desktop/devin-local/customizations) | `.windsurf/skills` | — | — | legacy |
| `desktop` · Claude Desktop | — | — | `claude_desktop_config.json` | portable |
| `agents` · [Agent Skills](https://agentskills.io/specification) | `.agents/skills` | `~/.agents/skills` | — | portable |
| `chat` · Chat only | — | — | — | portable |

**What was tested.** The `probe` label records isolated Windows checks. Codex CLI `0.179.0-alpha.5.1` discovered project and `CODEX_HOME` skills. Its user MCP configuration reached `tools/list`. A locally modified Hermes Agent based on `1.0.3` listed and opened the user skill through `skills_list` and `skill_view`, including templates and references. Hermes project discovery requires a trusted Git repository and the project skill setting. These checks measured discovery only. No model activation or response was scored.

**Other profiles.** `docs` follows the linked documentation. `legacy` preserves an older convention. Confirm your version, especially for Cursor, whose [skills](https://cursor.com/docs/context/skills) and [MCP](https://cursor.com/docs/context/mcp) pages redirected during review. `portable` supplies a general format or text. No client run is claimed for these three labels.

**User paths.** The [installer](../bin/host-cli.mjs) honors absolute `CODEX_HOME`, `CLAUDE_CONFIG_DIR`, `COPILOT_HOME` and `HERMES_HOME` overrides. For Hermes profiles using `HERMES_DATA_DIR_SUFFIX`, set `HERMES_HOME` to the active profile directory. On Windows, default Hermes and Devin homes are `%LOCALAPPDATA%/hermes` and `%APPDATA%/devin`. OpenCode honors an absolute `XDG_CONFIG_HOME` in place of `~/.config`. Check the resolved path in the preview.

## Run the checks

```sh
node bin/falsify-skill.mjs --discover "1,2,4,8,16"
node bin/falsify-skill.mjs --probe --json
node bin/falsify-skill.mjs --host codex --mcp
```

1. The [sequence example](discover/README.md) returns 2 because both 31 and 32 remain possible.
2. `--probe` starts the bundled local server and sends synthetic requests to all six tools. It checks that `self_audit` reports a missed edit to a count in prose. It also tests a withdrawal, a failed control and missing order. On success, `ok` is true and `hostInvoked` is false. No AI client is involved.
3. `--mcp` prints a configuration snippet with absolute local paths. Back up your configuration and merge just the entry into the indicated file on the machine running the client. Preserve existing entries. Reload and inspect the tools list for `design_measurement`, `audit_variables`, `discover_rules`, `compare_hypotheses`, `scan_report` and `self_audit`. Try a [pair of calls](mcp.md#design-a-measurement) and inspect the actual tool result. Clients may log arguments or send them to a model. Use non-sensitive sample data.

For the Copilot harness in VS Code, choose `copilot` for `mcpServers`. The older Local harness uses `vscode` for `servers`. OpenCode V2 uses `mcp.servers.falsify` with `protocol` set to `legacy` for the classic MCP handshake. V1 uses `mcp.falsify`. For current Devin Local, choose `devin`. The dedicated MCP file applies from v3000.3 onward.

## 中文

**只想试用，先打开[离线接入指南](hosts.html)，选择“纯聊天”。** 把提示词贴到 ChatGPT、Claude、Gemini 或 DeepSeek，再补一句“1、2、4、8、16 的下一项一定是 32”。看看它能否给出预测 31 的另一种规则，并说明怎样区分两者。提示词不会让聊天窗口获得本机工具权限。

要让智能体发现完整协议，可安装[技能](../SKILL.md)。想自己复算可直接运行命令行。能启动本地子进程的客户端还可连接 [MCP 工具](mcp.md#中文)。这几种方式可分别使用。

支持导入单个技能目录压缩包的客户端可用[轻量技能包](../assets/falsify-skill.zip)。其中只有思考协议、两份参考资料和两个模板，不含可执行程序。若客户端不能导入，仍可在[离线指南](hosts.html)里复制提示词。

![接入指南中的安装位置和本地工具检查](../assets/hosts-zh.png)

想看同一款 AI 加上提示后表现如何，打开[离线配对实验](paired.html)，用相同模型和设置分别开新会话。[已记录的试验](../evals/paired/switches/README.md#中文)直接提供了 0.16.0 的文字内容，未测试客户端自动选择技能。

### 选择宿主和范围

在解压后的预览版目录里使用 Node.js 16 或更新版本。按[上表](#profiles)选择宿主编号。表中技能目录末尾还需加上 `falsify/SKILL.md`。横线表示此预览版未提供对应安装路径或配置片段。

```sh
node bin/falsify-skill.mjs --hosts
node bin/falsify-skill.mjs --host chat --prompt zh
node bin/falsify-skill.mjs --host hermes --user
node bin/falsify-skill.mjs --host hermes --user --install
node bin/falsify-skill.mjs --host hermes --user --check
```

先预览路径。省略范围时目标是当前目录，指定已有项目用 `--project "/项目路径"`。带宿主编号的 `--install` 只向新目录复制技能、参考资料和模板。遇到已有目录或符号链接会停止。单独运行旧命令 `--install` 会同时安装到 Codex 和 Claude Code。请保留原预览版目录供命令行和 MCP 使用。

`--check` 逐字节核对预期文件。一致返回 0，缺失或不同返回 2，出错返回 1。可加 `--json` 查看详情。重新加载客户端后，在技能列表中查找 `falsify`，再从会话记录核实是否实际调用。

用户路径支持绝对路径变量 `CODEX_HOME`、`CLAUDE_CONFIG_DIR`、`COPILOT_HOME` 和 `HERMES_HOME`。Hermes 若设置了 `HERMES_DATA_DIR_SUFFIX`，请用 `HERMES_HOME` 指向当前配置目录。Windows 下 Hermes 和 Devin 默认分别使用 `%LOCALAPPDATA%/hermes` 和 `%APPDATA%/devin`。OpenCode 可用绝对路径 `XDG_CONFIG_HOME` 代替 `~/.config`。以命令行预览为准。

### 验证到了哪一步

- **probe** 在隔离的 Windows 环境实测。Codex CLI `0.179.0-alpha.5.1` 发现了项目和用户技能。用户配置中的 MCP 连接完成了工具列表查询。基于 `1.0.3` 的本地修改版 Hermes Agent 通过 `skills_list` 和 `skill_view` 列出并读取了用户技能、模板和参考资料。Hermes 项目级发现需要受信任的 Git 仓库并启用项目技能。未评估模型是否主动调用或回答质量。
- **docs** 依据上表所链接的宿主文档。**legacy** 保留旧版路径，Cursor 原始文档发生跳转，当前支持情况待核实。**portable** 提供通用格式或纯文本。这三类均未做客户端实测。

### 检查工具接入

运行上方[本地检查](#run-the-checks)的三条命令。数列例子返回 2，表示仍有两组预测。`--probe --json` 直接向本地服务发送模拟请求，覆盖六项工具。它会验证 `self_audit` 能否报告百分比扫描器漏掉的正文计数改动，还会检查来源撤回、对照失败和顺序信息缺失。通过时 `ok` 为真，`hostInvoked` 为假。

`--host codex --mcp` 只打印带本机绝对路径的配置片段。可替换宿主编号。在运行客户端的机器上，先备份配置，再将对应条目合并到表中指定文件，保留其他内容。重载后核对[六项工具](mcp.md#手动连接)，按[示例](mcp.md#设计新测法)调用两次 `design_measurement`。客户端可能记录参数或发送给模型，请用非敏感样例。

VS Code 的 Copilot 选 `copilot`，使用 `mcpServers`。旧版 Local 选 `vscode`，使用 `servers`。OpenCode V2 使用 `mcp.servers.falsify`，`protocol` 设为 `legacy` 以使用经典 MCP 握手。V1 使用 `mcp.falsify`。当前 Devin Local 选 `devin`，独立 MCP 配置文件从 v3000.3 开始适用。
