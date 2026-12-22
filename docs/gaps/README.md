# Which metric disappeared from both files?

[中文](#中文) · [Offline editor](../scan.html) · [MCP](../mcp.md#catch-missing-metrics) · [Prompt for a writing agent](../../templates/report-review.md)

The [draft](draft.md) and its [export](extract.csv) agree on all three rates. Both omit refunds. The [previous report](previous.md) lists four metrics. This example uses simulated weekly figures.

## Try it locally

Open the offline editor and select **English → Missing metric**. Choose **Check current files only** to see three passes, then **Compare with last week** to reveal the omission. Select **Previous report · Line 5** to see last week's figure. Choose **Complete with sample data** to check all four current rates.

For a different example, select **Missing evidence** and use the line links. Two rates lack counts and the export contains an extra metric. Copy the blank CSV or select **Complete with sample data** to try the reviewed example.

![Missing source rows and unused metrics with a blank CSV](../../assets/gaps-en.png)

To try the same checks with files, choose **My report**. Open the draft and its export. All three rates pass. Expand **Check for missing metrics** and open or paste the previous report. Select **Previous report · Line 5**. Restore refunds using the [current export](complete.csv) and [reviewed report](reviewed.md). The old rate was 9%. This week one out of 20 orders was refunded, or 5%.

Run these commands from the repository root with Node.js 16+.

```sh
node bin/falsify-skill.mjs --scan --require-evidence --file docs/gaps/draft.md --evidence docs/gaps/extract.csv
node bin/falsify-skill.mjs --scan --require-evidence --file docs/gaps/draft.md --evidence docs/gaps/extract.csv --baseline docs/gaps/previous.md
node bin/falsify-skill.mjs --scan --require-evidence --file docs/gaps/reviewed.md --evidence docs/gaps/partial.csv --baseline docs/gaps/previous.md
node bin/falsify-skill.mjs --scan --require-evidence --file docs/gaps/reviewed.md --evidence docs/gaps/complete.csv --baseline docs/gaps/previous.md
```

| Step | Exit | What happened |
|---|---:|---|
| Compare current files | 0 | The same three metrics are present and correct in both files. |
| Check the previous report too | 2 | `refunds` is missing from both current files. |
| Try a [partially filled export](partial.csv) | 2 | Missing numerator, denominator and both counts on three separate rows. |
| Check the complete pair | 0 | The four current percentages have matching counts. |

## Use the checklist in a reporting job

- **Require source counts** with `--require-evidence`. Without this option, `signup: 7/20 (35%)` can pass arithmetic alone. The flag keeps the check incomplete if the job omits the export. Adding an export already triggers name and count matching. The scanner cannot establish whether the source was collected independently.
- **Check for missing names** with `--baseline previous.md`. Supply an approved report with up to 100 uniquely named percentages in the [supported syntax](../scan.md#supply-independent-counts-when-available). Matching is exact and case-sensitive. New metrics are welcome. Only names are required again. The old counts and rates are never copied or used to verify current values. A previous report is optional and does not turn on the source requirement. Even a total-only report must cover the names you chose to require.
- **Inspect** `--json`. If `gaps` is present, `results` is empty and the check is incomplete. Read `line`, `evidenceLine` and `baselineLine` as one-based positions in the current report, export and reference respectively. A missing metric may have both a reference line and a current source line. `firstLine` on a duplicate report name points to its first use. Malformed or unreadable inputs can stop the check early. Resolve those errors before assuming the list is complete.
- **Fill only verified values**. The optional local `template` has blank cells for absent count rows. Fill them from a current source, check the spelling and merge with existing rows under a single header. For zero events, enter `0` explicitly. Missing cells in existing rows get line links. Ambiguous names, malformed claims, raw records and pooling do not get a count template. MCP omits the template and metric names.
- **Rerun** after fixing gaps. Use the overall status. A complete pair can still have a wrong percentage. Only exit 0 clears the recognized calculations. Each input is limited to 65,536 UTF-8 bytes. Optional Lean proofs check arithmetic after coverage checks succeed.

## How much can the reference catch?

We kept the [Berkeley admissions total](../admissions/README.md) fixed and independently included or omitted each of six departments in the report and export. This gives 64 × 64 pairs. Run `python tests/gaps-admissions.py` for three checks on each pair. The reference is the complete six-department report, including the total.

| Check | Pass | Fail | Incomplete |
|---|---:|---:|---:|
| Match current files | 64 | 0 | 4,032 |
| Recompute the total | 2 | 112 | 3,982 |
| Require all reference names | 1 | 0 | 4,095 |

The first row includes 63 passes where both files lost the same departments. Pooling accepts a summary alone or the full report when the export is complete. The last row requires every department in both files. These are controlled omissions from one dataset. They measure coverage under these rules. Missing names in all three inputs remain invisible.

## 中文

[本期草稿](draft.md)与[导出表](extract.csv)的三项比例全部一致，但两边都漏了退款率。[上期报告](previous.md)还保留着这一项。示例周报使用模拟数据。

### 在离线页里试用

点“上期查漏”，再点“仅核对本期”，三项全部通过。点“再对照上期”，就能发现两份材料一起漏掉的退款率。点“上期报告 · 第 5 行”查看上期数值。点“用模拟数据补齐示例”后，本期四项全部通过。

另一个示例是“补齐证据”。报告里的激活率、退款率缺少对应计数，表中的留存率也没有写进报告。点击行号可回到相应位置，点“复制”取得空白 CSV。点击“用模拟数据补齐示例”后四项都能通过。

![一次列出三处差异，并为两条缺失计数生成空白模板](../../assets/gaps-zh.png)

要用文件复现两边同时漏报的情况，选“我的报告”，打开草稿和导出表。三项都能通过。展开“对照上期报告查漏”，打开或粘贴上期报告，点“上期报告 · 第 5 行”。上期退款率为 9%。在本期[完整导出表](complete.csv)中，20 笔订单里退款 1 笔，正确比例为 5%。换成[修订稿](reviewed.md)和完整表再核对。

在项目目录用 Node.js 16+ 运行上方四条命令。第一条返回 0，三项都对得上。第二条加上参照报告，发现漏掉退款率，返回 2。第三条使用[部分填好的表格](partial.csv)，分别指出缺分子、缺分母、两者都缺，返回 2。最后一条使用完整材料，四项都通过，返回 0。

### 放进报告交付流程

- 加 `--require-evidence` 后，报告已经写出分数也要提供独立来源。即使调用方忘记传入导出表，也无法只靠算术正确通过。工具无法证明来源是否真正独立。
- 用 `--baseline previous.md` 提取上期已核准的指标名。按[支持的写法](../scan.md#核对只有百分比的报告)准备最多 100 项，名称唯一且区分大小写。允许新增指标、更新数值。上期数据不参与本期验算，参照报告也不会自动开启独立证据要求。若本期只报合计，应使用只要求合计的参照报告。
- 用 `--json` 查看 `gaps`。出现清单时，`results` 为空，尚未验算。`line`、`evidenceLine`、`baselineLine` 分别指向本期报告、来源和上期报告，行号从 1 开始。重复指标的 `firstLine` 指向首次出现的报告行。文件损坏或格式错误时，可能先停在解析阶段。
- 本地的 `template` 只生成缺少的计数行，不填入猜测值。先核对名称，再从本期来源取数，按表头合并到已有记录中。事件数为零时须填写 0。已有行缺数会标出位置。名称有歧义、表达式格式无效、逐条记录和重算合计模式下不生成模板。MCP 省略模板和指标名称。
- 补齐材料后重跑，百分比仍有可能算错。以最外层状态为准，只有退出码 0 才表示识别项全部通过。每份输入限 65,536 个 UTF-8 字节。可选 Lean 只复核计数后的算术。

### 穷举结果

保留[伯克利六院系](../admissions/README.md#中文说明)原始总计，对报告与表格中的每个院系分别选择保留或删除。运行 `python tests/gaps-admissions.py` 可对 4,096 对输入执行三种检查。

仅对照本期两份材料时有 64 对通过，其中 63 对同时漏掉相同的院系。重算合计时有两对通过，分别是完整来源搭配仅报合计和完整报告。要求保留全部上期指标后，只有两份材料都完整的那一对通过。实验衡量这一份数据上的受控删行情况。三份材料都漏掉的指标仍然无法识别。
