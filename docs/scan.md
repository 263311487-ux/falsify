# Scan a report before publishing

[中文](#中文) · [Offline editor](scan.html) · [Instructions for a writing agent](../templates/report-review.md) · [Draft](weekly.md) · [Reference counts](weekly-counts.txt) · [Revision](weekly-revised.md)

Open `docs/scan.html` locally. Try **Fix sample** after switching to English. Select **English → My report** to paste text or open a UTF-8 Markdown file. The page checks the numbers on your device as you type. Select a line number to go back to the original. Use the second field to paste spreadsheet rows or open a CSV/TSV export. Results in example tabs are labeled **Sample**. Use **My report** for your own data. The page never writes to your files.

If a replacement file fails to load, the previous text stays visible. The check and copyable command stay paused for that draft, even after switching examples or loading another field. Retry or edit each affected field, or choose **Keep current text and recheck** to accept the displayed inputs. Check the source and previous report first. A later file selection takes precedence over a slower earlier read.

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

Use visible counts or [supply an independent export](#supply-independent-counts-when-available). No hidden comments are needed.

```md
Signups reached 7/20 (35%). A second sample reached 26 out of 28 (92.9%).
The trial group reached 92.9% (26/28).
The control group reached 1/3 ≈ 33.3%.

| Metric | Count | Total | Rate |
| --- | ---: | ---: | ---: |
| active | 1,234 | 2,000 | 61.7% |
```

- Pair a fraction and a percentage on one line. Use `N/D (P%)`, `P% (N/D)`, `N/D = P%` or `N/D ≈ P%`. The fraction can also use `N of D` or `N out of D`. Chinese parentheses, `％`, `＝` and `N/D（占 P%）` work too. Multiple expressions can share a line.
- For `4 cars / 20 cars * 100% = 25%`, the expected share is 20%. Write the literal multiplier `100%` with `*`, `×` or `x`, followed by `=` and the displayed percentage. Omit both units or repeat the same case-sensitive word of 1–24 ASCII letters with a space after each count. Keep a space before `x` after a unit. The multiplier belongs to that one calculation. Other unmatched percent signs still make the report incomplete. [Replay original answers](cases/raw-coverage.md). Use [`--change`](finance/README.md) for relative changes.
- Use nonnegative whole counts up to 30 digits and a positive total at least as large as the count. ASCII commas can group thousands in the report. Use 0–100 percent with up to six decimal places. The scanner rounds half up at the displayed precision, even with `=`. Thus `1/32 = 3.13%` passes and `1/32 = 3.130%` fails. The latter should display `3.125%`. Use [marked comparisons](report.md) for exact equality or inequalities.
- A valid fraction can be part of a longer expression. The scanner now defers selected forms such as `3/8 ≈ 37.5% ± 0.005`, `√16/25 = 16%` and `1/8 < 3/8 = 37.5%`. It recognizes some operators on the next line. A line starting with an ASCII sign and a space may be a Markdown list. Check the surrounding text. [Replay the independent review](trial/README.md).
- The scanner defers selected continuations such as `2/4 = 50%²`, `50% times two` after a fraction and `9/100 = 30% squared`. It does not evaluate these operations. A phrase such as “of two groups” can also trigger deferral. Other wording or line breaks may hide a continuation. Inspect the full expression. [Replay the 51 cases](audit/README.md#scanner-history).
- Keep one fraction per percentage. `1/3 = 33% (1 out of 2)` is ambiguous. Avoid chained calculations such as `2 × 1/2 = 50%`. For counts copied from a spreadsheet, replace space or apostrophe grouping with ungrouped digits or ASCII commas. Write `1,234/2,000 (61.7%)`.
- Tables with visible counts have four columns in order and a divider of at least three hyphens per column. Leading and trailing pipes are optional. English headers are case insensitive. The first column can be `Metric` or `ID`, the second `Count` or `Events`, followed by `Total` and `Rate` or `Percentage`. Put prose on a separate line. Nested Markdown, escaped pipes and formulas in cells are unsupported.
- The scan reads raw lines, including examples and comments. Every unmatched `%` or `％` is treated conservatively as unchecked, including standalone percentages, unrecognized formats and literal percent signs. Text without a percent sign can go unnoticed. Remove unrelated examples from the report you ask the checker to review. A pass covers only recognized calculations. Check the narrative, coverage, definitions and source data separately.

### Count individual records

For one row per sample, choose **My report → Calculate rates from individual records** and select the ID and outcome columns. Use this command to check the [order list](records/orders.csv).

```sh
node bin/falsify-skill.mjs --scan "Refund rate: 40%" --evidence docs/records/orders.csv --records --id ID --outcome refunded
```

Each unique order contributes one to the denominator. Lines 3 and 5 also contribute to the numerator. A repeated ID or an unknown outcome stops the check. See [grouping, custom labels and limits](records/README.md) or use [MCP records](mcp.md#count-individual-samples). The three-column format below is for precomputed counts.

### Supply independent counts when available

With an export from a reviewer, one **named metric per line** is enough. You can include the counts or show just the percentage. Each name must match exactly once, even if the source rows are in a different order.

```md
- **Sign ups**: 35%
- active: 60/150 (40%)
```

```csv
metric,count,total
active,60,150
Sign ups,7,20
```

Save the two blocks as `report.md` and `counts.csv`. Run `node bin/falsify-skill.mjs --scan --file report.md --evidence counts.csv` or paste the blocks into **My report**. Try changing `60/150` to `2/5`. Both display 40%, but the wrong sample size fails the check.

- Use a colon or Chinese colon, optionally a bullet (`-`, `*` or `+`), bold name and final period. Keep other text off that line. For Markdown tables use either `Metric | Rate` or the four-column format above, with a divider row. With evidence, **every** percentage must have a name. Unlabelled prose or missing, extra or duplicate names make the check incomplete.
- Use 1–48 characters. Start with an ASCII letter or a Chinese character in U+3400–U+9FFF. The remaining characters may also include ASCII digits, spaces, underscores and hyphens. Case and internal spaces matter. Surrounding whitespace is trimmed.
- Use **exactly three** CSV or TSV headers in any order. Use `metric` (or `id`), `count` (or `events`) and `total`. English header case is ignored. The Chinese column names below also work. Use one physical line per record, no formulas, embedded quotes or extra columns. Quoted fields are allowed. Quote counts with thousands separators in CSV, e.g. `"1,234"`. Blank lines count towards line numbers. Rows containing only delimiters are treated as empty cells and pause the check. Paste spreadsheet cells including headers, or export to UTF-8 first. Excel workbooks are unsupported.
- Plain text also works, one `name N/D` per line with ungrouped digits. All three formats work with [named comparison markers](cases/README.md) in `--check` too. Marker IDs retain their narrower ASCII syntax.
- A percentage without counts uses `kind: "source"` in JSON. Read `line`, `percent`, `expectedPercent`, `evidence.expected` and `evidence.evidenceLine`. There is no original fraction to check, so `arithmetic` and `evidence.match` are absent. Without evidence the row is unchecked. When both counts are shown, the scanner checks both integers even if the percentage is right.
- By default the scanner trusts each supplied count. Use the optional group check below to recompute a total. The [admissions example](admissions/README.md) includes a separate check of the sums. A writing agent can also [use the read-only MCP tool](mcp.md).

### Recompute a total from the groups

Use `--pool NAME` with `--scan --evidence FILE` when one percentage covers all groups. In the editor, type that metric's name into **Total metric name**. For an agent, use [the MCP pool argument](mcp.md#check-a-combined-percentage).

```sh
node bin/falsify-skill.mjs --scan "overall: 38.8%" --evidence docs/admissions/departments.csv --pool overall
```

The six rows sum to 1,755 admissions and 4,526 applications. The check passes even though the CSV has no overall row. In [the deliberately incorrect export](admissions/wrong-total.csv), the optional overall row gives 1,725 admissions. Using it in the same command fails even with the right percentage in the report.

- Only combine disjoint groups that cover the full population and use consistent definitions. Every row except the exact named total is a group. Remove subtotals and unrelated metrics first. Use the exact same spelling for the total in both files. A group name differing from the total only by case, spaces, underscores or hyphens pauses the check to prevent double counting. The tool cannot detect overlaps, missing groups, mislabeled subtotals or incorrect group data.
- Report the total once, either alone or with **all** the groups. At least two groups are required. The source can contain up to 100 records including the optional total. Lean accepts at most ten groups and ten report items. Existing limits on digits apply to input counts. A computed sum can have extra digits.
- `evidence.expected` is the unreduced pair of sums. `evidence.status` checks the percentage against those sums. `evidence.pool.parts` lists source rows and counts. With a source total, `evidence.pool.supplied`, `evidence.pool.match` and `evidence.evidenceLine` record that comparison. With counts in the report, `evidence.match` separately checks those. A mismatch of either pair fails the row even if both percentages round identically.
- With `--lean --json`, the total's `evidence.proof.source` includes both sums, a check of the supplied total if present, and the rounding interval. The proof's verdict refers to the displayed percentage. A proved percentage can coexist with an incorrect source total. Use the top-level `status` to decide whether the entire report passed.

### Check coverage before publication

Select **Missing metric** in the editor. Under **My report**, you can also open or paste a previous approved report to flag metrics missing from both current files. [Try the four-step example](gaps/README.md).

- `--require-evidence` makes separate evidence mandatory even for a correct inline fraction. Supply a named claim for every percentage. Without this option, arithmetic-only checks remain available.
- `--baseline FILE` requires every recognized percentage name from a prior report to appear in this report. A baseline supplies names only. Each name must be unique. New metrics and changed numbers are allowed.
- In JSON, inspect `gaps` and the optional blank CSV in `template`. Fix the listed issues before rechecking the arithmetic. Source errors can interrupt the checklist. An explicit zero count is valid. Empty cells remain unresolved.
- For a writing agent, use the [MCP baseline](mcp.md#catch-missing-metrics) and [required evidence](mcp.md#require-an-independent-source) options. The service returns locations without metric names or templates.

### Automate the last check

For recurring reports, use the actual paths to your current report, its independent export and the approved reference. Omit `--baseline previous.md` for a first report. Only exit 0 should allow automatic publication.

```yaml
- name: Check report percentages
  run: node bin/falsify-skill.mjs --scan --require-evidence --file report.md --evidence counts.txt --baseline previous.md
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

For counts in the report, `proof.source` contains a replayable Lean proof. With independent counts, `evidence.proof.source` covers the recomputed percentage. Source-only rows have just this second proof. The browser runs the same arithmetic and parser offline. It does not run Lean.

## 中文

在本机打开 [scan.html](scan.html)，选“我的报告”，粘贴正文或打开 UTF-8 文件。可在第二栏粘贴表格或打开 CSV、TSV 文件，点击行号回到报告或来源。示例页的结果标有“示例”。请在“我的报告”中核对真实数据。可以把[报告交付前的核对步骤](../templates/report-review.md#中文)交给写报告的智能体。

替换文件失败后，原文会保留，核对和复制命令都会暂停。切换示例或载入另一栏不会清除提示。请重新打开或编辑每个出错的栏位。如要沿用原文，先确认当前显示的报告、来源和上期内容，再选择“保留当前内容并重新核对”。连续选文件时，以最后一次选择为准。

在本分支源码目录用 Node.js 16+ 试跑，Windows 和 macOS、Linux 使用相同命令。

```sh
node bin/falsify-skill.mjs --scan "注册 7/20（30%），复核通过 92.9%（26/28）。"
node bin/falsify-skill.mjs --scan --file docs/weekly.md --evidence docs/weekly-counts.txt
node bin/falsify-skill.mjs --scan --file docs/weekly-revised.md --evidence docs/weekly-counts.txt
```

前两次发现问题，返回 1。最后一次通过，返回 0。示例周报中注册率写成了 30%，按 7/20 应为 35%。激活率的 15/150 确实是 10%，对照独立计数后会发现应为 60/150，即 40%。

- 正文支持 `7/20（35%）`、`92.9%（26/28）`、`1/3 ≈ 33.3%`、`7/20 = 35%` 和 `7/20（占 35%）`。同一行可写多条。计数不超过 30 位，允许英文逗号分隔千位，分母为正，分子不超过分母。
- 原文里的 `4 cars / 20 cars * 100% = 25%` 会被指出应为 20%。乘号支持 `*`、`×` 和 `x`，乘数写成 `100%`，后接 `=` 和结果。两边都不写单位，或在两个数字后空一格并重复完全相同的单位词（1 至 24 个英文字母，区分大小写）。单位词与 `x` 之间要留空格。其他未配对的百分号仍会使报告未完成。[查看模型原文回放](cases/raw-coverage.md#中文)。增减率用 [`--change`](finance/README.md#中文)。
- 比例可能只是长算式的一部分。遇到 `3/8 ≈ 37.5% ± 0.005`、`√16/25 = 16%` 和 `1/8 < 3/8 = 37.5%` 等写法时会暂缓。只识别部分跨行运算，下一行行首的英文正负号加空格可能是列表标记，请核对上下文。[查看分开复核的结果](trial/README.md#中文)。
- 遇到 `2/4 = 50%²`、`9/100 = 30% squared` 等续算会暂缓判断。扫描器不会计算这些幂。用文字写数字时可能误拦普通描述，换行或不同写法也可能漏掉后续运算。请核对完整表达式。[查看 51 条样例](audit/README.md#中文)。
- 每个百分比只配一个分数。`1/3 = 33%（1 of 2）` 有歧义，`2 × 1/2 = 50%` 包含额外运算。遇到用空格或撇号分隔千位的计数，请核对原表，改用连续数字或英文逗号，如 `1,234/2,000（61.7%）`。
- 按原文的 0 至 6 位小数四舍五入，包含等号写法。比如 `1/32 = 3.13%` 通过，`1/32 = 3.130%` 应改成 `3.125%`。要判断严格相等或大小关系，请用[精确比较](report.md#中文)。
- 中文表头按顺序用“指标、数量、总数、占比”，各列也可用“项目、分子或次数、分母、比例或百分比”。表头下每列至少三个短横线。可直接参考[示例](weekly.md)。不支持单元格内的公式、嵌套 Markdown 和转义竖线。
- 扫描按原文逐行处理，代码示例和注释也在范围内。孤立的百分号、未配对百分比、数据无效或没有结果时返回 2，即使其他行有错误也优先报未完成。参数错误返回 1。加 `--json` 查看逐项记录。文本中没有百分号的说法可能漏掉，正文含义、遗漏项和数据来源仍需另查。
- 支持文件、直接传入的文本或管道输入。每份文件限 65,536 个 UTF-8 字节，每次最多 100 项。加 `--lean --json` 后每次最多 10 项，Lean 复核舍入区间。网页只做本地整数运算。

### 交付前检查证据和遗漏

点击“上期查漏”试用。在“我的报告”下还可以打开或粘贴上期报告，定位本期正文和导出表同时遗漏的指标。[用示例复现漏报](gaps/README.md#中文)。

- 加 `--require-evidence` 后，即使原文中的分数算对了也须另交证据。每个百分比都要有名称。
- 加 `--baseline previous.md` 后，要求本期保留上期报告中识别到的全部百分比指标名。名称须唯一，可新增指标和更新数值。旧数字不会用作新证据。
- 用 `--json` 查看 `gaps` 和可选的空白 CSV `template`。先补好来源和遗漏项，再重新验算。解析错误可能中断清单。数量为零请写 0，空白代表未提供。
- [智能体接入说明](mcp.md#中文)包含对应参数。MCP 只返回缺项原因和位置，省略原文、模板和指标名称。

### 从逐条记录核算百分比

每行代表一个样本时，在“我的报告”中勾选“从逐条记录计算比例”，选择编号列和结果列。也可以用以下命令核对[订单明细](records/orders.csv)。

```sh
node bin/falsify-skill.mjs --scan "退款率：40%" --evidence docs/records/orders.csv --records --id ID --outcome refunded
```

每笔订单都计入分母，第 3 和第 5 行还计入分子。编号重复或结果无法识别时会暂停核验。[分组、取值和上限](records/README.md#中文) · [用 MCP 核对](mcp.md#中文)。下文的三列表格用于已汇总的计数。

### 核对只有百分比的报告

在“我的报告”里分别粘贴下面两段，也可以把它们保存成 `report.md` 和 `counts.csv`，运行 `node bin/falsify-skill.mjs --scan --file report.md --evidence counts.csv`。

```md
- **注册率**：35%
- 激活率：60/150（40%）
```

```csv
指标,数量,总数
激活率,60,150
注册率,7,20
```

- 每行一个“指标名：百分比”，也可保留分数。支持中英文冒号、列表符号、加粗的名称和末尾句号。Markdown 表格可用“指标、占比”两列或上述四列，均需要分隔行。有独立计数时，所有百分比都必须有名称。漏项、重名、多余项或混入无名称的表达式都会报未完成。
- 指标名用 1 至 48 个字符，以英文字母或汉字（U+3400 至 U+9FFF）开头，其余还可用数字、空格、下划线和短横线。去掉首尾空白后，名称区分大小写，内部空格也须一致。顺序不限。
- 可从 Excel 连表头粘贴三列，或打开 UTF-8 的 CSV、TSV 文件。只保留“指标（或项目）、数量（或分子、次数）、总数（或分母）”三列，顺序不限。也支持英文表头 `metric,count,total`。每条记录一行，可用双引号包住字段，CSV 中带千位逗号的数字要写成 `"1,234"`。不支持公式、额外列、字段内的双引号、换行或直接打开工作簿。空行也计入行号。仅含分隔符的行会被视为空单元格，核对暂停。
- 也可用纯文本，每行一条“注册率 7/20”，数字不加千位逗号。三种计数格式同样适用于 `--check`，其[标记名称](cases/README.md#中文)仍使用原来的英文标识符规则。
- 原文只有百分比时，JSON 中的 `kind` 为 `source`。查看 `line`、`percent`、`expectedPercent`、`evidence.expected` 和 `evidence.evidenceLine`。没有独立计数就标为未核验。原文有分子分母时会核对这两个整数，样本量不同也会提示。
- 默认按计数表逐行核对，也可按下方说明重算合计。[六个院系的录取率案例](admissions/README.md#中文说明)演示了如何独立复核。写作智能体也可以[通过 MCP 核对](mcp.md#中文)。

### 从分组明细重算合计

在页面中选“重算合计”试用，也可以在自己的报告下填写“合计指标名”。命令行用 `--pool 合计` 指定名称。以下示例按六个院系的计数核对总体录取率，文件里无需预先填好合计行。

```sh
node bin/falsify-skill.mjs --scan "overall: 38.8%" --evidence docs/admissions/departments.csv --pool overall
```

- 只合并互不重叠、覆盖完整且口径一致的组。程序将合计名以外的每一行当作分组。请先排除小计和无关指标，核对合计名称及大小写。如果分组与合计名称仅大小写、空格、下划线或短横线不同，工具会暂停核验，避免重复计数。程序无法自行确认重叠、遗漏、分组数据真伪或错标的合计行。
- 报告可只写合计，或同时列出合计和全部分组。至少两组，计数文件连同可选的合计最多 100 行记录。启用 Lean 时最多 10 组，报告也最多 10 项。
- `evidence.expected` 是分子、分母分别求和得到的原始计数，`evidence.pool.parts` 列出分组和行号。若来源已提供合计，则 `evidence.pool.match` 核对它与求和结果是否完全相同。若报告也写了计数，`evidence.match` 另行核对。即便比例相同，样本量不符也会判为错误。
- 加 `--lean --json` 后，合计行的 `evidence.proof.source` 会核验两列加总、可选的来源合计和舍入区间。证明中的 `verdict` 只指百分比。判断报告能否通过，请看最外层 `status`。
