# Scan a report before publishing

[中文](#中文) · [Offline editor](scan.html) · [Instructions for a writing agent](../templates/report-review.md) · [Draft](weekly.md) · [Reference counts](weekly-counts.txt) · [Revision](weekly-revised.md)

Open `docs/scan.html` locally. Select **English → My report** to paste text or open a UTF-8 Markdown file. The page checks the numbers on your device as you type. Select a line number to go back to the original. The samples can be corrected and reset without editing your own file.

## From a terminal

With Node.js 16+ in this checkout, run the first command to check a single sentence. The second reads the draft as written. The third adds independently supplied counts. The last checks the revision.

```sh
node bin/falsify-skill.mjs --scan "Signups reached 7/20 (30%)."
node bin/falsify-skill.mjs --scan --file docs/weekly.md
node bin/falsify-skill.mjs --scan --file docs/weekly.md --evidence docs/weekly-counts.txt
node bin/falsify-skill.mjs --scan --file docs/weekly-revised.md --evidence docs/weekly-counts.txt
```

The first three commands each exit 1. The revision exits 0. The weekly report is an illustrative example. The table makes two distinct errors visible.

| Metric | In the draft | Arithmetic alone | With source counts |
|---|---|---|---|
| signup | 7/20 reported as 30 percent | Should be 35 percent | Counts match |
| activated | 15/150 reported as 10 percent | Correct for 15 | The source says 60/150, or 40 percent |
| retained | 26/28 reported as 92.9 percent | Correct at one decimal place | Counts match |

Use `--json` to read the overall `status`, `summary`, and `results`. Rows include the original snippet, one-based line, and, for inline text, a one-based UTF-16 column. Inspect `arithmetic`, `expectedPercent` and, when present, `evidence.match` and `evidence.expectedPercent`. Rejected documents include a top-level reason. Avoid logging sensitive inputs.

## How to write a checkable report

Use visible counts. No hidden comments are needed.

```md
Signups reached 7/20 (35%). A second sample reached 26 out of 28 (92.9%).
The trial group reached 92.9% (26/28).
The control group reached 1/3 ≈ 33.3%.

| Metric | Count | Total | Rate |
| --- | ---: | ---: | ---: |
| active | 1,234 | 2,000 | 61.7% |
```

- Pair a fraction and a percentage on one line. Use `N/D (P%)`, `P% (N/D)`, `N/D = P%` or `N/D ≈ P%`. The fraction can also use `N of D` or `N out of D`. Chinese parentheses, `％`, `＝` and `N/D（占 P%）` work too. Multiple expressions can share a line.
- Use nonnegative whole counts up to 30 digits and a positive total at least as large as the count. ASCII commas can group thousands in the report. Use 0–100 percent with up to six decimal places. The scanner rounds half up at the displayed precision, even with `=`. Thus `1/32 = 3.13%` passes and `1/32 = 3.130%` fails. The latter should display `3.125%`. Use [marked comparisons](report.md) for exact equality or inequalities.
- Tables have four columns in order and a divider of at least three hyphens per column. Leading and trailing pipes are optional. English headers are case insensitive. The first column can be `Metric` or `ID`, the second `Count` or `Events`, followed by `Total` and `Rate` or `Percentage`. Put prose on a separate line. Nested Markdown, escaped pipes and formulas in cells are unsupported.
- The scan reads raw lines, including examples and comments. Every unmatched `%` or `％` is treated conservatively as unchecked, including standalone percentages, unrecognized formats and literal percent signs. Text without a percent sign can go unnoticed. Remove unrelated examples from the report you ask the checker to review. A pass covers only recognized calculations. Check the narrative, coverage, definitions and source data separately.

### Supply independent counts when available

Use a table for the entire set of percentages and a separate file with one `ID N/D` per row, e.g. `active 1234/2000`. Keep source counts under independent review. Match IDs one-to-one, case sensitively. Start with an ASCII letter and use up to 47 more ASCII letters, digits, underscores or hyphens. Use plain digits in the counts file. Missing, extra and duplicate IDs, or mixing inline percentages with table IDs in this mode, make verification incomplete. The CLI compares **both raw counts**, even when the displayed percentages happen to agree. See [the worked GSM8K example](cases/README.md).

### Automate the last check

In a report-writing job, run this step after the report exists. Use the checkout path of this version of the tool and replace the two sample paths. Omit `--evidence` for plain text. Only exit 0 should allow automatic publication.

```yaml
- name: Check report percentages
  run: node bin/falsify-skill.mjs --scan --file report.md --evidence counts.txt
```

| Exit | Result |
|---|---|
| 0 | At least one item recognized, all passed |
| 1 | A calculation or count failed. Invalid CLI arguments also exit 1 with stderr |
| 2 | Incomplete, including missing input, unpaired percentages and unchecked items. Other rows can still be wrong |

Use `--file`, a positional string, or stdin. A positional string or `--file` takes precedence over stdin. Each file must fit in 65,536 UTF-8 bytes. At most 100 items are accepted, including unchecked items. For optional verification with [Lean 4.24.0](lean.md), add `--lean --json`, with at most 10 items per run.

For count `n`, total `d`, and percentage shown with `k` decimal places, let `p` be the displayed digits without the decimal point. The CLI uses integer division. Lean checks whether the display falls in the half-up interval by proving or refuting

```text
2 × d × p ≤ 2 × 100 × 10^k × n + d < 2 × d × (p + 1)
```

Each checked formula includes a replayable `proof.source`. With independent counts, `evidence.proof.source` covers the recomputed percentage. The browser runs the same arithmetic and parser offline. It does not run Lean.

## 中文

在本机打开 [scan.html](scan.html)，选“我的报告”，粘贴正文或打开 UTF-8 文件。点击结果里的行号可以回到原文。可以把[报告交付前的核对步骤](../templates/report-review.md#中文)交给写报告的智能体。

在本分支源码目录用 Node.js 16+ 试跑，Windows 和 macOS、Linux 使用相同命令。

```sh
node bin/falsify-skill.mjs --scan "注册 7/20（30%），复核通过 92.9%（26/28）。"
node bin/falsify-skill.mjs --scan --file docs/weekly.md --evidence docs/weekly-counts.txt
node bin/falsify-skill.mjs --scan --file docs/weekly-revised.md --evidence docs/weekly-counts.txt
```

前两次发现问题，返回 1。最后一次通过，返回 0。示例周报中注册率写成了 30%，按 7/20 应为 35%。激活率的 15/150 确实是 10%，对照独立计数后会发现应为 60/150，即 40%。

- 正文支持 `7/20（35%）`、`92.9%（26/28）`、`1/3 ≈ 33.3%`、`7/20 = 35%` 和 `7/20（占 35%）`。同一行可写多条。计数不超过 30 位，允许英文逗号分隔千位，分母为正，分子不超过分母。
- 按原文的 0 至 6 位小数四舍五入，包含等号写法。比如 `1/32 = 3.13%` 通过，`1/32 = 3.130%` 应改成 `3.125%`。要判断严格相等或大小关系，请用[精确比较](report.md#中文)。
- 中文表头按顺序用“指标、数量、总数、占比”，各列也可用“项目、分子或次数、分母、比例或百分比”。表头下每列至少三个短横线。可直接参考[示例](weekly.md)。不支持单元格内的公式、嵌套 Markdown 和转义竖线。
- 如果有独立计数，用表格列出全部百分比，第一列使用区分大小写的英文标识符。首字符是英文字母，总长 1 到 48 位，其余可用英文字母、数字、下划线或短横线。计数文件每行写 `signup 7/20`，数字不加逗号。按名称一一对应，不能多写、少写、重名或混用正文百分比。比例相同但样本量不同也会提示。
- 扫描按原文逐行处理，代码示例和注释也在范围内。孤立的百分号、未配对百分比、数据无效或没有结果时返回 2，即使其他行有错误也优先报未完成。参数错误返回 1。加 `--json` 查看逐项记录。文本中没有百分号的说法可能漏掉，正文含义、遗漏项和数据来源仍需另查。
- 支持文件、直接传入的文本或管道输入。每份文件限 65,536 个 UTF-8 字节，每次最多 100 项。加 `--lean --json` 后每次最多 10 项，Lean 复核舍入区间。网页只做本地整数运算。
