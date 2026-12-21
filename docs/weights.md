# How much traffic must each channel receive for the improvement to hold?

[中文示例](#中文示例) · [Offline three-channel demo](mix-lab.html) · [Channel inputs](cohorts.md#accepted-text) · [Lean setup](lean.md)

Search gains 40 percentage points, Feed gains 10 and Ads loses 10. With equal shares, overall conversion rises from 40% to 53⅓%. What if every channel receives at least 10% of traffic, but Ads receives most of the rest?

Give both versions **the same mix** of 10% Search, 10% Feed and 80% Ads. The old rate is 54% and the new rate is 51%. This single counterexample refutes the claim that the new version wins at every allowed mix.

Open [mix-lab.html](mix-lab.html) locally and try the fraction buttons. The table shows the default data. Changes are new minus old, in percentage points.

| Minimum share per channel | Smallest change | Largest change | Always higher? |
|---|---:|---:|---|
| 1/10 | −3 | +32 | No |
| 1/7 | 0 | ≈ +28.57 | No, a tie |
| 1/5 | +4 | +24 | Yes |
| 1/3 | +13⅓ | +13⅓ | Yes, only equal shares |

## Check the claim offline

Run this from the repository root with Node.js 16+ and a trusted local Lean 4.24.0 installation.

```sh
node bin/falsify-skill.mjs --lean --json "Search: old 2/10, new 6/10. Feed: old 4/10, new 5/10. Ads: old 6/10, new 5/10. At every common traffic mix with each channel share at least 1/10, overall conversion was higher in the new version."
```

Expect `checked: true` and `verdict: "refuted"`. Inspect `bounds.floor`, `bounds.minimum` and `bounds.maximum`. Each extreme includes `weights` in input order, a `comparison` with `old`, `new` and `trend`, and the exact `change`. Here `counterexample` gives the minimum. Its change of `-3/100` means a loss of three percentage points. Several mixes may attain the same extreme.

Change `1/10` to `1/7`. With shares 1/7, 1/7 and 5/7, both rates are 18/35. A tie still refutes `higher`. At `1/5`, even the smallest change is positive. Choose `lower` to test whether the maximum is strictly negative or `unchanged` to test whether both extremes are zero.

## What Lean checks

Use 2–6 distinct channels. For n channels the common minimum f = p/q must satisfy **0 ≤ f ≤ 1/n**. At zero, a channel may receive no weight. At 1/n only equal shares remain. Omitting `with each channel share at least 1/10` gives a zero floor for 3–6 channels. Two channels without an explicit floor retain the [break-even share report](thresholds.md).

For a change Δᵢ in each channel, the overall change is the sum of share × Δᵢ. Give every channel f, then assign the remaining 1 − nf to a channel with the smallest Δᵢ for the minimum or the largest Δᵢ for the maximum. In the demo the minimum is (−10 + 70f) percentage points, so **f must exceed 1/7** for strict improvement.

[The standalone theorem](ExampleFloor.lean) proves this exact boundary for the default table across all feasible rational floors p/q. It shows that strict improvement for every allowed mix is equivalent to 7p > q. Run `lean docs/ExampleFloor.lean` to replay it. If you edit the counts, use the CLI to check your new table at the selected floor.

The [proof generator](../bin/weight-bounds.mjs) uses [Lean lemmas](../bin/WeightBounds.lean) to cover every nonnegative integer weight vector with positive sum W and q × wᵢ ≥ p × W for each channel. This covers all feasible rational shares. Lean checks both bounds, the mixes attaining them, and the claim or its negation. Inspect `source` in the JSON. The browser only performs local arithmetic. The observed totals and reference shares in the report are separate calculations and may fall outside the allowed range.

To independently check candidate verdicts and witnesses on small rational grids, run `python tests/weights-oracle.py` with Python 3. Run `node tests/weights.mjs --real` for the Lean checks and five deliberately corrupted certificates.

Use up to 30 decimal digits per raw count and up to 400 each for p and q. Keep the entire input within 1,536 characters. Denominators must be positive. An impossible floor such as 1/2 for three channels, unsupported input or a failed Lean check gives `deferred`. Verify the labels, counts and assumptions yourself. The channels must be disjoint, exhaustive and measured consistently. This calculation holds the channel rates fixed. It cannot predict the causal effect of moving traffic.

## 中文示例

打开[三渠道占比实验](mix-lab.html)，保留默认数据。搜索转化率上升 40 个百分点，推荐上升 10 个百分点，广告下降 10 个百分点。如果每个渠道至少占 10%，新版在所有可行组合下都更高吗？

在仓库根目录按[本地 Lean 配置说明](lean.md#中文说明)运行页面给出的命令。

```sh
node bin/falsify-skill.mjs --lean "搜索渠道旧版转化率为2/10，新版为6/10。推荐渠道旧版转化率为4/10，新版为5/10。广告渠道旧版转化率为6/10，新版为5/10。两版采用相同的渠道占比且每个渠道占比至少为1/10时，新版总体转化率都更高。"
```

**一个反例就能推翻“都更高”。** 两版都按搜索 10%、推荐 10%、广告 80% 重算，旧版为 54%，新版为 51%。先给每个渠道分配下限，再把剩余份额全部给降幅最大的广告，就得到了最小变化。把剩余份额全部给增幅最大的搜索，就得到了最大变化。

[独立证明](ExampleFloor.lean)覆盖默认数据下所有可行的有理下限 p/q。要让新版在每个允许的组合下都严格更高，充要条件是 **7p > q**。运行 `lean docs/ExampleFloor.lean` 可复核。改动数据后，请用页面生成的命令检验所选下限。

把下限调到 **1/7**，最差组合为 1/7、1/7、5/7，两版恰好都是 18/35，仍然无法保证严格上升。调到 **1/5** 后，最小增幅也有 4 个百分点。末句可改成“更低”或“不变”，前者要求最大变化小于零，后者要求最小和最大变化都为零。

- 支持 2 至 6 个不同渠道。下限可从 0 到 1/n，含两端，n 为渠道数。下限为 0 时允许某渠道权重为零，达到 1/n 时只能均分。省略下限可用“无论两版采用哪种相同的渠道占比，新版总体转化率都更高。”三至六个渠道按零下限计算，两个渠道沿用[临界点报告](thresholds.md#中文示例)。
- 每个原始计数最多 30 位，下限分子和分母各限 400 位，输入总长最多 1,536 个字符。分母必须为正。下限不可行、句式超出支持范围或 Lean 核验失败时，程序暂缓判断。
- 加 `--json` 查看 `checked` 和 `verdict`。下限见 `bounds.floor`，两端见 `bounds.minimum` 和 `bounds.maximum`。每端给出按原顺序排列的 `weights`、新旧率与趋势 `comparison`、精确差值 `change`。反例见 `counterexample`。这里的 `-3/100` 表示下降 3 个百分点。

Lean 核验所有满足下限的有理占比、能达到两端的组合以及原主张或其否定。权重是总和为正的非负整数。实际总体、分解和两期参照占比按原始数据另算，可能不满足下限。页面只做本地算术演示。

运行 `python tests/weights-oracle.py` 可用精确分数独立复核小分母网格上的候选判断和反例。运行 `node tests/weights.mjs --real` 可用 Lean 复核样例并确认五份被篡改的证明均被拒绝。请自行核对原始数据、渠道名称与转化口径，确认渠道互斥且覆盖全部样本。计算假设各渠道内转化率固定，无法推断重新分配流量的因果效果。
