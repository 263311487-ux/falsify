# Does an improvement in every channel carry over to the total?

[中文示例](#中文示例) · [Offline Chinese demo](cohort-demo.html) · [Fixed-share proof](FixedMix.lean) · [Lean setup and exit codes](lean.md)

Open `docs/cohort-demo.html` from a checkout or downloaded archive. Edit the counts, switch examples and compare the actual conversion rate with a hypothetical 50/50 traffic mix. The page works offline. Its chart uses rounded labels and exact comparisons. Only the separate CLI runs Lean.

To compare both versions at the same traffic shares and split the observed change into two components, see [rate decomposition](decomposition.md).

For two channels, [find the exact break-even share or check every common mix](thresholds.md). For 2–6 channels, [set a minimum share and check both extremes](weights.md).

## Follow the denominators

The [paired pilot](../evals/paired/tasks.json) includes a question called `cohorts`. Here the two groups have been given channel names.

| Channel | Old | New | Share of all observations |
|---|---:|---:|---:|
| Search | 81/90 = 90% | 10/10 = 100% | 90% → 10% |
| Feed | 1/10 = 10% | 18/90 = 20% | 10% → 90% |
| All observations | 82/100 = 82% | 28/100 = 28% | 100% → 100% |

The new version draws most of its traffic from the lower-converting channel. Each channel gains ten percentage points while the overall rate drops by 54 percentage points. Giving each channel half the weight in both periods answers a different question. Under that hypothetical mix the rate rises from 50% to 60%.

Use actual counts of conversions and observations. Replacing 81/90 by 9/10 loses 80 observations and changes the weight. Check that the channels are disjoint, cover the entire population in each period and use the same conversion definition. Each observation can convert at most once. The program cannot establish any of these assumptions from numbers alone.

## Check three claims

From the checkout with Node.js 16+ and a trusted Lean 4.24.0 executable, run

```sh
node bin/falsify-skill.mjs --lean "Search: old 81/90, new 10/10. Feed: old 1/10, new 18/90. Overall conversion was higher in the new version."
node bin/falsify-skill.mjs --lean "Higher conversion in every channel implies higher overall conversion."
node bin/falsify-skill.mjs --lean "With two channels and unchanged traffic shares, higher conversion in both implies higher overall conversion."
```

1. **The observed comparison is false.** Lean checks each denominator and bound, each change, the four count sums, the actual overall direction and the negation of the requested inequality. It also checks the two standardized rates and the decomposition. All comparisons use exact cross products. The formula lists new before old. Trend arrows run from old to new.
2. **The unconditional rule is false.** The checker searches two-channel tables with the same total of 4 through 12 observations per period and rates strictly between zero and one. It finds 1/3 → 3/8 and 5/8 → 2/3. Together they give 6/11 → 5/11. Lean proves the negation of the two-channel implication over natural counts and checks the displayed table. A single example suffices to disprove the unrestricted claim. An unsuccessful search would defer judgment.
3. **The rule holds for two channels with fixed shares.** If the old rates are a/b and e/f, the new rates c/d and g/h, then constant shares mean b×h = d×f. Total traffic may change. The [standalone proof](FixedMix.lean) shows that the two strict improvements and this equality imply (a+e)×(d+h) < (c+g)×(b+f) for all natural counts with positive denominators. It uses only Lean's Init library. The theorem gives a sufficient condition. Some changing mixes also preserve the direction.

### Accepted text

- For observations use 2–6 distinct channels, then the overall assertion. English labels are Search, Feed, Ads, Organic, Live, Email or single letters A–Z. English matching ignores case. Use the punctuation shown above. The final period of an observation table is optional. Replace `higher` with `lower` or `unchanged` as needed.
- Use 1–30 decimal digits per raw count, a positive denominator and a numerator at most that denominator. The total input limit for this grammar is 1,536 characters. Percentages, incomplete rows, recommendations and causal clauses are outside this grammar. An omitted channel cannot be detected if the remaining table is syntactically complete.
- For rules, use the two complete sentences as printed, including their final punctuation. The [translation comparison](claim-alignment.md) uses its own two-group grammar. Use plain `--lean` here.
- Add `--json` to inspect `kind`, `formula`, `source`, `checked` and `verdict`. By default the claim uses actual traffic shares. A checked table includes `groups`, `pooled`, `claim` and `reversal`. A strict reversal requires every channel to move in the same strict direction and the pooled rate to move the other way. A tie or a dissenting channel rules it out. The program derives this flag from the checked directions. Channel names and the mapping from words to formulas remain outside Lean.
- Both `proved` and `refuted` exit 0. A failed proof, an unavailable backend or unsupported input gives `deferred` and exits 2. Usage errors exit 1. A source file by itself does not certify a result. The checker makes no inference about data provenance, statistical significance or the cause of a change.

### Reproduce the checks

```sh
python tests/cohort-oracle.py
node tests/cohorts.mjs --real
lean docs/FixedMix.lean
```

The Python standard library independently computes 648 expected results with `fractions.Fraction`. These generated variations cover language, row order, period swaps, ties, strict reversals, large counts and alternative conclusions. They exercise the parser and arithmetic. The real Lean suite checks 14 supported inputs and requires a proof with one corrupted sum to fail. A further 19 inputs must defer before invoking Lean. These are regression tests. They do not estimate gains in model reasoning.

## 中文示例

要检验每个渠道都保留一定流量时能否保证提升，请看[三渠道实验和占比范围](weights.md#中文示例)。要找到两渠道趋势改变的临界点，请看[全部共同占比核验](thresholds.md#中文示例)。要把两版放到同一流量结构下比较，或把总体变化拆成渠道内变化和流量结构变化，请看[分解和参照占比](decomposition.md#中文说明)。

在本分支源码目录打开 [cohort-demo.html](cohort-demo.html)，可以修改数据、切换三组示例，或对比两个渠道各占一半时的结果。页面离线计算，显示的百分比会四舍五入，判断升降时使用精确分数。需要正式核验时，请[准备 Lean 4.24.0](lean.md#中文说明)，再运行

```sh
node bin/falsify-skill.mjs --lean "搜索渠道旧版转化率为81/90，新版为10/10。推荐渠道旧版转化率为1/10，新版为18/90。新版总体转化率更高。"
node bin/falsify-skill.mjs --lean "每个渠道的转化率都提高了，总体转化率就一定提高。"
node bin/falsify-skill.mjs --lean "两个渠道的流量占比不变时，各渠道转化率都提高，总体转化率就一定提高。"
```

第一句的两个渠道都提高了 10 个百分点。转化率较低的推荐渠道占比却从 10% 增至 90%，所以实际总体从 82% 降到 28%。若两版都按搜索、推荐各占一半来计算，则从 50% 升到 60%。两种结果对应不同的流量分布。

第二句有反例。两版各 11 人，甲从 1/3 升到 3/8，乙从 5/8 升到 2/3，总体从 6/11 降到 5/11。一个反例就能推翻“必然提高”。

第三句增加了充分条件。流量占比指某渠道样本量占当期全部样本量的比例。两渠道占比不变时，即使总人数变化，只要每期两个渠道的样本量都大于零，各自的转化率又都严格上升，总体就必然上升。[Lean 证明](FixedMix.lean)对满足条件的任意自然数计数成立。

输入时请按模板写 2 至 6 个不同渠道。名称可用搜索、推荐、广告、自然、直播、邮件、甲至己或单个大写英文字母。结尾可选“更高”“更低”“不变”。每个原始计数最多 30 位，总长最多 1,536 个字符。务必保留原始分子分母，把 81/90 约成 9/10 会改变权重。请先确认渠道互斥、覆盖全部样本、口径一致，每个样本最多转化一次。

加 `--json` 可查看证明源码。结论以 `checked` 和 `verdict` 为准。只有每个渠道都严格同向变化且与总体方向相反，才会标记 `reversal`。输入不完整、缺少 Lean 或证明失败时程序暂缓判断。工具无法从合计数判断是否遗漏用户、渠道是否重叠、数据是否真实，也无法断定改版造成了变化。
