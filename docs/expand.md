# Find a missing term from a failed prediction

[中文](#中文) · [Compare structures](structure.md) · [Offline lab](expand.html) · [Plan](expand.json) · [Agent tool](mcp.md#expand-a-model) · [Comparison](../evals/discovery/expansion.md) · [Lean](Expansion.lean)

The old model counted each A and each BABA. It survived two tests and then predicted 7 on `AAAABBABA`. The simulated reading was 6. Why did the extra unit disappear?

Start with [the thirteen observations](expand.json) from the [previous lab](revise.html), including that failure. Select **English** in [the new lab](expand.html) and take four readings. The value of BABA alone is 2, the same as the number of As. Prepend A and the reading jumps from 2 to 4. The additional unit belongs to **ABABA** in the new model.

```sh
node bin/falsify-skill.mjs --measure --file docs/expand.json --json
node bin/falsify-skill.mjs --measure segments
node evals/discovery/expansion.mjs --check
python -B tests/expand-oracle.py
```

The first command plans a test. The second measures the local Unicode segmenter. The third runs the synthetic comparison. The fourth checks the math and probe selection independently.

## Derive, then try to disprove

Assume an exact, reproducible integer reading and a zero reading on the empty trace. For any nonempty word w, set

```text
weight(w) = reading(w) − reading(w without last) − reading(w without first)
                       + reading(w without both)
```

A single letter uses three empty trims. For ABABA the weight is **4 − 2 − 2 + 1 = 1**. To predict a trace, add the weights of every contiguous interval, counting overlaps. The two subtractions remove the proper intervals. Intervals inside both trimmed traces were removed twice, so add them back. Every unmeasured coefficient defaults to zero in the provisional formula. A missing measurement does not justify a claim that its true coefficient is zero.

[Six Lean theorems](Expansion.lean) prove reconstruction, recovery of a weight, the four-reading condition, localization of a discrepancy, the existence of a coefficient to repair and an undetectable extension beyond any finite length. Every exact function with a zero baseline admits this representation. A complicated process may need an unbounded table. The theorems do not certify instrument reliability, the JavaScript implementation, a short explanation or future accuracy.

## Replay an experiment

Use the [existing plan](measure.md) with two distinct uppercase ASCII symbols and 2–32 ordered records of 1–16 symbols each. Keep `events`, any completed `challenge` and any `revision`. Add `"expansion":[]`. The optional revision phase can be skipped. Supply the full plan on each call. The command accepts a UTF-8 file or stdin with `--file -`, up to 65,536 bytes. For MCP supply the same object under `plan`. Use non-sensitive traces. The report can disclose them.

Before each reading save `next.trace` and `next.prediction`. Append one event such as `{"trace":"BABA","value":2,"control":"pass"}` to `expansion`. Keep probes in order. This is the worked simulation.

| Input | Forecast | Reading | Role |
|---|---:|---:|---|
| BABA | 2 | 2 | Isolate a term |
| ABABA | 3 | 4 | Find a shorter miss |
| BAB | 1 | 1 | Measure the interior |
| ABAB | 2 | 2 | Complete the four readings |
| ABBBBBAAAB | 4 | 4 | Cover more patterns |
| BBBABBAABA | 4 | 4 | Complete width-five coverage |
| AAABAAABBB | 6 | 6 | First fresh match |
| AABBAAAAAA | 8 | 8 | Second fresh match |

- `prior` preserves the old replay. The original readings and all earlier passing events are development evidence. Readings through expansion must be integers within ±10⁹. A failed or unknown control permits a null value. It consumes one attempt and excludes that input without changing the weights, coverage or retest count. The tool checks replay order. Timing, independence and measurement validity are up to the experimenter.
- `open` means a known reading still disagrees. Try a shorter piece of the shortest actionable miss, starting with the interior, then the prefix, then the suffix. Equal lengths follow observation order. Skip blocked paths when another discrepancy is actionable. Only traces of length 1–10 can be requested during expansion. `blocked` means no such trim is available for the current misses. `same-trace-conflict` calls for an instrument or state check.
- When the table fits, `pending` means more evidence is required. Count distinct windows in accepted traces. Among fresh ten-symbol probes maximize unseen windows of length five, then six, then seven, breaking ties by alphabet order. The first goal is exposure to all 32 five-symbol windows. Exposure alone cannot isolate a coefficient. Only two subsequent fresh matches earn `survived`. Later mismatches reopen the search and reset retests. At 64 attempts `next` becomes null and unresolved runs become `exhausted`.
- Inspect `terms` and `derivations`. When the table fits, `boundary` adds one count of an eleven-symbol word absent from all accepted traces. It agrees on the entire expansion pool. `runRival`, when available, instead models repeated increments inside each run of identical symbols. It infers the shortest repeating cycle supported by at least two full periods of consecutive pure-run readings starting at length one. A lone reading assumes a constant increment. A symbol change resets the cycle. Require a nonconstant cycle, agreement on all accepted readings and a difference on a fresh pure run through length 16, excluding the boundary probe.
- After `survived`, either continue the expansion or **freeze** it and separately measure `runRival.trace` or `boundary.pattern`. To record that one comparison, add `"contrast":{"trace":"AAAAAAAAAAA","value":11,"control":"pass"}` for the example. The two predictions are 11 and 12. Contrast accepts integers within ±10¹² to accommodate larger extrapolations. Read the new top-level status, one of `windows-matched`, `rival-matched`, `both-refuted` and `inconclusive`. Inspect each forecast under `contrast`. A passed control can reject both explanations. A match on this one trace still requires a separate validation. This comparison ends expansion. To restart under a different family, preserve the comparison and [add a structure phase](structure.md).

## From more terms to a repeating change

`--measure segments` uses Node's built-in `Intl.Segmenter` for grapheme clusters. A stands for U+1F1E6, a regional indicator. B stands for x. Check the empty baseline and two control strings of lengths 14 and 15. The width-four search fails. The example takes 48 additional readings, continuing after two matches. The stopping point was chosen after inspecting a longer run. This is a worked example of known Unicode behavior.

The finite table is overturned at steps 29 and 41. After step 48 it fits again. Its terms for runs of A alternate in sign through length seven. A different explanation predicts that each run of As contributes increments 1, 0, 1, 0, … and each B contributes 1. On eight As the table predicts **5**, the cycle predicts **4**, and Node returns **4**.

Before that reading the program also fixes both sets of predictions on all 2,048 eleven-symbol inputs. The finite table matches 2,028 and the cycle matches 2,048. Check `report.status` for the direct contrast, `report.prior` for the historical fit and `check` for validation. No result here characterizes general Unicode segmentation. The [1,913-trial comparison](../evals/discovery/expansion.md) tests the finite table alone. It includes cases where that table makes more mistakes than enumeration.

## 中文

打开[离线实验室](expand.html)，点“自动完成复测”，再检验 2,048 条事先锁定的预测。第一题从旧实验的失败记录中找到缺失的 ABABA。第二题用同一算法推导加二和减三的权重。第三题只有一个反例，足以推翻已经通过复测的公式。

**怎样找出一个片段的额外作用？** 假设读数是可复现的整数，空输入读数为零。用整段读数减去去尾、去头的读数，再加回重复扣除的中间部分。ABABA 的权重为 **4 − 2 − 2 + 1 = 1**。每次预测时，对所有连续片段的权重求和，重叠也计。暂未测出的权重在这条公式中取零，真实值仍然未知。

[六条 Lean 定理](Expansion.lean)说明，在这些假设下，任意读数函数都能用这样的区间和表示。一次错判意味着至少一个连续片段的权重有误。规律可能需要无限多项，能表示不保证能从少量样本学会。证明范围不包括测量仪器和整个软件。

**如何使用自己的读数？** 在两个不同大写字母的[测量计划](measure.md)里加上 `"expansion":[]`，保留全部旧记录和失败检验。原始记录为 2 至 32 条有序输入，每条长 1 至 16。已经开始的配对挑战需先完成，`revision` 可选。命令行和智能体均可使用[示例](expand.json)。先记下 `next` 中的输入和预测，实测后把 `{"trace":"BABA","value":2,"control":"pass"}` 这样的记录追加到 `expansion`，每次重新提交整个计划。上表是第一题完整的八次模拟读数。

- 最多新增 64 次测量，输入最长十个字符。读数限正负十亿内的整数。对照失败或未知时允许填 null，保留尝试但不使用读数。相同输入读数冲突时，先检查测量和遗漏的状态。
- `open` 表示仍有错例。优先拆最短且可以继续测的错例，依次尝试中间、去尾、去头。所有错例都无法继续拆分时为 `blocked`。旧记录全部符合后，优先让新输入覆盖更多未见过的五、六、七字符片段。覆盖所有 32 种五字符片段后，再通过两次新复测才算 `survived`。继续测仍能推翻它。用完预算而未通过时为 `exhausted`。
- 在 `derivations` 中核对每个权重的四个读数。符合全部已知读数时，`boundary` 提出一个十一字符的遗漏项。若连续重复的符号呈现周期增量，`runRival` 还会尝试用周期解释全部记录。换符号时周期重新开始。至少有一种符号呈现两轮以上的非恒定周期。只有一个读数的符号暂按恒定增量处理。
- 复测通过后，可以继续探索，也可以固定两条解释，单独实测 `runRival.trace` 或 `boundary.pattern`。给原计划增加一次 `contrast` 记录，例如 `"contrast":{"trace":"AAAAAAAAAAA","value":11,"control":"pass"}`。对比读数允许正负一万亿以内的整数。顶层状态分别说明片段公式吻合、竞争解释吻合、双方都被推翻或对照不足。原结果在 `prior` 内。此项结束片段推导。可以保留全部记录并[重开结构比较](structure.md#中文)。一次吻合仍需另外验证。

**实测 Unicode 分段。** 运行 `node bin/falsify-skill.mjs --measure segments`。A 代表一个地区指示符，B 代表小写 x。程序测量 Node 识别的字素簇数。连续加入片段的公式在第 29 和 41 次新测量时被推翻。第 48 次后再次通过复测。该停止点是在观察更长的运行后选定的，属于已知行为的演示。

此时另一条解释认为，连续的 A 依次加一、加零并循环，每个 B 加一。八个 A 的两种预测分别为 5 和 4，实测为 4。测量前另行锁定的 2,048 条十一字符预测中，片段公式错了 20 条，周期解释全部吻合。此结果只针对这两种字符。[1,913 次模拟试验](../evals/discovery/expansion.md#中文)只比较片段推导与穷举，未使用周期解释。
