# Check a two-period report

[中文](#中文) · [Offline reviewer](../review.html) · [Refunds](refunds-en.txt) · [Requests](requests.txt) · [Signups](signups.txt)

> Last week, we processed 1,000 orders and issued 10 refunds. This week, we processed 800 orders and issued 8 refunds. The refund rate fell by 20%. This proves product quality improved.

The number of refunds fell **20%**. The refund rate stayed at **1%** because both the count and the total fell together. A reviewer would still need refund reasons, the mix of orders and a comparison group to assess product quality.

| Period | Refunded | Orders | Refund rate |
|---|---:|---:|---:|
| Last week | 10 | 1,000 | 1% |
| This week | 8 | 800 | 1% |

Save [review.html](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/review.html) as a local file and open it. Choose **English**. Select a line number to highlight its source. Under **My report**, paste a short report with one metric and two periods. Editing recalculates locally. The weekly examples are synthetic. Choose **Financials** for a [real annual comparison](../finance/sentences.md) and enter more precise figures from the original table. Edited texts stay in memory while the page is open. The copy button includes excerpts. Read them before sharing.

## Use from a checkout

With Node.js 16+ on the preview branch, run the following commands.

```sh
node bin/falsify-skill.mjs --review --file docs/review/refunds-en.txt
node bin/falsify-skill.mjs --review --file docs/review/requests.txt
node bin/falsify-skill.mjs --review --json --file docs/review/signups.txt
```

The first exits **2**. The rate claim fails and the inference remains unchecked. Remove the last sentence to see exit **1**. The second report exits **0**. The third exits **1** because going from 4% to 6% adds two percentage points and increases the rate by 50%. The number of signups rose by 80%.

Pass a quoted argument, a local UTF-8 file or stdin. Limit input to 65,536 bytes, 100 nonempty clauses and 512 characters per recognized passage. Use one event and one population in both periods. Write out both counts as whole numbers up to 30 digits. English comma grouping is accepted. Display changes with up to six decimal places. A zero base leaves a relative change unchecked. A point difference can still be computed.

| What to write | Example |
|---|---|
| Period | Yesterday and today, last week and this week, last month and this month |
| Orders and refunds | Last week we had 500 orders and 20 refunds. This week 15 of 500 orders were refunded. |
| Requests and failures | Last week 5 of 100 requests failed. This week 4 of 200 requests failed. |
| Visitors and signups | Last week 20 of 500 visitors registered. This week 36 of 600 visitors registered. |
| Relative change | The failure rate dropped by 60%. |
| Percentage points | The failure rate fell by 3 percentage points. |
| Event count | Failures dropped by 20%. We had 1 fewer failure this week. |
| Total | Requests rose by 100%. We had 100 more requests. |

In the [requests example](requests.txt), requests fell 50% while failures fell 25%. Because the total shrank faster, the failure rate **rose from 2% to 3%**. That is an increase of 1 percentage point, or 50% relative to the earlier rate.

### Fractions in words

> Last week 10 of 100 requests failed. This week 8 of 80 requests failed. The failure rate fell by a fifth.

The last sentence fails. The failure rate stayed at 10%. Both “Failures fell by a fifth” and “Requests fell by a fifth” pass.

Use “fell by” or “rose by” with **a fifth**, **a quarter** or **half** for an event count, total or rate. The reviewer also accepts “one fifth”, “one quarter” and “one half”, with a space or hyphen. It leaves “fell to a fifth”, “fell by about a fifth” and ranges unchecked.

These fractions require **exact equality**. A drop from 500 to 402 is 19.6%. “Fell by 20%” passes at whole-percent precision. “Fell by a fifth” fails. For a checked fraction, the JSON field `fraction` gives the signed ratio (for example, `-1/5`) and `claimed` gives its percentage. The calculated `expected` value displays up to eight decimal places. Rounding the display cannot change the verdict.

These are examples of the supported wording. The [extractor](../../bin/review-extract.mjs) uses explicit patterns. It can miss paraphrases, reports with multiple subjects, missing repeated nouns, qualifications and comparisons spread across several sentences. It cannot check a count against a ledger, verify that the populations are comparable, assess statistical significance or prove causality. Some inference words trigger a reminder to check evidence. Other unsupported text can make the entire comparison ambiguous. A pass concerns only arithmetic under the reading shown. Inspect the highlighted text before accepting it.

Use [`--scan`](../scan.md) to check percentages against separate counts or individual records. Use [`--change`](../finance/README.md) to test a single pair of values. This reviewer does not take `--lean` or `--evidence`. The skill, MCP configuration and existing commands do not need to change.

## Results and limits for counts and rates

- `sources` gives normalized event counts, totals, period names and displayed rates. `checks` stores one result for each claim, unrecognized passage or inference. Both contain original quotes, one-based line numbers and zero-based, end-exclusive UTF-16 offsets into the decoded text after removing a leading BOM. JSON includes source excerpts.
- The page shows any recognized period even if the other one is missing. If a short parallel phrase relies on the preceding metric, `inherited: true` marks it for review. Check the original nouns, units and collection methods. Explicitly conflicting bases such as orders received and orders completed can block the comparison.
- `total` and `total-absolute` compare the overall population in percent and units respectively. A total claim adds `comparison.total` to the summary. `count` is relative change in event count. `absolute` is change in event count in units. `rate` is relative change in the event rate. `points` is the percentage-point difference. Unchanged claims compare exact values. When a mismatch matches the other figures, `matchesCount` or `matchesTotal` suggests what to double-check.
- If the two rates are a/b and c/d, the relative change in percent is 100 × (cb − ad) / ad. The point difference is 100 × (cb − ad) / bd. [Integer arithmetic](../../bin/percent-math.mjs) rounds once to the claimed precision, ties away from zero. Direction is checked before rounding. Summaries use up to two decimal places for changes and six for rates. When a claim requires rounding, `beforeRounding` shows extra precision up to eight places. An approximation carries `≈`. The decision always uses the exact counts.
- `pass` exits 0. `fail` exits 1. `incomplete` exits 2 even when an individual check failed. Inspect `summary.failed` and `checks` before publishing. Invalid options exit 1 on stderr. A suggested revision only describes supplied numbers. It does not change the input.

## Coverage

Four independently written collections contain 150 synthetic reports in English and Chinese. The examples use one numeric claim each. A checked claim has a numeric verdict even if another sentence still needs evidence. These small, balanced tests measure supported wording. They do not estimate accuracy on real reports.

### First runs on unseen text

For C and D, each author saved the texts and labels separately from the code. We recorded a commit before opening each collection and ran the earlier preview on the same texts for comparison. The table uses the rounding rule documented above. The original label discrepancy in C is detailed below.

| Collection and version | Correct claims accepted | Errors flagged | Ambiguous deferred | Numeric claims checked |
|---|---:|---:|---:|---:|
| [A](holdout.json) · [first version](https://github.com/263311487-ux/falsify/tree/9733e6202815dacabea3a2c44689cda9c9a4fc79) | 3/12 | 5/12 | 12/12 | 8/24 |
| [B](blind.json) · [previous preview](https://github.com/263311487-ux/falsify/tree/27e025c6013d6d45f18e3d773653cf5972c9b323) | 3/12 | 6/12 | 12/12 | 9/24 |
| [C](round-c.json) · previous preview | 4/17 | 4/15 | 16/16 | 8/32 |
| C · [first run after A and B](https://github.com/263311487-ux/falsify/tree/670dfb27b75f6ae315628a467f770ce575802369) | 9/17 | 5/15 | 16/16 | 14/32 |
| [D](round-d.json) · previous preview | 5/10 | 7/10 | 10/10 | 12/20 |
| D · [first run after C](https://github.com/263311487-ux/falsify/tree/dc5d18ce0bdc1d09e490c2a47076b8df59c91f82) | 8/10 | 9/10 | 10/10 | 17/20 |

On D, the three misses were a Chinese description of visitor arrivals, an English absolute decrease in signups and a claim that 17,800 and 17,810 requests were exactly equal. The last one was an unchecked error. The two previews used the same input on each row pair. Comparing different collections mixes changes in both wording and code.

**C40 rounding review.** The original [C file](round-c.json) labels the claim “Our signup rate slipped by 2 percentage points” as incorrect. The rates were 150/2,000 = 7.5% and 180/3,000 = 6%. The difference is −1.5 points. This rounds to −2 at the stated precision. A second reviewer independently checked all 48 labels and found this one discrepancy. The first run agreed with 13 of the original 32 answerable labels, disagreed with C40 and deferred 18. The [correction](errata.json) keeps the source intact. The replay reports both counts. Writing “2.0 percentage points” would fail.

### Regression checks

After inspecting each collection, we extended the grammar and added counterexamples. The current replay agrees with 99 of the 100 original answerable labels and all 100 after the C40 correction. All 50 ambiguous claims remain unchecked. Four A reports also contain interpretations that remain unchecked even though the numeric claim has a verdict. These are now public regression sets. Use new texts for the next blind estimate.

```sh
npm run eval:review
node tests/replay-review.mjs --details
python tests/review-oracle.py
```

The [replay](../../tests/replay-review.mjs) verifies each collection's SHA-256 after normalizing CRLF to LF. Only text goes into the reviewer. A single checked numeric claim is scored by its verdict. The independent [Python cross-check](../../tests/review-oracle.py) uses exact fractions for 344 claims across 86 additional generated reports. No model API is called.

## 中文

> 上周处理了 1000 笔订单，退款 10 笔。本周处理了 800 笔订单，退款 8 笔。退款率下降了 20%，说明产品质量显著改善。

两期的退款率分别是 **10/1000 = 1%** 和 **8/800 = 1%**。下降 20% 的是退款笔数。仅凭这两期数据无法认定产品质量改善，还需核对退款原因、订单构成和同期对照。

保存[离线核对页](../review.html)后用浏览器打开。选“我的报告”并粘贴文字，点击行号可选中证据或原话。周报示例为模拟数据。“财报金额”提供[实际年报原句与原表](../finance/sentences.md#中文)，可以补入两期表格金额复核。文字只在本机处理，复制摘要会带上原文片段。使用预览版源码时也可以运行下面的命令。

```sh
node bin/falsify-skill.mjs --review --file docs/review/refunds.txt
node bin/falsify-skill.mjs --review "上周有100笔订单，退款4笔。本周有200笔订单，退款8笔。退款率持平。"
node bin/falsify-skill.mjs --review --json --file docs/review/signups.txt
```

第一条会同时发现数字不符和推断缺证据，返回 2。第二条吻合，返回 0。第三条发现注册率从 4% 变为 6%，增加 **2 个百分点**，相对增长 **50%**，返回 1。

> 上周 100 次请求，失败 10 次。本周 80 次请求，失败 8 次。失败率下降了五分之一。

最后一句会判为不符。两期失败率都是 10%，下降五分之一的是失败次数和请求量。事件数、总量和比率都可以写成“下降了”或“上升了”加**五分之一、四分之一、一半**。“降到五分之一”“下降了约五分之一”和区间说法保留为未核验。

文字分数要求精确相等。比如从 500 降到 402，实际下降 19.6%，写成“下降了 20%”按整数精度核对会通过，写成“下降了五分之一”就会判为不符。核验结果中的 `fraction` 记录带方向的分数（例如 `-1/5`），`claimed` 是对应的百分比。`expected` 最多显示八位小数，显示精度不影响分数判定。

- 每次核对一组订单与退款、请求与失败、访客与注册。写明昨天和今天、上周和本周，或上月和本月的总数与事件数。建议两期都写出指标名称。只认出一期时也能查看计数。少数紧邻的省略句会承接前文指标，页面会提醒核对。收到订单和完成订单等明确冲突的口径会阻止比较。计数用不超过 30 位的非负整数，比例声明最多六位小数。支持 UTF-8 文件、标准输入和引号内的文字，最多 65,536 字节、100 个分句，每段匹配最多 512 个 UTF-16 码元。
- 依据未舍入的计数比较总量、事件数、比率和百分点。例如[请求示例](requests.txt)中，请求量减少 50%，失败次数减少 25%，失败率从 2% 增至 3%，上升 1 个百分点，相对增长 50%。方向单独判断，最后按声明精度舍入，遇到一半向远离零的方向取整。基期为零时相对变化无法定义。需要舍入时额外显示最多八位小数，`≈` 表示近似。原文位置、判定和未核验原因见 `sources` 与 `checks`。含任何未核验项时，整份报告返回 2，请同时查看 `summary.failed`。
- 仅核对已识别文字的内部算术。规则会漏掉省略、限定条件、多个指标或不熟悉的句式。推断提示依赖特定词语。工具无法查明原始计数真伪、两期人群是否一致、统计显著性或因果关系。需要外部记录时用 [`--scan`](../scan.md#中文)。
- 四组模拟报告共 150 份。C 组首次盲测在 32 条明确结论中核出 14 条，按原标签有 13 条一致、1 条冲突。独立复算确认 C40 的注册率由 7.5% 降至 6%，下降 1.5 个百分点。按声明整数精度写成下降 2 个百分点成立。保留了[原标签](round-c.json)与[勘误](errata.json)。
- D 组是看过 C 组后另外封存的 30 份模拟报告。首测判对 20 条明确结论中的 17 条，旧版在同一批文本中判对 12 条。新版识别出 9 条错误和 8 条正确结论，漏掉 1 条错误和 2 条正确结论。另 10 条因证据不足均未下结论。
- 看过漏例后再完善规则，四组回放合计 100 条明确结论中与原标签一致的有 99 条，与勘误后一致的有 100 条。其余 50 条证据不足的均未判断。这里统计的是数字结论，A 组还有 4 份报告因额外的推断未能整份核验。四组均已公开，仅供回归测试，不能代表真实报告的准确率。详见[逐组结果与复现命令](#coverage)。
