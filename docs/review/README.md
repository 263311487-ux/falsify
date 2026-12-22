# Check a two-period report

[中文](#中文) · [Offline reviewer](../review.html) · [Refunds](refunds-en.txt) · [Requests](requests.txt) · [Signups](signups.txt)

> Last week, we processed 1,000 orders and issued 10 refunds. This week, we processed 800 orders and issued 8 refunds. The refund rate fell by 20%. This proves product quality improved.

The number of refunds fell **20%**. The refund rate stayed at **1%** because both the count and the total fell together. A reviewer would still need refund reasons, the mix of orders and a comparison group to assess product quality.

| Period | Refunded | Orders | Refund rate |
|---|---:|---:|---:|
| Last week | 10 | 1,000 | 1% |
| This week | 8 | 800 | 1% |

Save [review.html](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/review.html) as a local file and open it. Choose **English**. Select a line number to highlight its source. Under **My report**, paste a short report with one metric and two periods. Editing recalculates locally. The examples are synthetic. Edited texts stay in memory while the page is open. The copy button includes excerpts. Read them before sharing.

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

These are examples of the supported wording. The [extractor](../../bin/review-extract.mjs) uses explicit patterns. It can miss paraphrases, reports with multiple subjects, missing repeated nouns, qualifications and comparisons spread across several sentences. It cannot check a count against a ledger, verify that the populations are comparable, assess statistical significance or prove causality. Some inference words trigger a reminder to check evidence. Other unsupported text can make the entire comparison ambiguous. A pass concerns only arithmetic under the reading shown. Inspect the highlighted text before accepting it.

Use [`--scan`](../scan.md) to check percentages against separate counts or individual records. Use [`--change`](../finance/README.md) to test a single pair of values. This reviewer does not take `--lean` or `--evidence`. The skill, MCP configuration and existing commands do not need to change.

## Results and limits

- `sources` gives normalized event counts, totals, period names and displayed rates. `checks` stores one result for each claim, unrecognized passage or inference. Both contain original quotes, one-based line numbers and zero-based, end-exclusive UTF-16 offsets into the decoded text after removing a leading BOM. JSON includes source excerpts.
- `count` is relative change in event count. `absolute` is change in event count in units. `rate` is relative change in the event rate. `points` is the percentage-point difference. Unchanged claims compare exact values. A mismatch that matches the change in count can carry `matchesCount`.
- If the two rates are a/b and c/d, the relative change in percent is 100 × (cb − ad) / ad. The point difference is 100 × (cb − ad) / bd. [Integer arithmetic](../../bin/percent-math.mjs) rounds once to the claimed precision, ties away from zero. Direction is checked before rounding. Summaries use up to two decimal places for changes and six for rates. An approximation carries `≈`.
- `pass` exits 0. `fail` exits 1. `incomplete` exits 2 even when an individual check failed. Inspect `summary.failed` and `checks` before publishing. Invalid options exit 1 on stderr. A suggested revision only describes supplied numbers. It does not change the input.

## Coverage

Two separate collections each contain 36 synthetic English and Chinese reports. Independent agents wrote the reports and labels. Each collection contains 12 correct, 12 incorrect and 12 ambiguous or insufficiently supported numeric claims. These are small engineering tests with deliberately balanced labels. They do not measure accuracy on production reports or the impact of the reasoning skill.

| Collection | Correct claims accepted / 12 | Errors flagged / 12 | Ambiguous held / 12 | Numeric claims checked / 24 |
|---|---:|---:|---:|---:|
| A, [first implementation](https://github.com/263311487-ux/falsify/tree/9733e6202815dacabea3a2c44689cda9c9a4fc79) | 3 | 5 | 12 | 8 |
| A, after inspecting misses | 9 | 10 | 12 | 19 |
| B, first run after freezing the revised rules | 3 | 6 | 12 | 9 |

[Collection A](holdout.json) is now a development set. The revised rules were fixed before inspecting [collection B](blind.json). B includes variations such as changing the total number of orders and describing times mid-sentence. Of 24 answerable cases, 15 were unchecked, including six errors. A label on the numeric claim does not grade the rest of the report. The revised parser fully checked 16 reports in A and nine in B. These published sets now serve as regressions. Use fresh data for future blind estimates.

```sh
npm run eval:review
node tests/replay-review.mjs --details
python tests/review-oracle.py
```

The [replay](../../tests/replay-review.mjs) checks SHA-256 after normalizing CRLF to LF. It passes only the original text to the reviewer. A single checked numeric claim is scored by its verdict. Otherwise the result is an abstention. The independent [Python cross-check](../../tests/review-oracle.py) uses exact fractions for 105 claims across 35 additional generated reports. No model API is called.

## 中文

> 上周处理了 1000 笔订单，退款 10 笔。本周处理了 800 笔订单，退款 8 笔。退款率下降了 20%，说明产品质量显著改善。

两期的退款率分别是 **10/1000 = 1%** 和 **8/800 = 1%**。下降 20% 的是退款笔数。仅凭这两期数据无法认定产品质量改善，还需核对退款原因、订单构成和同期对照。

保存[离线核对页](../review.html)后用浏览器打开。选“我的报告”并粘贴文字，点击行号可选中证据或原话。示例均为模拟周报。文字只在本机处理，复制摘要会带上原文片段。使用预览版源码时也可以运行下面的命令。

```sh
node bin/falsify-skill.mjs --review --file docs/review/refunds.txt
node bin/falsify-skill.mjs --review "上周有100笔订单，退款4笔。本周有200笔订单，退款8笔。退款率持平。"
node bin/falsify-skill.mjs --review --json --file docs/review/signups.txt
```

第一条会同时发现数字不符和推断缺证据，返回 2。第二条吻合，返回 0。第三条发现注册率从 4% 变为 6%，增加 **2 个百分点**，相对增长 **50%**，返回 1。

- 每次核对一组订单与退款、请求与失败、访客与注册。写明昨天和今天、上周和本周，或上月和本月的总数与事件数。两期都要写出指标名称。计数用不超过 30 位的非负整数，比例声明最多六位小数。支持 UTF-8 文件、标准输入和引号内的文字，最多 65,536 字节、100 个分句，每段匹配最多 512 个 UTF-16 码元。
- 依据未舍入的计数比较数量、比率和百分点。方向单独判断，最后按声明精度舍入，遇到一半向远离零的方向取整。基期为零时相对变化无法定义。摘要中 `≈` 表示近似。原文位置、判定和未核验原因见 `sources` 与 `checks`。含任何未核验项时，整份报告返回 2，请同时查看 `summary.failed`。
- 仅核对已识别文字的内部算术。规则会漏掉省略、限定条件、多个指标或不熟悉的句式。推断提示依赖特定词语。工具无法查明原始计数真伪、两期人群是否一致、统计显著性或因果关系。需要外部记录时用 [`--scan`](../scan.md#中文)。
- 两套独立编写的模拟题各 36 份，每套有 24 份数字结论明确、12 份应保留意见。A 组首次核出 8 份，看过漏例再改规则后核出 19 份。B 组在新版规则固定后首次核出 **9/24**，其中 3 份吻合、6 份不符。另有 15 份可判定却未核验，其中 6 份含错误。12 份证据不足的均未下数字结论。这些样本已公开，后续仅作为回归测试。详见[逐组结果和复现命令](#coverage)。
