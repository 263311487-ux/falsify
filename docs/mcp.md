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

Pass these **arguments** to `scan_report`. In JSON, use `\n` for a line break and `\t` for a tab.

```json
{
  "report": "signup: 30%",
  "evidence": "metric,count,total\nsignup,7,20"
}
```

The result has `status: "fail"`. In `results[0]`, `line` is 1, `evidence.evidenceLine` is 2 and `evidence.expectedPercent` is `"35%"`. Change the report to `signup: 35%` and it passes. Line numbers start at one, including blank lines and the source header.

- **`report`** is required. If the counts are already present, use `{"report":"Signups reached 7/20 (35%)."}`. The scanner rounds half up at the displayed precision, from zero to six decimal places.
- **`evidence`** is required with `pool`, `records` or `requireEvidence: true`. Supply CSV, TSV or one `name N/D` per line. By default, report and source metrics must match one to one by exact name. If the report gives counts, the scanner checks both raw counts against the source.
- **`requireEvidence`** defaults to `false`. Set it to `true` to [require an independent source](#require-an-independent-source) even when the report includes counts.
- **`baseline`** optionally supplies a previous approved report to [catch missing metrics](#catch-missing-metrics).
- **`pool`** optionally names the total metric to recompute from independent group counts. See [Check a combined percentage](#check-a-combined-percentage).
- **`records`** is an optional object that maps CSV or TSV columns for [counting individual samples](#count-individual-samples).
- `report`, `evidence` and `baseline` each accept up to 65,536 UTF-8 bytes. A report can contain up to 100 items, including unchecked items. Only these six arguments are accepted. Paths and URLs are treated as literal text.

| Scan status | How to act |
|---|---|
| `pass` | At least one recognized item and all checked items agree. Review missing claims, wording and source quality separately. |
| `fail` | A displayed percentage or source count disagrees. Inspect the indicated lines. |
| `incomplete` | Check the top-level or row-level `reason`. At least one check could not finish, or there were no items. Other items may still be wrong. |

All three are ordinary tool results with `isError: false`. For automation, require `status === "pass"`. Invalid tool arguments can set `isError: true`. Unknown tools and malformed requests produce protocol errors.

### Require an independent source

Before sharing a report, set `requireEvidence` to the JSON boolean `true`. For example, `signup: 7/20 (35%)` passes the default arithmetic check. The same report with `requireEvidence: true` and no source returns `incomplete` with a `source-required` gap. Add `"evidence": "signup 7/20"` from an independent export to complete the check. The scanner cannot verify where the export came from.

```json
{
  "report": "signup: 35%\nrenewal: 25%",
  "evidence": "signup 7/20\nrefund 3/4",
  "requireEvidence": true
}
```

This returns `incomplete` with an empty `results` array. The top-level `gaps` array identifies both problems. Report line 2 has no matching source (`unknown-id`, `line: 2`). Source line 2 has no matching report entry (`unused-id`, `evidenceLine: 2`). Check the names in both documents, supply the renewal counts and remove unrelated data from the export. Run the check again before relying on any percentage.

Check `gaps` whenever present, even if you omitted `requireEvidence`. A `missing-id` gap asks for a metric name. For `duplicate-id`, `firstLine` identifies the first report entry and `line` identifies the repeat. A `column` may narrow down the location.

For blank table cells, `missing-count` indicates a missing numerator, `missing-total` a missing denominator and `missing-counts` both. Use `line` and `evidenceLine` to locate the matching rows. MCP returns reason codes and positions only for gaps. It omits names, original text and any CSV template.

### Catch missing metrics

If a metric disappears from both the current report and its export, the two can still agree. Pass the previous approved report as `baseline` to check which metrics must appear.

```json
{
  "baseline": "signup: 30%\nrenewal: 25%",
  "report": "signup: 35%",
  "evidence": "signup 7/20",
  "requireEvidence": true
}
```

This returns `incomplete`. The gap `{"reason":"missing-metric","baselineLine":2}` points to renewal in the earlier report. If the current report has no percentages, both baseline lines are flagged. Restore the missing metric using current figures, then rerun the check.

Every baseline metric needs a unique name and a well-formed percentage. The tool uses these names without validating the previous report's arithmetic. Names must match exactly, including case. Updated values and new metrics are allowed. The baseline supplies no evidence and leaves `requireEvidence` unchanged. An empty, invalid or oversized baseline yields `baseline-empty`, `baseline-invalid` or `baseline-too-large`. Check `baselineLine` when available. MCP omits the earlier report's names and values.

### Check a combined percentage

Use `pool` when the report gives a total for at least two groups. Include the total alone or the total and **all** groups in the report. Every other metric in `evidence` counts as a group. Before combining counts, check that the groups cover the whole population, never overlap and use the same definitions. The scanner cannot verify these assumptions. A group name differing from the total only by case, spaces, underscores or hyphens yields `pool-conflict` to prevent double counting.

```json
{
  "report": "overall: 40%",
  "evidence": "metric,count,total\nalpha,1,5\nbeta,7,15",
  "pool": "overall"
}
```

This passes. The scanner adds the counts, giving `(1 + 7) / (5 + 15) = 8/20 = 40%`. Averaging the two group percentages would give about 33.3% and fail.

In `results[0].evidence`, `expected` is `"8/20"` and `expectedPercent` is `"40%"`. Each entry in `pool.parts` gives the group counts (`expected`) and source line (`evidenceLine`). Group and total names are omitted.

If you append `overall,2,5` to the source, the rate still equals 40% but both counts differ from the sums. The result is `fail`, with `pool.supplied` set to `"2/5"`, `pool.match` set to `false` and `evidenceLine` set to 4. These three fields appear only when the source includes the total. Use `overall,8,20` to pass. Omitting `evidence` when using `pool` yields `incomplete`.

### Count individual samples

Use `records` when each data row in `evidence` represents one sample. Set `id` and `outcome` to the corresponding column headers. Each sample ID must be unique across the entire table. Exclude subtotals and totals.

```json
{
  "report": "signup: 66.7%",
  "evidence": "visit,joined\nv1,1\nv2,0\nv3,1",
  "records": { "id": "visit", "outcome": "joined" }
}
```

Two of three visits resulted in signups. In `results[0].evidence`, `expected` is `"2/3"`, `records.lines` lists all sample lines `[2, 3, 4]` and `records.positiveLines` lists the signups `[2, 4]`. The count spans multiple lines, so there is no single `evidenceLine`. Without `group`, report exactly one named percentage and omit `pool`.

Outcomes default to the strings `"1"` and `"0"`. For custom values, supply both `yes` and `no`. Values are case-sensitive. With `group`, match every group to a report metric by name. Add `pool` to report the total alone or alongside all groups.

```json
{
  "report": "overall: 40%",
  "evidence": "visit,region,joined\nv1,east,Y\nv2,west,N\nv3,east,N\nv4,west,Y\nv5,west,N",
  "records": { "id": "visit", "outcome": "joined", "group": "region", "yes": "Y", "no": "N" },
  "pool": "overall"
}
```

The two groups contribute `1/2` and `1/3`, giving `2/5` overall. Each entry in `evidence.pool.parts` includes its own `records` line lists. A missing ID, duplicate ID or unknown outcome makes the scan `incomplete`. For a duplicate, `evidenceLine` identifies the repeated row and `firstLine` points to its first occurrence, even across groups.

Keep the file within 2,000 samples, 64 columns and 100 groups. Use one physical line per sample. Double quotes may enclose fields, with `""` for a literal quote. Headers and configured outcome values must be nonempty and at most 128 UTF-16 code units after trimming. No group may use the total name, including variants that differ only in case, spaces, underscores or hyphens.

## Privacy and protocol

The server runs exact integer arithmetic locally. It has no network, file-reading tool, Lean backend or installation action. It omits report excerpts, metric names, sample IDs, column names, outcome labels and raw `input` fields from its replies. Counts, percentages, formulas and line numbers **are returned**. Anyone with the source can use `positiveLines` to identify positive outcomes. The client receives the original arguments and may log or send them to a model. Share only authorized data. For a local review outside an agent, use the [offline editor](scan.html).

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

报告正文用 `report` 传入，独立计数或逐条记录用 `evidence` 传入。JSON 中的 `\n` 表示换行，`\t` 表示制表符。

```json
{
  "report": "注册：30%",
  "evidence": "指标\t数量\t总数\n注册\t7\t20"
}
```

本例返回 `fail`。报告第 1 行对应计数第 2 行，7/20 应为 **35%**。可在首项 `results[0]` 查看 `line`、`evidence.evidenceLine` 和 `evidence.expectedPercent`。把正文改成“注册：35%”后即可通过。行号从 1 开始，空行和表头也计入。

- 报告已写明计数时，可直接传 `{"report":"注册 7/20（35%）。"}`。按显示的 0 至 6 位小数四舍五入。
- 独立计数支持 CSV、TSV 或每行一个“名称 N/D”。默认要求报告和来源中的指标名称一一对应，区分大小写。若报告也提供了计数，会核对原始分子和分母。
- 可用 `pool` 指定需要重算的合计指标，或用 `records` 对象指定逐条记录的列名。使用其中任一参数时都须提供 `evidence`，否则返回 `incomplete`。
- `requireEvidence` 默认为 `false`。设为 `true` 时，即使报告写明了分子和分母，也要提供独立来源。
- 可选的 `baseline` 用于传入上一份已核准的报告，检查本期是否遗漏指标。
- `report`、`evidence` 和 `baseline` 各自最多 65,536 个 UTF-8 字节。每份报告最多 100 项，包含未核验项。只接受这六个参数，路径和网址会按普通文本处理。

`pass` 表示至少识别一项且全部通过。`fail` 表示百分比或原始计数不符。`incomplete` 表示没有可查项或核验不完整，请查看报告或行内的 `reason`，其他行仍可能有错。三种状态都属于正常工具返回，`isError` 均为 `false`。自动流程应明确检查 `status === "pass"`。工具无法判断是否漏写了指标、正文是否准确或数据是否真实。

### 交付前检查独立证据

交付报告前，可把 `requireEvidence` 设为 JSON 布尔值 `true`。例如，“注册：7/20（35%）”默认可以通过算术检查。要求独立证据时，如果没有提供来源，就会返回 `incomplete`，并列出 `source-required`。可从独立导出的数据中取出 `"evidence": "注册 7/20"` 再核对。数据来源是否独立仍需人工确认。

```json
{
  "report": "注册：35%\n续订：25%",
  "evidence": "注册 7/20\n退款 3/4",
  "requireEvidence": true
}
```

本例返回 `incomplete`，`results` 为空数组。顶层 `gaps` 同时列出两处问题。报告第 2 行的续订没有对应计数（`unknown-id`，`line: 2`），来源第 2 行的退款没有对应报告项（`unused-id`，`evidenceLine: 2`）。先核对两边的名称，补上续订计数，移除导出表里无关的行，再重新核验。

即使没有设置 `requireEvidence`，只要回复中有 `gaps`，也应逐项核对。`missing-id` 提示需要补上指标名。`duplicate-id` 用 `firstLine` 和 `line` 分别标出指标在报告中首次出现和重复出现的行号。部分缺项还会提供列号 `column`。

计数表留空时，`missing-count` 表示缺分子，`missing-total` 表示缺分母，`missing-counts` 表示两者都缺。可用 `line` 和 `evidenceLine` 分别定位报告和来源中的对应行。MCP 的缺项只包含原因代码和位置，回复省略指标名、原文和 CSV 模板。

### 检查两边同时遗漏的指标

如果本期报告和导出表同时漏掉一个指标，两边仍然可能完全相符。把上一份已核准的报告放入 `baseline`，即可检查本期应保留哪些指标。

```json
{
  "baseline": "注册：30%\n续订：25%",
  "report": "注册：35%",
  "evidence": "注册 7/20",
  "requireEvidence": true
}
```

本例返回 `incomplete`。`gaps` 中的 `{"reason":"missing-metric","baselineLine":2}` 指向基准报告第 2 行的续订指标。若本期报告没有任何百分比，基准报告的两行都会被列出。请用本期数据补齐遗漏指标后重新核对。

基准报告的每个百分比须格式有效且有唯一名称。工具提取指标名，不审核上期计算是否正确。核对时按名称精确匹配，区分大小写，允许更新数值和新增指标。上期数据不参与本期计数，传入 `baseline` 也不会自动开启 `requireEvidence`。基准报告为空、无效或超出大小限制时，分别返回 `baseline-empty`、`baseline-invalid` 或 `baseline-too-large`。如有 `baselineLine`，可据此定位。MCP 回复省略基准报告中的名称和数值。

### 核对合计比例

报告可以只写合计，也可以同时列出合计和**全部分组**。独立计数中除合计外的每个指标都算作一个分组，至少需要两组。请先确认各组互不重叠、覆盖完整且统计口径一致，这些条件需要人工核实。为防止重复计数，分组名与合计名仅大小写、空格、下划线或短横线不同时，会提示 `pool-conflict`。

```json
{
  "report": "合计：40%",
  "evidence": "指标,数量,总数\n甲组,1,5\n乙组,7,15",
  "pool": "合计"
}
```

本例通过。分子、分母分别相加，得到 `(1 + 7) / (5 + 15) = 8/20 = 40%`。若直接平均两组百分比，得到的约 33.3% 会核对失败。

在 `results[0].evidence` 中，`expected` 为 `"8/20"`，`expectedPercent` 为 `"40%"`。`pool.parts` 的每一项保留分组计数 `expected` 和来源行号 `evidenceLine`。回复省略分组名和合计指标名。

如果在独立计数末尾追加一行 `合计,2,5`，比例仍是 40%，但原始计数与求和结果不符，返回 `fail`。此时 `pool.supplied` 为 `"2/5"`，`pool.match` 为 `false`，合计的 `evidenceLine` 为 4。只有来源提供合计时才有这三个字段。改成 `合计,8,20` 即可通过。

### 从逐条记录计数

若 `evidence` 的 CSV 或 TSV 每行代表一个样本，可在 `records` 对象中用 `id` 和 `outcome` 分别指定编号列和结果列的表头。编号必须全表唯一，表中不能包含小计或合计行。

```json
{
  "report": "注册：66.7%",
  "evidence": "访问编号,是否注册\nv1,1\nv2,0\nv3,1",
  "records": { "id": "访问编号", "outcome": "是否注册" }
}
```

三次访问中有两次注册。在 `results[0].evidence` 中，`expected` 为 `"2/3"`，`records.lines` 列出全部样本行 `[2, 3, 4]`，`records.positiveLines` 列出注册行 `[2, 4]`。计数来自多条记录，因此没有单独的 `evidenceLine`。不填 `group` 时，报告只能包含一个有名称的百分比，且不能使用 `pool`。

结果值默认为字符串 `"1"` 和 `"0"`。自定义时须同时提供 `yes` 和 `no`，区分大小写。用 `group` 指定分组列后，报告需逐一列出各组的比例，名称要与组名一致。加上 `pool` 后，可只写合计，也可写合计和全部分组。

```json
{
  "report": "合计：40%",
  "evidence": "访问编号,地区,是否注册\nv1,东区,是\nv2,西区,否\nv3,东区,否\nv4,西区,是\nv5,西区,否",
  "records": { "id": "访问编号", "outcome": "是否注册", "group": "地区", "yes": "是", "no": "否" },
  "pool": "合计"
}
```

两组分别为 `1/2` 和 `1/3`，合计 `2/5`。`evidence.pool.parts` 的每一项都用 `records` 保留本组的样本行号和注册行号。编号缺失、编号重复或结果值无法识别时，返回 `incomplete`。即使编号跨组重复，也会用 `evidenceLine` 标出重复行，`firstLine` 标出首次出现的行。

每份表格最多 2,000 条样本、64 列、100 组。每条样本占一行，字段可用双引号包裹，内部的双引号写成 `""`。列名和配置的结果值去掉首尾空白后须非空，最多 128 个 UTF-16 代码单元。组名不能与合计指标名相同，也不能仅有大小写、空格、下划线或短横线的差异。

### 隐私、协议与测试

服务只提供这一项只读工具，不联网、不按参数读取文件、不调用 Lean，也不安装软件。回复省略报告原文、指标名、样本编号、列名、结果标签和原始 `input` 字段，**仍会返回计数、百分比、算式和行号**。持有原表的人可通过 `positiveLines` 查出哪些样本符合条件。客户端能看到完整参数，也可能将其记录或发送给模型。请只提供获准使用的数据。需要在智能体之外核对时，可使用[离线页面](scan.html)。

每行一条 UTF-8 JSON-RPC 消息，输入每行最多 1 MiB。各版本的 `content[0].text` 都是可读摘要。`2025-11-25` 和 `2025-06-18` 可读取 `result.structuredContent`，`2025-03-26` 和 `2024-11-05` 可将 `result.content[1].text` 解析为 JSON。仅 `2025-03-26` 接受批量消息，每批最多 100 条。

在仓库根目录运行 `node tests/mcp.mjs`，可用真实子进程验证握手、调用、行号、输出范围和异常消息后的恢复。[上方 Python 示例](#test-locally)已用 MCP Python SDK 2.3.0 实测。打印 `FAIL` 表示正确识别出了样例里的错误百分比。
