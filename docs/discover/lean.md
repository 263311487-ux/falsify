# Does the prefix determine the next term? · 前几项能决定下一项吗？

Two rules give the same five observations. They disagree on the sixth.

| Rule · 规则 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Doubling · 翻倍 `2^(i−1)` | 1 | 2 | 4 | 8 | 16 | **32** |
| Moser’s circle formula · 圆内最大分区数 `1 + C(i,2) + C(i,4)` | 1 | 2 | 4 | 8 | 16 | **31** |

The sixth observation can distinguish these two rules. A value of 30 would eliminate both under exact measurement. Another rule could still fit all six terms.

## Reproduce · 复现

Run the [proof](Prefix.lean) from the repository root with Lean 4.24.0. It uses only Lean core. Each of the six printed theorems should report `does not depend on any axioms`.

在仓库根目录用 Lean 4.24.0 运行[证明](Prefix.lean)，无需外部库。六条定理都应显示不依赖任何公理。

```sh
lean docs/discover/Prefix.lean
```

## What Lean checks

Take any integer sequence `f`, any finite length `n` and any desired next integer `y`. For positive indices `i`, define a new sequence by adding a correction to `f`.

```text
w(i) = C(i−1, n)
g(i) = f(i) − w(i) × f(n+1) + w(i) × y
```

- **`preserves` and `nextValue`** use Pascal’s recurrence for the binomial coefficient. The weight is zero at every observed index from 1 through n and one at n+1. So the correction leaves the record intact and changes the next term to y.
- **`anyNext` and `rivals`** express the result for the whole list of observations. Choosing y = 0 and y = 1 gives two specific continuations.
- **`noUniversalGuess`** shows that every deterministic predictor using only that list must miss some compatible continuation. **`sixthTerm`** checks the two rows above by exact computation.

This result allows all integer sequences. A restriction on the rules or independent knowledge about the process can change what follows from the record. The construction uses the original function, including `f(n+1)`, to exhibit alternatives. It does not predict the hidden term. The proof checks the circle formula’s values and leaves its geometric derivation and the JavaScript implementation outside its scope.

## 证明范围

翻倍和圆内最大分区数这两条规则，前五项完全一致。第六项可以区分它们。如果精确观测值是 30，两条规则就都得排除。仍可能有别的规则符合全部六项。

对任意整数序列 `f`，取已观测的前 `n` 项，并任选一个整数 `y`。上式用二项式系数 `C(i−1, n)` 作为修正项的权重，序号从 1 开始。

- **`preserves` 和 `nextValue`** 用帕斯卡递推式证明，前 n 项的权重全为 0，第 n+1 项的权重为 1。因此新序列保留此前的每一项，下一项恰好等于 y。
- **`anyNext` 和 `rivals`** 证明整份观测记录保持相同。分别让 y 等于 0 和 1，就得到两条下一项不同的规则。
- **`noUniversalGuess`** 证明，只看这份记录的确定性预测器，总会在某种相容的延续上猜错。**`sixthTerm`** 用精确计算核对上表。

这里允许任意整数序列。若限定候选规则，或另有关于生成过程的独立知识，结论可能改变。构造用到了原函数的 `f(n+1)`，用途是展示其他可能性，不能据此预测未知值。证明核对了圆内分区公式的数值，未证明其几何推导，也未验证 JavaScript 实现。
