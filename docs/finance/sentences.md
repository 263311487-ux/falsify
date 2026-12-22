# Did net sales rise 15.2% or 16.7%?

[中文](#中文) · [Original sentence](sales.txt) · [Development excerpts](sentences.json) · [Training excerpts](annual.json)

**The more precise table supports 15.2%.** The annual report rounds the two amounts to $1.2 billion and $1.4 billion. Using those figures directly gives 16.7%. Rounding each amount to the nearest $100 million leaves room for growth anywhere from 8% to about 26.09%.

Save the [offline reviewer](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/review.html) as `review.html`, open it locally and choose **English → Financials**. The highlighted line numbers select the amounts and percentage in the original sentence. The table fields start with the **Total** row from TAT-QA development table 255.

| Net sales | Fiscal 2018 | Fiscal 2019 | Growth to one decimal place |
|---|---:|---:|---:|
| Text, USD billions | 1.2 | 1.4 | 16.7% from displayed figures, inconclusive |
| Table, USD thousands | 1,200,181 | 1,382,818 | 15.2% across the entire range |

![The text leaves a wide range of possible changes. Entering the two more precise figures confirms 15.2%.](../../assets/finance-review-en.png)

Try changing the second cell to **1,400,000**. It still rounds to $1.4 billion, but the table now gives **16.6%** and conflicts with 15.2%. Switch the scale to **Units** to see why a plausible ratio can come from the wrong amounts. Choose **Restore table amounts** to get the original example back.

## Use your own sentence

Choose **My report**. Paste one sentence with one metric, two years, both positive amounts in the same currency and the direction and percentage of change. Keep any qualifications. For example, `Sales increased by 20% from $100.0 million in 2020 to $120.0 million in 2021.` Changing 20% to 21% produces a mismatch.

When you have a more precise table, locate the same metric, years, currency and units. Enter both cells without currency symbols, preserving trailing zeros. Choose the scale shared by the two columns. Each new interval must be narrower and contained in its corresponding text interval. A different row can still fit. The reviewer cannot verify where the figures came from. Editing the text clears the table. Copying the result can include source excerpts and table values.

The CLI checks the text alone. With Node.js 16+ in this checkout, the original exits 2 and the second command exits 0.

```sh
node bin/falsify-skill.mjs --review --json --file docs/finance/sales.txt
node bin/falsify-skill.mjs --review 'Sales increased by 20% from $100.0 million in 2020 to $120.0 million in 2021.'
```

The [recognizer](../../bin/finance-review.mjs) covers selected English and Chinese sentence patterns up to 512 UTF-16 code units. It accepts years 1900–2099, dollar amounts with optional thousand, million or billion scales, and Chinese amounts in 元 or 美元 with optional 万 or 亿. Amounts support up to 30 integer and 12 decimal digits. The stated percentage supports up to six decimal places. Quarterly figures, multiple percentages, estimates, currency conversions and unfamiliar metric names can be missed. An explicit change amount can block a contradictory comparison. Causes, additional amounts and the truth of the report remain unchecked. No language model or Lean proof is used for this check.

## How a verdict is made

Let the two displayed amounts be A and B, with last displayed units a and b in the same base currency. Each amount may vary by half its unit, including both endpoints. This assumes rounding to nearest. Truncation or other reporting conventions may require different bounds.

- The smallest possible relative change is `100 × ((B − b/2) / (A + a/2) − 1)`.
- The largest is `100 × ((B + b/2) / (A − a/2) − 1)`.

The [arithmetic](../../bin/percent-math.mjs) uses integers and rounds once at the claim's precision, ties away from zero. Direction must hold even if a small change rounds to 0%. In JSON, `finance.expected` uses the displayed values directly. The decision uses the entire interval. `low` and `high` are for display, with `≈` marking approximations. `sources` and `checks` include the original phrases, line numbers and offsets.

| Decision | Meaning | CLI exit |
|---|---|---:|
| `pass` | Every possible change agrees with the direction and percentage. | 0 |
| `fail` | No possible change agrees. | 1 |
| `incomplete` | Some agree, the stated change amount conflicts, or the sentence was not recognized. | 2 |

A recognized but inconclusive comparison has `finance.status = "skipped"` and reason `precision` or `change-conflict`. An unrecognized comparison has no `finance` field.

## What the source texts show

Both samples use English paragraphs from [TAT-QA](#attribution). Only the original text goes to the reviewer. The separate [84 calculations](README.md) use question annotations to locate the operands.

| Sample | Distinct fragments | Comparisons | Recognized | Confirmed | Precision insufficient | Missed | Other fragments left unchecked |
|---|---:|---:|---:|---:|---:|---:|---:|
| Development, current | 18 | 11 | 10 | 5 | 5 | 1 | 7 |
| Training, [first run](https://github.com/263311487-ux/falsify/tree/2582ffc416d2bd0c35c914819035951652d5ebd1) | 83 | 45 | 8 | 4 | 4 | 37 | 38 |
| Training, after inspecting misses | 83 | 45 | 25 | 10 | 15 | 20 | 38 |

Development includes one quantity in dozens. The monetary recognizer misses it. For the second sample we required a single identifiable percentage change in a monetary measure with two positive levels and explicit years. Some comparisons span shorter periods. We froze the first implementation before examining that sample. Independent annotations covered the first 40 fragments before the run and the remaining 43 afterwards without consulting the results. The new rules were then developed on these texts. All counts now serve as regressions. They do not estimate performance on new reports or Chinese prose.

Of the 45 reference comparisons, 17 support a definite match and 28 lack precision. In eight, direct calculation at the displayed amounts differs from the stated change. **None of the references establishes an error.** To test rejection separately, the replay changes the final digit of each of the ten confirmed percentages. It detects all ten synthetic mismatches. Real error detection rates remain unknown.

## Reproduce

```sh
npm run eval:sentences
node tests/replay-annual.mjs --details
python tests/sentence-oracle.py
python tests/table-oracle.py
```

The Python checks use exact fractions for 50 sentence variants and 100 table inputs. To verify provenance, save the original [development](https://raw.githubusercontent.com/NExTplusplus/TAT-QA/870accc41953dcde885aabeb963d94aabdc0fbc3/dataset_raw/tatqa_dataset_dev.json) and [training](https://raw.githubusercontent.com/NExTplusplus/TAT-QA/870accc41953dcde885aabeb963d94aabdc0fbc3/dataset_raw/tatqa_dataset_train.json) files without changing line endings. Each command verifies the pinned SHA-256 in its snapshot and reconstructs every selected fragment and location.

```sh
node tests/replay-sentences.mjs --source tatqa_dataset_dev.json
node tests/replay-annual.mjs --source tatqa_dataset_train.json
```

The [development](../../tests/replay-sentences.mjs) and [training](../../tests/replay-annual.mjs) scripts split paragraphs after a period followed by whitespace. They select fragments with a percentage, two different years in 2000–2099, a form of increase or decrease and two amount-like strings. Exact duplicates retain all locations. This filter misses other wordings and includes lookalikes.

| Split | Tables | Paragraphs | Fragments | Selected | Unique |
|---|---:|---:|---:|---:|---:|
| Development | 278 | 1,356 | 2,768 | 19 | 18 |
| Training | 2,201 | 10,519 | 21,472 | 86 | 83 |

No selected training fragment exactly repeats a selected development fragment. This does not rule out similar templates. The training snapshot stores each first outcome in `initial`. To check it, run the following from the current checkout with Git history. Save the original engine separately so that the current code stays in place. Choose a new filename if the archive already exists.

```sh
git archive --format=zip --output=first-review.zip 2582ffc416d2bd0c35c914819035951652d5ebd1 bin
```

Extract the archive to a fresh directory named `first-review`. Run the following with Node from the project root.

```sh
node --input-type=module -e "import { readFileSync } from 'node:fs'; import { strictEqual } from 'node:assert'; import { reviewReport } from './first-review/bin/review.mjs'; const { rows } = JSON.parse(readFileSync('docs/finance/annual.json')); for (const r of rows) strictEqual(reviewReport(r.text).finance?.status ?? (r.reference ? 'unrecognized' : 'excluded'), r.initial); console.log(rows.length)"
```

## Attribution

Fengbin Zhu, Wenqiang Lei, Youcheng Huang, Chao Wang, Shuo Zhang, Jiancheng Lv, Fuli Feng and Tat-Seng Chua (2021). [TAT-QA](https://aclanthology.org/2021.acl-long.254/), [source revision](https://github.com/NExTplusplus/TAT-QA/tree/870accc41953dcde885aabeb963d94aabdc0fbc3), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We selected and grouped verbatim excerpts, added coordinates, annotations and local review results, and translated and shortened the Chinese example. The English sample preserves the source wording. Table 255, paragraph 3 contains the sentence. Paragraph 7 supplies the scale. Row 7 contains Total, with 2018 in column 4 and 2019 in column 2. Locations count from one and include header rows.

## 中文

**净销售额从 12 亿美元增至 14 亿美元，为什么原文写增长 15.2%？** 直接算得 16.7%。正文只保留到整亿美元，两期真实值各自可能相差半亿美元，增幅可能在 8% 到约 26.09% 之间。只凭正文无法判错。

把[核对页](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/review.html)保存为 `review.html`，打开后选“财报金额”。示例节译自 Zhu 等（2021）TAT-QA 开发集第 255 表第 3 段。第 7 段注明千美元。原表第 7 行的合计数，2018 年在第 4 列，2019 年在第 2 列。用 **1,200,181 和 1,382,818** 复算，增幅约 15.21745%，保留一位小数就是 **15.2%**。

![正文金额精度不足，补入原表两期销售额后可以确认增长 15.2%](../../assets/finance-review-zh.png)

把后一个金额改为 **1,400,000**，按正文精度仍能写作 14 亿美元，但复算得到 **16.6%**，与原文不符。把单位从“千”切到“原单位”，页面会提醒金额超出了正文范围。点“恢复原表金额”可恢复示例。

- 选择“我的报告”，一次粘贴一句。例如“2024年营业收入为100.00万元，2025年为120.00万元，同比增长20％。”改成 21% 会提示不符。请保留原文的限定条件。
- 手动补表时，核对行名、年份、币种和数量单位，保留末尾的零。两个金额都必须比正文更精确，且各自的舍入区间必须完全落在正文范围内。工具无法验证表格来源和财务口径。改正文会清空补表金额，复制结果会包含原文片段和有效的表格输入。
- 每个金额按末位上下各半个单位计算闭区间，假定原文按最近值舍入。所有可能值都支持声明的方向和精度时判为吻合，全部不支持时判为不符，只有部分支持时保留判断。截断、汇率折算和复杂会计调整需独立核查。
- 命令行只检查正文。运行 `node bin/falsify-skill.mjs --review --json --file docs/finance/sales.txt` 会返回 2。返回 0 表示吻合，1 表示不符。只支持部分中英文写法，单句最多 512 个 UTF-16 码元。年度金额须为正数。多项百分比、季度、估计和陌生指标可能无法识别。未验证其他金额和因果解释。
- [开发集](sentences.json)有 18 个片段，11 条比较里识别 10 条，其中 5 条能确认、5 条精度不足，漏掉按打计的数量变化。另 7 条未判断。[训练集](annual.json)有 83 个片段，其中 45 条金额比较，首次识别 8 条、确认 4 条。查看漏例并改进规则后，同一组识别 25 条，确认 10 条，15 条精度不足，漏掉 20 条，另外 38 条均未判断。
- 两组原文里没有能确定的错误。另将 10 条已确认的百分比末位改错，回放检出 10 条。这是人工测试。公开样本均为英文，无法据此估计新财报的检错率或中文识别率。详见[重建步骤](#reproduce)和[来源许可](#attribution)。
