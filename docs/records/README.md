# Check a percentage from individual records

[中文](#中文) · [Offline editor](../scan.html) · [MCP](../mcp.md#count-individual-samples) · [Scanner reference](../scan.md)

## Which orders were refunded?

Open the offline editor and choose English. The example reports a 50% refund rate. In the [five orders](orders.csv), only lines 3 and 5 contain a 1. Select either number to inspect that order. **2/5 gives 40%**. Select **Fix sample** to recheck the draft. Only the example text changes.

To use your own data, choose **My report**, enter a named claim such as `Refund rate: 40%`, tick **Calculate rates from individual records**, and paste the rows with their headers. Select the ID and outcome columns. Confirm which value counts as a refund.

Run these examples from the repository root with Node.js 16+. The first exits 1. The second exits 0.

```sh
node bin/falsify-skill.mjs --scan --file docs/records/refunds.md --evidence docs/records/orders.csv --records --id ID --outcome refunded
node bin/falsify-skill.mjs --scan "Refund rate: 40%" --evidence docs/records/orders.csv --records --id ID --outcome refunded
```

## Why keep all 44 answers?

The [practice report](answers.md) uses four runs on the same 11 selected GSM8K questions. Five answers exceeded the range or precision of an [earlier percentage check](../cases/percentages.md). All five have an original correctness label. Dropping them from the denominator would turn **9/44 (20.5%)** into **9/39 (23.1%)**. We put that mistake in the draft on purpose.

```sh
node bin/falsify-skill.mjs --scan --file docs/records/answers.md --evidence docs/records/answers.csv --records --id answer_id --outcome correct --group model --pool overall
```

The four groups pass. Line 9 fails. Replace `23.1%` with `20.5%` in a copy and recheck. For a summary alone, replace `--file docs/records/answers.md` with `"overall: 20.5%"`. In the editor, open both files in **My report**. Use `answer_id`, `correct` and `model` for the three columns and enter `overall` as the total metric name.

[answers.csv](answers.csv) encodes OpenAI's `is_correct` labels from [the saved answers](../cases/percentages.json) as 1 or 0. Each ID uses the source line and model field. The group adds `model_` to that field. Run `node tests/records-sample.mjs` to reconstruct every row and check the draft and correction. Follow the [source replay instructions](../cases/percentages.md#replay) to verify the snapshot against the original JSONL. [Source license](../cases/GSM8K-LICENSE.txt). This selected subset cannot estimate general model accuracy.

## Rules for your own export

- Each row represents one equally weighted sample. Remove totals and subtotals. Use one header row with 2–64 distinct column names. Quote fields containing the separator and header names containing commas or tabs. Double a literal quote inside a quoted field. One physical line per row. Empty lines count towards line numbers. A row of delimiters is data.
- Supply a globally unique ID and a binary outcome. The defaults are `1` and `0`. For text labels use both `--yes refunded --no kept`. Surrounding whitespace is trimmed. Case and leading zeros matter. Headers and configured labels are limited to 128 UTF-16 code units. Extra columns are allowed. Duplicate IDs, repeated headers, malformed rows, missing required cells and unknown outcomes stop the scan. A duplicate gives both line numbers.
- Without a group, report one named percentage. With `--group`, use [valid metric names](../scan.md#supply-independent-counts-when-available) and report every group exactly once. To combine at least two groups, add `--pool overall` and report either the total alone or all groups plus the total. Choose a total name distinct from every group even after ignoring case, spaces, underscores and hyphens.
- Each input is limited to 65,536 UTF-8 bytes. Use up to 2,000 samples, 100 groups and 100 claims. With `--lean`, use at most ten groups and ten claims. Lean checks the resulting sums and rounding. You still need to verify the source, selection, ID meaning, column mapping and coverage.
- Use `--json` for full lists of source lines in `evidence.records.lines` and `positiveLines`, or under each `evidence.pool.parts` entry for the total. Terminal output shows up to eight lines per list and the editor shows up to 50. Treat these lists as sensitive. Anyone with the source can infer individual outcomes. Keep confidential data local.
- A mismatch exits 1, even if an incorrect count pair rounds to the same percentage. Unchecked or invalid data exits 2. A command option error exits 1 and writes to standard error. Only exit 0 means every recognized claim passed.

## 中文

在本机打开[检查页](../scan.html)。示例写着退款率 50%，[五笔订单](orders.csv)中只有第 3、5 行标为已退款，**2/5 应为 40%**。点击行号可以回到对应订单。点击“修正示例”再核对，原文件保持不变。

用自己的数据时，选“我的报告”，写下“退款率：40%”。勾选“从逐条记录计算比例”，粘贴带表头的 CSV 或 TSV，选择唯一编号列、结果列，确认什么值代表退款。也可在项目目录用 Node.js 16+ 运行下面的命令。

```sh
node bin/falsify-skill.mjs --scan "退款率：40%" --evidence docs/records/orders.csv --records --id ID --outcome refunded
```

### 为什么保留全部 44 份回答

[练习报告](answers.md)用了 11 道题，每题四份回答。[上一次百分比核验](../cases/percentages.md#中文)有五份回答超出支持的数值范围或精度，原始数据仍然给它们标了对错。草稿刻意漏掉这五份，把 **9/44（20.5%）** 写成 **9/39（23.1%）**。

```sh
node bin/falsify-skill.mjs --scan --file docs/records/answers.md --evidence docs/records/answers.csv --records --id answer_id --outcome correct --group model --pool overall
```

四组均通过，第 9 行合计有误。在副本中把 23.1% 改成 20.5% 后，五项都能通过。用网页时，在“我的报告”中打开练习报告和[明细表](answers.csv)。勾选逐条记录，三列依次选 `answer_id`、`correct`、`model`，合计名填 `overall`。

每条记录的编号由原文件行号和模型字段构成，组名在原字段前加 `model_`，结果取自 OpenAI 原始的 `is_correct` 标签。运行 `node tests/records-sample.mjs` 可逐行比对[本地快照](../cases/percentages.json)并核验修正结果。[来源和筛选规则](../cases/percentages.md#中文) · [原始许可](../cases/GSM8K-LICENSE.txt)。这批特定样本无法代表模型的整体能力。

### 使用条件

- 每行一个等权样本，去掉合计和小计。仅保留一行表头，2 至 64 列，列名不重复。含分隔符的字段、含逗号或制表符的列名用双引号包裹，内部双引号写两次。不支持跨行字段。空行计入行号，只有分隔符的一行也会受检。
- 编号全表唯一，跨组也不能重复。结果默认取 `1` 和 `0`，可用 `--yes 已退款 --no 已保留` 同时指定两个值。忽略两端空白，区分大小写，保留前导零。表头和指定值最长 128 个 UTF-16 代码单元。允许附加列。重复表头、编号重复、列数不符、必填值缺失或结果未知都会暂停检查。编号重复会给出两处行号。
- 不分组时只写一个带名称的百分比。指定 `--group` 时按[指标名规则](../scan.md#核对只有百分比的报告)逐组核对。至少两组才能用 `--pool`，报告可只写合计，也可列出全部分组和合计。忽略大小写、空格、下划线和短横线后，合计名仍须与每个组名有区别。
- 报告和明细分别限 65,536 个 UTF-8 字节，最多 2,000 条样本、100 组、100 项。启用 `--lean` 时最多 10 组、10 项。Lean 只核验计数后的求和及舍入，原表真伪、样本是否齐全、编号和列的含义仍需人工确认。
- `--json` 中的 `evidence.records.lines` 和 `positiveLines` 分别列出全部样本行和命中行。合计请看 `evidence.pool.parts` 中各组的行号。每份列表终端展示前 8 个，网页展示前 50 个。持有原表的人能据此推断个体结果，请妥善保管。
- 退出码 0 表示识别项通过。即使百分比相同，分子或分母不符也会返回 1。数据无效或未完成返回 2。命令参数有误时返回 1，并给出错误提示。
