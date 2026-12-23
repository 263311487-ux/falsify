# Does an adaptive measurement help?

[中文](#中文) · [Search](../../bin/measure.mjs) · [Run the comparison](measure.mjs) · [Usage](../../docs/measure.md)

## Design

The following plan was written locally before scoring. There was no external registration or hidden task author. This is a deterministic comparison of query choices on a known rule family. No AI responses are scored.

- **Subjects.** The in-family set contains all 232 signed sums of one to three distinct patterns from `A B AA AB BA BB`, with coefficients +1 or −1. Count every matching position, including overlaps. The stress set contains all 208 signed counts of one length-three pattern, either alone or added to one signed count from the original six. Report sets separately and give each expression one vote. These cases share many components.
- **Common observations.** Start from the exact values for `AB` and `BA`. Supply ordered traces. No observer is noisy. The two traces have the same symbol totals but need not give different outcomes.
- **Three discovery reads.** The shortlex schedule tests `A`, `B`, `AA`. The adaptive schedule asks `designMeasurement` for the next trace after each observation. If the planner has stopped, spend the remaining reads on the first unseen shortlex traces. The third schedule uses a single fixed batch selected below. Give every arm the same search engine, alphabet order `AB`, maximum probe length four and three distinct new inputs. Charge per reading, regardless of length.
- **Fixed batch.** Before testing individual targets, consider all 3,276 unordered triples of the 28 eligible traces. For each triple, group the 232 in-family formulas by all five predictions including the two common ones. Minimize the largest group, then the sum of squared sizes, then the triple's indices in shortlex order. This schedule knows the search family. It cannot adapt to any target, and does not use stress cases, validation or scoring inputs.
- **One common validation read.** After three probes, lock the unique shortest fitting expression if available. Take `ABBAAB` as a fourth read for everyone. Defer on no fit, a shortest-rule tie or a failed validation prediction. No refit. A previously successful retest cannot replace this fresh check.
- **Scoring.** A retained formula is correct only when it matches all 95 other traces of lengths five and six. One missed prediction makes a retained formula wrong. Deferred cases stay in the denominator. The primary test for each set is more correct cases with no increase in wrong cases for adaptive versus shortlex. Report the fixed batch separately to assess how much depends on the baseline. Show paired outcomes and the first counterexample for each wrong retained choice in the detailed output.
- **Limits.** This tests equal numbers of observations, without equalizing the number of symbols, computing cost or difficulty of collecting each input. Reused short strings and shared patterns do not give independent replications. A correct score only covers the stated grid.

## Results

From the project root, use Node.js 16 or later. The first command prints the totals, the second includes all readings, decisions and first failures, and the third checks the design text and selected results.

```sh
node evals/discovery/measure.mjs
node evals/discovery/measure.mjs --json
node evals/discovery/measure.mjs --check
```

| Targets | Schedule | Correct | Wrong | Deferred |
|---|---|---:|---:|---:|
| 232 within the family | Shortlex | 130 | 0 | 102 |
| | Adaptive | 232 | 0 | 0 |
| | Fixed batch | 232 | 0 | 0 |
| 208 outside the family | Shortlex | 0 | 80 | 128 |
| | Adaptive | 0 | 84 | 124 |
| | Fixed batch | 0 | 72 | 136 |

The primary criterion was met within the family only. Adaptive probing resolved all 102 cases where shortlex deferred. The optimized fixed batch `A, AA, BBB` did just as well. Together with the original pair, this batch distinguishes all 232 in-family rules. The largest group had size one.

On the stress set, 16 shortlex deferrals became adaptive errors and 12 shortlex errors became adaptive deferrals. Both schedules deferred on 112 and both retained wrong answers on 68. The fixed batch avoided 12 adaptive errors and shared the other 72. The planner ran out of proposals on 22 stress cases, each with one read left. All three schedules used the same read budget.

**A wrong rule that survived a fresh test.** Suppose the target counts overlapping `BB` pairs plus `BBB` triples. Both original readings are zero. The adaptive probes `AA, BB, A` yield 0, 1, 0. The sole shortest rule counts `BB` alone. It predicts one on `ABBAAB` and passes. But `AABBB` contains two pairs and a triple. The rule predicts two and the actual answer is three. Shortlex deferred on a tie. The fixed batch failed validation and also deferred.

A fresh test can miss the exact feature excluded by the search. The stress set was built to probe this limitation. The counts say nothing about its prevalence in practice. The design checksum covers the Markdown before this results section, with LF line endings, and guards against accidental changes.

## 中文

本实验比较同一套公式搜索在三种测量顺序下的表现。题目由程序生成，未测模型能力。实验设计在本机跑分前写下，未向外部登记。上面三条命令分别输出汇总、逐题记录和回归检查结果。

- 范围内的 232 道题覆盖 `A B AA AB BA BB` 六种计数中任选一至三种、各自加或减的所有公式。相邻计数允许重叠。范围外的 208 道题覆盖每一种带正负号的三字符计数，以及另加或减一种原有计数的所有组合。两个集合分别计分。
- 每题先给出 `AB`、`BA` 的实测值。两者字符总数相同，结果可以相同或不同。三组各有三次新观测，单次输入最多四个字符。固定顺序组按长度和字母序测试 `A, B, AA`。主动组每次根据现有结果选择下一条，无法继续推荐时按固定顺序补足次数。
- 另一固定组事先从 28 个可选输入中穷举 3,276 种三元组。把两条初始记录也计入，用五次预测把 232 条范围内公式分组。优先让最大组最小，再按组大小的平方和与输入顺序打破平局。选出的 `A, AA, BBB` 能分清全部 232 条公式。选取过程没有使用范围外的题、复测或计分输入。
- 三组都必须先锁定唯一最简公式，再用 `ABBAAB` 复测一次。无解、并列、复测失败均暂缓，不能改答案。通过后在其余 95 条长度五或六的输入上计分，全部吻合才算答对。每道题只计一次。预定目标是主动组相对固定顺序组多答对、同时答错数不增加。

| 题目 | 测量方法 | 答对 | 答错 | 暂缓 |
|---|---|---:|---:|---:|
| 范围内 232 道 | 固定顺序 | 130 | 0 | 102 |
| | 主动选择 | 232 | 0 | 0 |
| | 预选三元组 | 232 | 0 | 0 |
| 范围外 208 道 | 固定顺序 | 0 | 80 | 128 |
| | 主动选择 | 0 | 84 | 124 |
| | 预选三元组 | 0 | 72 | 136 |

主动组只在范围内达到预定目标，与预选三元组打平。范围外，固定顺序组暂缓的 16 道题在主动组答错，另有 12 道反过来。两组共同答错 68 道，共同暂缓 112 道。预选三元组避免了主动组的 12 次误判，其余 72 次两组都错。主动组在 22 道范围外的题上各补测了一次。

**一次成功的复测也可能漏掉关键错误。** 真实规律是 `BB` 和 `BBB` 的出现次数之和。两条原始记录的读数都是零。主动组选择 `AA, BB, A`，测得 0、1、0。唯一最简公式只数 `BB`，在 `ABBAAB` 上预测 1，复测通过。换成 `AABBB`，两对相邻的 B 还组成了一个三连，实际是 3，公式只预测 2。固定顺序组因并列而暂缓，预选三元组因复测失败而暂缓。

三组的观测次数相同，输入长度、计算量和实际采集成本可以不同。题目共享规律和输入，不能把全部读数当作独立重复。范围外的题有意触及搜索盲区，不能据此推算现实错误率。
