# What changed when conversion fell?

[中文说明](#中文说明) · [Offline demo](cohort-demo.html) · [Accepted table format](cohorts.md) · [Lean setup](lean.md)

Search conversion rose from 90% to 100%, Feed from 10% to 20%. Search traffic fell from 90% of the sample to 10%. The question you ask determines which denominators to use.

| Question | Old | New | Change in percentage points |
|---|---:|---:|---:|
| What actually happened? | 82% | 28% | −54 |
| How do the versions compare at the old traffic shares? | 82% | 92% | +10 |
| How do they compare at the new traffic shares? | 18% | 28% | +10 |

For a concrete check, use the original counts and change only the last sentence.

```sh
node bin/falsify-skill.mjs --lean "Search: old 81/90, new 10/10. Feed: old 1/10, new 18/90. Overall conversion was higher in the new version."
node bin/falsify-skill.mjs --lean "Search: old 81/90, new 10/10. Feed: old 1/10, new 18/90. At old traffic shares, overall conversion was higher in the new version."
node bin/falsify-skill.mjs --lean "Search: old 81/90, new 10/10. Feed: old 1/10, new 18/90. At new traffic shares, overall conversion was higher in the new version."
```

The checker refutes the first claim and proves the next two. The two standardized comparisons apply one common traffic distribution to both versions. Each holds the observed rate within each channel fixed while changing the weights. The result describes a hypothetical calculation. It cannot predict how users would behave under a different allocation.

## Why average two orders?

Let A be the observed old rate, D the observed new rate, B the new rates at the old shares, and C the old rates at the new shares. Changing rates first traces A → B → D. Changing shares first traces A → C → D.

| Component | Average of both orders | Example |
|---|---|---:|
| Within channels | ((B − A) + (D − C)) / 2 | +10 pp |
| Traffic mix | ((C − A) + (D − B)) / 2 | −64 pp |
| Total | D − A | −54 pp |

The two components sum to the observed change. Interchanging periods reverses both signs. This is the symmetric two-component decomposition of [Kitagawa (1955)](https://doi.org/10.1080/01621459.1955.10501299). [Oaxaca and Sierminska (2025), equations 3 and 4](https://doi.org/10.1371/journal.pone.0321874) describe the equivalent channel-by-channel calculation. Multiply each rate change by the mean of its two traffic shares, and each share change by the mean of its two rates. Sum each set of terms.

### When the choice matters

Try the 10-person example in the demo. Search changes from 4/8 to 2/2 and Feed from 1/2 to 0/8. At old shares the rate rises from 50% to 80%. At new shares it falls from 50% to 20%. The within-channel component averages +30 and −30 to zero. Both channels changed. A zero average can conceal opposing trends.

Choose a reference population based on the decision before inspecting results. If the directions disagree, report both. Equal directions at these two mixes alone do not guarantee agreement at every possible mix.

## Read a certificate

Add `--json` to the command. A checked table includes the following fields.

| Field | Interpretation |
|---|---|
| `weighting` | `actual` by default. `old` or `new` uses that period's shares for both versions. |
| `comparison` | The two rates and direction for the selected weighting. The table verdict concerns this comparison. |
| `pooled`, `reversal` | Observed totals and a strict Simpson reversal, independent of the selected weighting. |
| `decomposition` | `newAtOldShares` (B), `oldAtNewShares` (C), `within`, `mix` and `total`. All are signed fraction strings in proportion units. Multiply by 100 for percentage points of change. |
| `sensitivity` | `atOldShares`, `atNewShares` and whether these directions differ. A tie counts as a distinct direction. This flag can be true even if both comparisons refute the same claim. |

The CLI accepts the [same 2–6 channel templates](cohorts.md) with an optional prefix on the overall assertion. Use `At old traffic shares, ` or `At new traffic shares, ` and choose `higher`, `lower` or `unchanged`. Two-channel tables also support [a custom share or a claim over all common mixes](thresholds.md). The demo's 50/50 line is one such reference mix. The [bounds report](weights.md) checks every mix satisfying a minimum share. The decomposition still describes the original counts.

Lean checks both weighted sums from raw counts, both comparison directions, each component and the sum of the components. The generated proof represents signed fractions by integer pairs with positive denominators and checks equality by cross multiplication. JSON fractions are reduced in JavaScript. Rounding and the text-to-formula translation remain outside the proof. A failed check defers judgment and withholds the computed breakdown. See [exit codes and trust assumptions](lean.md#evidence-contract).

```sh
python tests/decomposition-oracle.py
node tests/decomposition.mjs --real
lean docs/RateDecomposition.lean
```

- The Python oracle uses exact fractions and the channel-by-channel method. It compares 72 tables in both languages, with period and row order swaps and all three weightings, for 1,728 generated checks.
- The real Lean suite checks 12 supported claims and rejects three altered proofs, including a pair of offsetting errors that preserve the overall sum. Nine unsupported inputs must defer.
- The [standalone identities](RateDecomposition.lean) prove the sum, sign reversal and per-channel algebra for integer numerators on common denominators. These identities do not verify the parser or certify a particular dataset.

## 中文说明

要检验所有满足占比下限的组合，请看[占比范围与反例](weights.md#中文示例)。分解仍按原始计数计算。两渠道还可以[指定共同占比或检验所有共同占比](thresholds.md#中文示例)。

打开[离线演示](cohort-demo.html)，切换示例并调整“比较口径”。在项目目录使用以下命令，可以分别核验同一份数据的三个判断。

```sh
node bin/falsify-skill.mjs --lean "搜索渠道旧版转化率为81/90，新版为10/10。推荐渠道旧版转化率为1/10，新版为18/90。新版总体转化率更高。"
node bin/falsify-skill.mjs --lean "搜索渠道旧版转化率为81/90，新版为10/10。推荐渠道旧版转化率为1/10，新版为18/90。按旧版渠道占比重算，新版总体转化率更高。"
node bin/falsify-skill.mjs --lean "搜索渠道旧版转化率为81/90，新版为10/10。推荐渠道旧版转化率为1/10，新版为18/90。按新版渠道占比重算，新版总体转化率更高。"
```

第一句使用实际人数，转化率从 82% 降到 28%。第二句统一使用旧版占比，从 82% 升到 92%。第三句统一使用新版占比，从 18% 升到 28%。后两句是用已有转化率做的假设计算，不能预测调整流量后用户会怎样行动。

按 Kitagawa 对称分解，先换转化率与先换流量结构各算一遍，再把同一项的两次变化取平均。这个例子中，渠道内变化为 +10 个百分点，流量结构变化为 −64 个百分点，两项相加为 −54 个百分点。它描述算术关系，不能证明改版导致了变化。

选择每版 10 人的例子，统一用旧版占比时升 30 个百分点，统一用新版占比时降 30 个百分点。两者平均为零，两个渠道的表现却都变了。做决策前应先说明目标人群，遇到方向不一致要同时报告两种结果。

[输入模板](cohorts.md#中文示例)支持 2 至 6 个渠道。请保留原始计数，确认渠道互斥、完整、口径一致。可以在最后一句前加“按旧版渠道占比重算，”或“按新版渠道占比重算，”，结尾允许“更高”“更低”“不变”。使用 `--json` 查看精确分数，`comparison` 对应所选口径，`pooled` 始终是实际合计，`decomposition` 始终分解实际变化。先看 `checked` 再读 `verdict`。
