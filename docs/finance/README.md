# Which number was the base?

[中文](#中文) · [Offline calculator](../change.html) · [Sample predictions](draft.txt) · [Corrections](revised.txt) · [84 source records](changes.json)

For a sentence such as “Sales increased by 20% from $100.0 million in 2020 to $120.0 million in 2021,” use [the financial reviewer](sentences.md). It checks the range allowed by the displayed precision. The calculator below uses the exact values you enter.

Tax fees went **from 28,000 to 11,000**. The example prediction says **+154.55%**. The calculation uses the earlier value as its base.

| Direction | Calculation | Relative change |
|---|---|---:|
| 2018 to 2019 | (11,000 − 28,000) / 28,000 | **−60.71%** |
| 2019 to 2018 | (28,000 − 11,000) / 11,000 | +154.55% |

Save [change.html](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/change.html) and open it locally. Select **English**, then **Swap periods**. The claim now matches. Check the column dates, swap back and select **Correct claim**. The tool never chooses the direction for you. It runs offline and shares its arithmetic with the CLI.

With Node.js 16+ run these from the preview checkout. The first two commands exit 1. The revision exits 0.

```sh
node bin/falsify-skill.mjs --change "28,000 -> 11,000 = 154.55%"
node bin/falsify-skill.mjs --change --file docs/finance/draft.txt
node bin/falsify-skill.mjs --change --json --file docs/finance/revised.txt
```

Use `old -> new = claim%` or `name: old → new = claim%`. A name is optional and follows the [scanner's metric rules](../scan.md#supply-independent-counts-when-available). The base must be positive and the new value nonnegative. Use the same units, with a percent sign on both inputs for rates. For example, `3.75% -> 4.00% = 6.67%` also reports a difference of **0.25 percentage points**. Use plain amounts without currency symbols. Numeric input alone cannot detect a change of currency, measurement unit or time period.

- Use up to 30 integer digits per value, optional comma grouping and up to 12 decimal places. The claim can have a leading sign, up to 44 integer digits without commas and up to 12 decimal places. Exact integer arithmetic rounds once to the claim's precision, ties away from zero. This allows declines and increases above 100%.
- Every nonblank line must be a complete expression. Send one to 100 lines as an argument, on stdin or via `--file` (UTF-8, 65,536 bytes). Exit 0 means all match, 1 means a mismatch, 2 means incomplete, including a zero base or an unsupported line. Invalid flags exit 1 on stderr. Inspect individual rows even when incomplete.
- In JSON, `expected` includes the percent sign. `points` is the exact difference between two rates in percentage points. `reversed: true` means a failed claim matches the reverse calculation at the same precision. Rounding can make this coincidence possible. The command checks supplied figures only. It does not import statements, interpret prose or accept `--lean` or `--evidence`. Use [`--scan`](../scan.md) for shares of a total.

## What did the example predictions get wrong?

The [TAT-QA authors](https://aclanthology.org/2021.acl-long.254/) provide an [example prediction file for the development set](https://github.com/NExTplusplus/TAT-QA/blob/870accc41953dcde885aabeb963d94aabdc0fbc3/docs/index.html). Its model is unspecified. This replay checks arithmetic given annotated operands. It does not measure automatic table understanding, the effect of an agent skill, or an official benchmark score.

| Selection or result | Count |
|---|---:|
| Questions in 278 development tables | 1,668 |
| Table arithmetic questions with a percent answer | 193 |
| Selected relative changes | 84 |
| No matching ordered pair in one row | 5 |
| Multiple ordered pairs | 1 |
| Unique pair but prediction scale differs | 3 |
| Checked | 75 |
| Matched | 48 |
| Mismatched | 27 |
| Of the 27 mismatches, matched in reverse | 21 |

The samples on the page come from table 82 question 5, table 70 question 6 and table 3 question 5, in that order. All table, row and column positions are one-based, counting header rows. These three examples show failures. The replay retains every selected question, including the nine unchecked ones.

### Reproduce

```sh
npm run eval:finance
node tests/replay-finance.mjs --details
node tests/replay-finance.mjs --source tatqa_dataset_dev.json sample_prediction.json
python tests/change-oracle.py
```

The first two commands use the bundled [snapshot](changes.json). The third checks both original SHA-256 digests, joins every question ID to exactly one prediction, rebuilds the selection and compares it with the snapshot. Save these two raw files without changing line endings. The last command cross-checks 800 generated CLI cases against Python Decimal and exercises two incomplete reports.

| Original | SHA-256 |
|---|---|
| [dataset_raw/tatqa_dataset_dev.json](https://raw.githubusercontent.com/NExTplusplus/TAT-QA/870accc41953dcde885aabeb963d94aabdc0fbc3/dataset_raw/tatqa_dataset_dev.json) | `8da095a819af6db3c14877c6df2d4d29960e41d1a63dd1fa853507bd2a616af5` |
| [sample_prediction.json](https://raw.githubusercontent.com/NExTplusplus/TAT-QA/870accc41953dcde885aabeb963d94aabdc0fbc3/sample_prediction.json) | `ea7a467d35ea5912fa3068e3eb180c238ea8ba3ca9bcbb29f6a853f174f0d7b6` |

1. Select `arithmetic`, `table`, `percent` questions whose annotated derivation, stripped of whitespace, exactly fits `(A-B)/B`. Both operands are unsigned decimal numbers with optional thousands separators. B must be positive. The other 109 questions include different operations and unsupported notation. Some comparisons use values from the same date.
2. Locate A and B in distinct columns of the same row. Remove only whitespace, commas, dollar and percent signs for matching. Keep trailing zeros and accounting parentheses. The annotation supplies the operands and direction. A unique numeric match alone cannot certify the meaning of the columns.
3. Skip missing or ambiguous pairs first, then skip predictions outside the percent scale. One unlocated item also has a different scale. The snapshot keeps the original cells, prediction and reference. The checker receives only the two selected cell values stripped of dollar signs and whitespace, and the prediction formatted as a percentage.
4. JSON numbers do not specify display precision. Use a minimum of two places and remove floating point noise within `1e-12` of a two-place value. Preserve additional significant digits such as `0.021`. The corrected result at that precision is `6.667%`, while the dataset's two-place reference is `6.67%`. Check against references only after generating verdicts. The [replay](../../tests/replay-finance.mjs) verifies all 84 annotated calculations at two places and checks each of the 75 decisions against its reference.

### Attribution

Fengbin Zhu, Wenqiang Lei, Youcheng Huang, Chao Wang, Shuo Zhang, Jiancheng Lv, Fuli Feng and Tat-Seng Chua (2021). [TAT-QA, a question answering benchmark on a hybrid of tabular and textual content in finance](https://aclanthology.org/2021.acl-long.254/). [Pinned dataset and sample predictions](https://github.com/NExTplusplus/TAT-QA/tree/870accc41953dcde885aabeb963d94aabdc0fbc3). The [dataset license](https://github.com/NExTplusplus/TAT-QA/blob/870accc41953dcde885aabeb963d94aabdc0fbc3/README.md#license) is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The snapshot selects and joins questions, cell excerpts and predictions, adds coordinates and omits unrelated content. The text files and offline examples adapt three items into equations and provide recalculated values. The dataset retains its own license.

## 中文

核对财报原句时，请看[财报金额核对](sentences.md#中文)。它会考虑两期金额的舍入范围。下面的计算器直接按输入值复算。

税务服务费从 2018 年的 28,000 降到 2019 年的 11,000，相对变化为 **−60.71%**。示例预测的 **154.55%** 恰好是反向计算的结果。把[离线核对页](../change.html)保存到本机，打开后交换两期，看看为什么原数字会通过。对照原表确认年份后，再交换回来并点“修正声明”。

在预览版项目根目录运行下面三条命令。第一条会提示反向计算吻合，第二条会算出相对增长 **6.67%** 和 **0.25 个百分点**的差额。第三条回放全部 84 道入选题。

```sh
node bin/falsify-skill.mjs --change "税费：28,000 -> 11,000 = 154.55%"
node bin/falsify-skill.mjs --change "贴现率：3.75% -> 4.00% = 6.67%"
npm run eval:finance
```

- 每行写一条完整算式，名称可省略。旧值必须大于零，新值不能为负。两期单位相同，比率要同时带 %。数值最多 30 位整数，可用英文逗号分隔千位。声明可带正负号，最多 44 位整数，不加千位符。三项各支持最多 12 位小数。用整数精确计算，按声明的小数位数舍入，正负数遇到一半都向远离零的方向取整。
- 可以用 `--file` 读取[示例原稿](draft.txt)和[修订稿](revised.txt)，或从标准输入读取。上限为 100 条、65,536 字节，使用 UTF-8。全对返回 0，数值不符返回 1，含未核验项返回 2。加 `--json` 查看每行结果。反向吻合只是一条核查线索。仍需人工确认原表、单位和期间顺序。`--change` 不接收 `--lean` 或 `--evidence`。
- TAT-QA 开发集有 1,668 题，其中 193 题要求用表格做百分比算术。按标注算式完整匹配 `(A-B)/B` 选出 84 道，另有 109 题不符合这套写法。先按标注的两个数在同一行不同列定位。5 道找不到，1 道匹配不唯一，剩下 78 道中有 3 道预测单位不符。实际核验 75 道，48 道吻合，27 道不符，其中 21 道反向计算吻合。
- 官方示例预测未注明模型。评测依赖标注提供的操作数和方向，无法据此推断工具能自动读懂整份财报或提高模型准确率。回放使用至少两位小数，只清理与两位小数值相差不超过 `1e-12` 的浮点尾差，保留 `0.021` 这样的预测。原始文件、重建命令和署名见[复现步骤](#reproduce)与[许可说明](#attribution)。样本摘编自 Zhu 等人（2021）的 TAT-QA，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
