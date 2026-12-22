# Check the ratios in a report

[中文](#中文) · [Sample report](example-report.md) · [Offline editor](report-demo.html) · [Lean setup](lean.md)

For percentages already in the text or a table, use [the scanner](scan.md). No markers are needed.

To check where the numerator and denominator came from, use [named markers and a separate counts file](cases/README.md). The CLI compares left-hand counts exactly, including sample size. This page covers ordinary unnamed markers.

A weekly update says “Failures fell from ten to eight, so the failure rate went down.” There were also fewer requests. Compare this week's 8 failures in 800 requests with last week's 10 in 1,000.

```sh
node bin/falsify-skill.mjs --check "8/800 < 10/1000"
```

The command exits 1. Both rates are 1%. Cross multiplication gives 8 × 1,000 = 10 × 800. Revise the wording to “Two fewer failures, with the same observed failure rate.” Change the operator to `=` and run again.

## Keep the comparison beside the claim

Ask the agent drafting your report to do this.

> For each statement comparing event rates, write both counts and their denominators. On the next line, add a falsify marker that expresses exactly the same comparison. If a denominator is missing, flag the gap. Never invent a count or weaken a strict comparison to pass the check.

```md
Both weeks had a failure rate of 1%.
<!-- falsify: 8/800 = 10/1000 -->

At least 80% of imports completed.
<!-- falsify: 17/20 >= 4/5 -->
```

Read the source when reviewing changes. Markdown renderers generally hide these comments. Compare each marker with the words above it. **A successful run can still accompany a false sentence** if an assertion is missing or mistranslated. To compare a labeled formula with a supported source sentence, use [the separate alignment check](claim-alignment.md).

## Run it on every change

From a checkout of this branch, with Node.js 16 or newer, run this in Bash.

```sh
node bin/falsify-skill.mjs --check < docs/example-report.md
```

In PowerShell 7 use the following command.

```powershell
Get-Content -Raw -Encoding utf8 docs/example-report.md | node bin/falsify-skill.mjs --check
```

In a CI job with the CLI available, use the Bash command above and replace the sample path with your report. The [project workflow](https://github.com/263311487-ux/falsify/blob/feature/evidence-gaps/.github/workflows/ci.yml) runs the example on Linux and Windows. To try this without Node.js, download [report-demo.html](report-demo.html), open the file locally and change the first comparison. The editor uses exact integer arithmetic on your device. It does not run Lean.

| Exit | JSON status | Meaning for a valid invocation |
|---|---|---|
| 0 | `pass` | At least one comparison was found and all passed. |
| 1 | `fail` | All comparisons could be checked and at least one was false. |
| 2 | `incomplete` | No assertions, oversized input or an unchecked item. Other items can still be false. |

Invalid CLI flags exit 1 with an error on stderr. For automation require a successful exit. With `--json`, inspect `summary` and `results` for one-based line numbers, normalized comparisons, actual relations and cross products. Unchecked rows include a reason. Read the top-level reason for a document rejected before evaluation.

- Without markers the only accepted input is one nonblank line containing a comparison. With markers, unmarked lines are ignored. Markers inside code fences count. Start a separate line with `<!-- falsify:`, then a comparison and `-->`. Spaces and tabs around the marker, its name and the colon are optional. The marker name is case insensitive. A line containing `<!--` followed by optional spaces or tabs and `falsify` in an invalid position or format is unchecked. Other spellings can go unnoticed.
- Compare two event rates with `<`, `<=`, `≤`, `=`, `>=`, `≥`, `>` or the [supported English and Chinese phrases](lean.md#what-the-parser-accepts). Each count uses 1–30 decimal digits. Denominators must be positive and event counts cannot exceed totals. Each trimmed comparison is limited to 256 UTF-16 code units.
- Input may contain up to 65,536 UTF-8 bytes and 100 marked lines. With `--lean` the limit is 10 lines. Exceeding either limit rejects the whole input. Keep secret or personal data out of logs. JSON includes the original comparison and can include malformed input lines.

## Replay a proof

```sh
node bin/falsify-skill.mjs --check --lean --json "8/800 < 10/1000"
```

A checked refutation exits 1 in this mode. Each completed row contains `proof.checked`, `proof.verdict` and a standalone `proof.source` for Lean 4.24.0. A missing checker or failed proof leaves the row unchecked. The older `--lean` mode without `--check` exits 0 for both a checked proof and a checked refutation. Neither mode verifies where data came from or whether an intervention caused a change.

## 中文

正文或表格中已经有百分比和计数时，可用[直接扫描](scan.md#中文)，无需添加标记。

要核对分子、分母是否与原始计数一致，可以使用[带名称的标记和单独的计数文件](cases/README.md#中文)。下文介绍普通无名标记。

“失败次数从 10 次降到 8 次，所以失败率下降了。”如果请求数也从 1,000 次降到 800 次，两期失败率就都是 1%。在本分支源码目录运行下面的命令，第一条会指出错误，第二条会通过。

```sh
node bin/falsify-skill.mjs --check "8/800 低于 10/1000"
node bin/falsify-skill.mjs --check "8/800 等于 10/1000"
```

也可以把这句话交给写周报的智能体。

> 每次比较两个比例，写清两边的分子和分母，在下一行单独附上与原文含义一致的 falsify 标记。缺少分母就标出缺口，不能补造计数，也不能为了通过检查把“低于”改成“不高于”。

```md
本周和上周的失败率相同。
<!-- falsify: 8/800 = 10/1000 -->
```

在本地打开[双语检查页](report-demo.html)，或在 PowerShell 7 里用下面的命令检查[示例报告](example-report.md)。

```powershell
Get-Content -Raw -Encoding utf8 docs/example-report.md | node bin/falsify-skill.mjs --check
```

- 有标记时只查标记里的算式。代码块里的标记也算。标记名忽略大小写，允许空格与制表符。正文、拼错的标记和漏标的断言可能没有被检查。请在 Markdown 源码中核对文字与比较式是否一致。没写标记时，只能输入单行比较式。
- 退出码 0 表示至少有一条比较且全部成立。1 表示有错误断言，参数用错也会返回 1。2 表示未能完整核验，即使已经发现其他错误也优先返回 2。加 `--json` 查看原始行号、交叉乘积和跳过原因。
- 最多 65,536 个 UTF-8 字节、100 条比较式，每个计数最多 30 位，每条比较式去掉首尾空白后最多 256 个 UTF-16 代码单元。分母必须为正，分子不能超过分母。
- 浏览器和默认的 `--check` 使用整数精确比较。若已安装 Lean 4.24.0，加 `--lean --json` 即可核验并取得证明源码，每次最多 10 条。核验失败会明确标为未完成。单独使用 `--lean` 时，已证明和已反驳的退出码都是 0。
