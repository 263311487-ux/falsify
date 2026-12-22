# Check report percentages with MCP

[中文](#中文) · [Scanner formats](scan.md) · [Server](../bin/mcp.mjs) · [Tests](../tests/mcp.mjs)

Use `scan_report` when an agent already has the report text. For example, ask it to check “signup: 30%” against seven signups in twenty visits and cite the report and source lines. The expected result is **35%**.

## Connect a client

Use Node.js 16+ and a checkout containing `bin/mcp.mjs`. The client starts `node bin/mcp.mjs` as a local [stdio subprocess](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports#stdio). No npm dependencies or server port are required. Configuration is manual. The server leaves your client settings unchanged.

Use **one** of the examples below. Replace both paths with absolute paths on the machine that runs the client. To locate Node, run `node -p "process.execPath"`. Keep the script path as a single argument even when it contains spaces.

**Clients using an `mcpServers` JSON object** can add this entry alongside existing servers. This example uses Windows paths with forward slashes.

```json
{
  "mcpServers": {
    "falsify": {
      "command": "C:/Program Files/nodejs/node.exe",
      "args": ["C:/work/falsify/bin/mcp.mjs"]
    }
  }
}
```

**Codex** uses a TOML table in `~/.codex/config.toml` (by default `%USERPROFILE%\.codex\config.toml` on Windows). Add the table once or update its existing fields. See the [Codex MCP guide](https://developers.openai.com/codex/mcp/).

```toml
[mcp_servers.falsify]
command = "C:/Program Files/nodejs/node.exe"
args = ["C:/work/falsify/bin/mcp.mjs"]
```

On macOS or Linux, example paths are `/usr/local/bin/node` and `/home/alex/falsify/bin/mcp.mjs`. Reload the client and confirm that the server lists one tool, `scan_report`. Starting the script alone gives a silent terminal while it waits for protocol messages.

## Call the tool

Pass these **arguments** to `scan_report`. Both fields contain text, with `\n` for a line break and `\t` for a tab in JSON.

```json
{
  "report": "signup: 30%",
  "evidence": "metric,count,total\nsignup,7,20"
}
```

The result has `status: "fail"`. In `results[0]`, `line` is 1, `evidence.evidenceLine` is 2 and `evidence.expectedPercent` is `"35%"`. Change the report to `signup: 35%` and it passes. Line numbers start at one, including blank lines and the source header.

- **`report`** is required. If the counts are already present, use `{"report":"Signups reached 7/20 (35%)."}`. The scanner rounds half up at the displayed precision, from zero to six decimal places.
- **`evidence`** is optional. Supply CSV, TSV or one `name N/D` per line. Match each reported metric to one source record by exact name. For a report that also gives counts, the scanner checks both raw counts against the source. Equal fractions with different sample sizes can fail.
- Each string is limited to 65,536 UTF-8 bytes. A report can contain up to 100 items, including unchecked items. Only these two arguments are accepted. Paths and URLs are treated as literal text.

| Scan status | How to act |
|---|---|
| `pass` | At least one recognized item and all checked items agree. Review missing claims, wording and source quality separately. |
| `fail` | A displayed percentage or source count disagrees. Inspect the indicated lines. |
| `incomplete` | Check the top-level or row-level `reason`. At least one check could not finish, or there were no items. Other items may still be wrong. |

All three are ordinary tool results with `isError: false`. For automation, require `status === "pass"`. Invalid tool arguments can set `isError: true`. Unknown tools and malformed requests produce protocol errors.

## Privacy and protocol

The server runs exact integer arithmetic locally. It has no network, file-reading tool, Lean backend or installation action. It omits report excerpts, metric names and raw `input` fields from its replies. Counts, percentages, formulas and line numbers **are returned**. The client receives the original arguments and may log or send them to a model. Share only authorized data. For a local review outside an agent, use the [offline editor](scan.html).

The server advertises only the [tools capability](https://modelcontextprotocol.io/specification/2025-11-25/server/tools). The client handles initialization and sends one UTF-8 JSON-RPC message per line, up to 1 MiB per incoming line. The first result block, `content[0].text`, is a readable summary.

| Negotiated version | Machine-readable result |
|---|---|
| `2025-11-25`, `2025-06-18` | `result.structuredContent` on the wire |
| `2025-03-26`, `2024-11-05` | Parse `result.content[1].text` as JSON |

An unknown version gets a proposal for `2025-11-25`. Only `2025-03-26` accepts batches, with at most 100 messages per batch.

## Test locally

From the repository root, run `node tests/mcp.mjs`. It launches real server processes and checks negotiation, tool calls, evidence lines, omitted text and recovery after malformed messages.

The following optional client example was tested with the [Python MCP SDK](https://github.com/modelcontextprotocol/python-sdk) (`mcp` 2.3.0). Run it from the repository root in an environment with that SDK available. The printed `FAIL` is the expected finding for this draft.

```python
import asyncio
from pathlib import Path
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

async def main():
    server = StdioServerParameters(command="node", args=[str(Path("bin/mcp.mjs").resolve())])
    async with stdio_client(server) as (reader, writer):
        async with ClientSession(reader, writer) as client:
            await client.initialize()
            tools = await client.list_tools()
            assert [t.name for t in tools.tools] == ["scan_report"]
            result = await client.call_tool("scan_report", {
                "report": "signup: 30%",
                "evidence": "metric,count,total\nsignup,7,20",
            })
            data = result.structured_content
            assert data["status"] == "fail"
            assert data["results"][0]["evidence"]["expectedPercent"] == "35%"
            print(result.content[0].text)

asyncio.run(main())
```

## 中文

智能体已经拿到报告正文时，可以调用 `scan_report` 检查百分比。服务只在本地做整数运算，需要 Node.js 16+ 和包含 `bin/mcp.mjs` 的项目目录，无需安装 npm 依赖。

### 手动连接

客户端以标准输入输出方式启动 `node bin/mcp.mjs`。请按客户端类型选择[上面的 JSON 或 Codex TOML 配置](#connect-a-client)，把 Node 和脚本路径都换成本机绝对路径。用 `node -p "process.execPath"` 查看 Node 路径。Windows 可以直接使用示例中的正斜杠，含空格的路径仍是一个参数。

Codex 的个人配置默认位于 `~/.codex/config.toml`，Windows 下为 `%USERPROFILE%\.codex\config.toml`。已有 `[mcp_servers.falsify]` 时更新原表即可。服务不会自动修改配置。重新加载客户端后，应能看到唯一的工具 `scan_report`。直接启动脚本时，终端会静默等待协议消息。

### 核对报告

下面是工具参数。报告正文用 `report` 传入，独立计数用可选的 `evidence` 传入。两者都直接传文本。JSON 中的 `\n` 表示换行，`\t` 表示制表符。

```json
{
  "report": "注册：30%",
  "evidence": "指标\t数量\t总数\n注册\t7\t20"
}
```

本例返回 `fail`。报告第 1 行对应计数第 2 行，7/20 应为 **35%**。可在首项 `results[0]` 查看 `line`、`evidence.evidenceLine` 和 `evidence.expectedPercent`。把正文改成“注册：35%”后即可通过。行号从 1 开始，空行和表头也计入。

- 报告已写明计数时，可直接传 `{"report":"注册 7/20（35%）。"}`。按显示的 0 至 6 位小数四舍五入。
- 独立计数支持 CSV、TSV 或每行一个“名称 N/D”。报告和来源中的指标名称须一一对应，区分大小写。若报告也提供了计数，会核对原始分子和分母，约分后相等仍可能因样本量不同而失败。
- 每段文本最多 65,536 个 UTF-8 字节。每份报告最多 100 项，包含未核验项。只接受这两个参数，路径和网址会按普通文本处理。

`pass` 表示至少识别一项且全部通过。`fail` 表示百分比或原始计数不符。`incomplete` 表示没有可查项或核验不完整，请查看报告或行内的 `reason`，其他行仍可能有错。三种状态都属于正常工具返回，`isError` 均为 `false`。自动流程应明确检查 `status === "pass"`。工具无法判断是否漏写了指标、正文是否准确或数据是否真实。

### 隐私、协议与测试

服务只提供这一项只读工具，不联网、不按参数读取文件、不调用 Lean，也不安装软件。回复省略报告原文、指标名和原始 `input` 字段，**仍会返回计数、百分比、算式和行号**。客户端能看到完整参数，也可能将其记录或发送给模型。请只提供获准使用的数据。需要在智能体之外核对时，可使用[离线页面](scan.html)。

每行一条 UTF-8 JSON-RPC 消息，输入每行最多 1 MiB。各版本的 `content[0].text` 都是可读摘要。`2025-11-25` 和 `2025-06-18` 可读取 `result.structuredContent`，`2025-03-26` 和 `2024-11-05` 可将 `result.content[1].text` 解析为 JSON。仅 `2025-03-26` 接受批量消息，每批最多 100 条。

在仓库根目录运行 `node tests/mcp.mjs`，可用真实子进程验证握手、调用、行号、输出范围和异常消息后的恢复。[上方 Python 示例](#test-locally)已用 MCP Python SDK 2.3.0 实测。打印 `FAIL` 表示正确识别出了样例里的错误百分比。
