# At what traffic share does the result flip?

[中文示例](#中文示例) · [Offline demo](cohort-demo.html) · [Input grammar](cohorts.md) · [Lean setup](lean.md)

Both versions in this example get half their users from Search. Overall conversion rises from 3/8 to 4/8. Would the result hold in a market where Search accounts for a smaller share?

| Channel | Old conversion | New conversion | Difference |
|---|---:|---:|---:|
| Search | 1/4 | 3/4 | +1/2 |
| Feed | 2/4 | 1/4 | −1/4 |

With the same Search share x in both versions, the change in conversion is x × 1/2 − (1 − x) × 1/4 = (3x − 1)/4. At **x = 1/3** both rates are 5/12. Moving even a little to either side changes the direction.

| Search share | Old | New | Verdict on “new is higher” |
|---|---:|---:|---|
| 33% | 41.75% | 41.50% | Refuted |
| 1/3 | 5/12 | 5/12 | Refuted |
| 34% | 41.50% | 42.00% | Proved |

Run the following in a checkout with Node.js 16+ and Lean 4.24.0.

```sh
node bin/falsify-skill.mjs --lean "Search: old 1/4, new 3/4. Feed: old 2/4, new 1/4. At a common Search share of 1/3, overall conversion was higher in the new version."
node bin/falsify-skill.mjs --lean --json "Search: old 1/4, new 3/4. Feed: old 2/4, new 1/4. At every common traffic mix, overall conversion was higher in the new version."
```

The first command checks the chosen share. The second asks whether the improvement holds **at every common traffic mix**. A tie suffices to refute a strict claim. The checker returns the share and both rates so the example can be replayed. For the example above, the old and new observed shares agree. Comparing only those two reference distributions would entirely miss the reversal.

## What the quantifier covers

Fix the observed rates within each channel. Give Search weight x and Feed weight y, with x and y nonnegative integers and x + y positive. Both versions use these same weights. Search then has share x/(x + y). This covers **all rational shares from zero to one**, including the all-Feed and all-Search endpoints. It does not require new observations, a fixed sample size or a grid of percentages. It does not quantify over changes to the channel rates themselves.

A tie at an endpoint can defeat a strict claim even when every interior share favors the new version. If both channels rise strictly, the claim holds for every common mix. The observed aggregate can still decline when the two versions have different traffic shares. See [the pooled comparison](cohorts.md) and [the two reference mixes](decomposition.md).

This is a hypothetical standardization. It cannot tell us how individual users would respond to reallocating traffic. Use actual raw counts, positive channel sample sizes and consistent definitions. Check that the two channels are disjoint and exhaustive.

## Templates and output

- Use exactly two [supported channel rows](cohorts.md#accepted-text). Follow them with either of the two assertions shown above. Choose `higher`, `lower` or `unchanged`. For one share, name either channel and give a fraction in [0,1] with up to 400 decimal digits per part and a positive denominator. The other share is its complement. Original counts remain limited to 30 digits each. The entire text must fit in 1,536 characters.
- A checked two-channel report without a minimum share includes `threshold`. Its `label` always names the first row. A unique tie gives `cut`, `below`, `at` and `above`. At 0 or 1, the empty side is null. If there is no unique crossing, `constant` gives the direction everywhere and `cut` is null.
- With `weighting: "custom"`, `share` identifies the named channel and its reduced fraction. `comparison` gives both standardized rates and their direction. The named channel can differ from the first row.
- With `weighting: "all"`, there is no single `comparison`. A refutation includes `counterexample.share` and `counterexample.comparison`. A successful universal proof has no counterexample. `pooled` and `decomposition` still refer to the observed data. `sensitivity` only compares the two observed mixes.
- For three to six channels, or two channels with an explicit minimum share, use the [bounds report](weights.md). It includes the mixes attaining the smallest and largest changes. Unsupported claims defer. A missing or failed Lean run withholds the threshold and any proposed counterexample. Check both `checked` and `verdict` before using a report.

## How to verify

Each generated certificate checks the conversion of the four raw rates to integer numerators on one positive denominator. Where one channel gains u units and the other loses v units, Lean checks the proposed cut p/q via (u + v)p = vq. It proves that comparing the weighted totals for arbitrary x and y is equivalent to comparing xq and (x + y)p. The [Lean lemmas](../bin/MixThreshold.lean) are inserted into the generated source. All inputs to the formal calculation are normalized integers. Channel names and interpretation of the sentence stay outside Lean.

A refuted universal assertion also has an explicit negation proof using concrete weights with a positive sum. For the examples, add `--json` and inspect `source`. The browser does local arithmetic. Only the CLI calls Lean.

```sh
python tests/threshold-oracle.py
node tests/threshold.mjs --real
```

The Python check compares 1,000 generated share calculations and 174 universal candidates against exact fractions. It separately checks each returned counterexample. The Lean suite checks 21 examples, 14 deferrals and three deliberately altered certificates. These checks measure implementation behavior on authored inputs.

## 中文示例

打开[离线演示](cohort-demo.html)，点击“载入 1/3 示例”，再点击“精确定位到持平点”。在滑块上按左键可到 33%。重新定位到持平点后按右键可到 34%。点击“检验所有共同占比”，可以看到反例和可复制的命令。

搜索渠道从 1/4 升到 3/4，推荐渠道从 2/4 降到 1/4。两版的实际搜索占比都是 1/2，总体转化率从 3/8 升到 4/8。如果改用相同的目标人群占比，搜索占比低于 1/3 时旧版更高，恰好等于 1/3 时两版都是 5/12，高于 1/3 时新版更高。

```sh
node bin/falsify-skill.mjs --lean "搜索渠道旧版转化率为1/4，新版为3/4。推荐渠道旧版转化率为2/4，新版为1/4。假设两版搜索渠道占比均为1/3，新版总体转化率更高。"
node bin/falsify-skill.mjs --lean --json "搜索渠道旧版转化率为1/4，新版为3/4。推荐渠道旧版转化率为2/4，新版为1/4。无论两版采用哪种相同的渠道占比，新版总体转化率都更高。"
```

第一条只核验指定占比，第二条核验全部共同占比。这里的全部指两个非负整数权重之和为正时能表示的所有有理占比，含 0% 和 100%。原始计数各限 30 位，指定占比的分子与分母各限 400 位。占比可以指定任一渠道，临界点始终按表中第一个渠道表达。原始数据中两个渠道的样本量都必须为正。

末句可选“更高”“更低”“不变”。自定义单一占比需要两个渠道。三至六个渠道的全部占比判断，以及两个渠道带下限的判断，见[占比范围与反例](weights.md#中文示例)。本页两个渠道的无下限核验结果中，`threshold.cut` 为唯一持平点，`threshold.constant` 表示全程同一趋势。反驳所有占比的断言时，`counterexample` 给出具体反例。占比重算假设各渠道内的转化率固定，无法预测重新分配流量后的真实行为。
