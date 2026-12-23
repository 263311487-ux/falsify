# Can a model recognize where or when a pattern matters?

[中文](#中文方案) · [Run](structure.mjs) · [Earlier expansion study](expansion.md)

## Design

Lock this plan locally before the first comparison, using SHA-256 over the text before the results heading with LF line endings. The previous failures and candidate families are known. There is no external registration, hidden test author or claim of general discovery.

1. **Recovery.** Replay the 16 endpoint trials from `expansion.mjs --json` at `d1d4c8d` in binary order (A first). Each generator counts A and adds one if at least four symbols occur and the first two plus the last two form its assigned word. Preserve the initial AB and BA readings and all 24 subsequent measurements in order. Check the SHA-256 of compact JSON of the 16 lists of 26 objects with keys `trace,value` against `7a2fd1ae36609b29bc21e629dc831fe8276ef9036f2a05479ae02eb1d6943295`. Regeneration of just these histories avoids running all 1,913 old trials. No old scores, predictions, trial labels, counterexamples or generators enter either planner.
2. **New trials.** Start with AB and BA. Let a and b be the counts of A and B. Use the baseline 2a − b, then add the indicated term. Use binary order, cycling weights +1, −2, +3, −4 from the start of each width or width pair unless specified otherwise.
   - **60 local.** Count overlapping occurrences of a word of length 2 through 6. Use every word through length 4. For each larger width take 16 words with the smallest hexadecimal SHA-256 of `local:` followed by the word, then restore binary order.
   - **56 one-sided.** Match the exact prefix or suffix, all words of lengths 2 through 4 in each direction. Score each match once.
   - **20 endpoints.** Match a prefix and suffix without overlap. Use every pair for widths (1,1), (1,2), (2,1), ordered by concatenation.
   - **10 global.** Use ab, min(a,b), a(a−1)/2, floor(a/2) and the number of ordered positions i < j with B at i and A at j. Use weights +3 and −2 for each.
   - **4 switches and 4 longer cycles.** Count A when the number of preceding Bs is congruent to 1 modulo 2 or 3 respectively. Also exchange A and B. Use +3 and −2 for each direction.
   - **4 mixtures.** For every two-symbol word w, add the count of Aw and subtract twice the count of Bw, allowing overlaps.
   - **1 baseline and 6 hidden rivals.** Use the baseline alone or add the overlapping count of eight As followed by one of the first six three-symbol words. These eleven-symbol additions are zero on every allowed measurement.
3. **Equal budgets.** Restart each algorithm on copies of the same ordered readings. Each independently chooses up to 24 fresh distinct inputs of lengths 1 through 10. Stop only at that cap or if there is no recommendation. Every simulated control passes. Charge retests and continue after a provisional `survived`. Record withdrawals and actual measurement counts. This compares whole policies, including the choice of inputs. Neither observations after restart nor computational costs are held equal.
4. **Decisions.** Accept only the final `survived` model. Require exact agreement on all readings and at least two fresh matching retests. Check the final report against full event replay. Lock both decisions for each trial before comparing with its generator on all 4,096 binary words of length 12. One mismatch makes an answer wrong. Keep the first witness and total mismatches. Every other final status counts as deferred. Report paired outcomes within groups and retain deferrals in denominators.
5. **Expectations.** Ask whether structure recovers all 16 old cases and whether it wins on the shorter endpoint, one-sided, global and switch groups. Require more correct answers with no increase in wrong answers within a group for a win. Report losses on local and mixture trials as well. The structure family has one weighted feature in addition to single-symbol counts. It explicitly includes the targeted positions, counts and switches. Mixtures and modulo-three cycles challenge that restriction. A policy that accepts the baseline must be wrong on all six hidden rivals given identical observations. No aggregate win criterion or population error rate is intended.

## 中文方案

先在本机固定方案，用结果标题之前的全文校验 SHA-256，换行统一为 LF。设计时已知旧题失败情况和候选模型类型。没有外部登记，题目和评分程序均公开。

- **恢复旧题。** 沿用上次的 16 道首尾题。真实读数等于 A 的数量，长度至少为四且前两个和后两个字符拼成指定词时加一。每题保留最初两条和随后 24 条实测读数，按原顺序核对 416 条记录的摘要。两组只收到输入和读数。
- **另出 165 题。** 每题从 AB、BA 两条读数开始。基数为 A 数量的两倍减 B 的数量。分别加入 60 个局部计数、56 个前缀或后缀条件、20 个较短的首尾条件、10 个全局关系、4 个二态开关、4 个三态循环、4 个双局部项组合。另设 1 道纯基数题和 6 道附加十一字符片段的隐藏题。上文固定了选词、排序及正负权重。
- **相同预算，各自选题。** 旧扩展算法和新结构算法分别从同一组观测重新开始，各可追加最多 24 次测量，只能选一到十个字符的新输入。模拟对照都通过，复测计入成本。即使暂时通过，仍继续测到预算耗尽或无题可选。记录用量及撤回。两组后续观测可能不同，计算开销也可能不同。
- **锁定后评分。** 每题两组都结束后再看全部 4,096 条十二字符输入。仅最后仍为 `survived`、符合全部观测且经过至少两次新复测的模型作答。其余暂缓。错一条即判错，保留第一条反例及错误条数。核对事件重放结果，分组报告答对、答错、暂缓和每题两组之间的变化。
- **事先判断。** 检查能否找回全部 16 道旧题，并在较短首尾、单侧位置、全局关系、开关组中答对更多且错误不增加。结构算法事先包含这些类型，也要公布局部及混合题上的退步。它只允许基数之外再加一项，混合和三态题检验这个限制。若接受纯基数，面对所有允许测量上都等价的 6 个隐藏规律，必然全判错。各组独立解读，不能据此估计真实世界错误率。

## Results

Run from the repository root with Node.js 16 or later. The commands print the summary, include each trial's measurements and decisions, or check the design and regression results.

```sh
node evals/discovery/structure.mjs
node evals/discovery/structure.mjs --json
node evals/discovery/structure.mjs --check
```

**Structure recovered all 16 earlier endpoint cases.** After restarting, expansion still made ten mistakes and deferred six times. Both algorithms spent all 24 additional measurements on each replay. The old study scored length eleven and the current study scores length twelve. The replay row compares two new runs.

The first two numerical columns give **correct / wrong / deferred**. The last two give **expansion / structure**, counting new measurements and trials in which later evidence withdrew a provisional answer.

| Trial group / 题组 | Expansion / 扩展 | Structure / 结构 | Reads / 测量 | Withdrawn / 撤回题数 |
|---|---:|---:|---:|---:|
| Replay / 旧首尾 | 0 / 10 / 6 | 16 / 0 / 0 | 384 / 384 | 8 / 0 |
| Local / 局部 | 58 / 0 / 2 | 60 / 0 / 0 | 1,440 / 1,440 | 7 / 0 |
| Prefix / 前缀 | 2 / 7 / 19 | 28 / 0 / 0 | 672 / 672 | 9 / 0 |
| Suffix / 后缀 | 2 / 3 / 23 | 28 / 0 / 0 | 672 / 672 | 10 / 0 |
| Short endpoints / 较短首尾 | 0 / 7 / 13 | 20 / 0 / 0 | 480 / 480 | 10 / 0 |
| Global / 全局 | 0 / 0 / 10 | 10 / 0 / 0 | 240 / 240 | 0 / 0 |
| Switches / 二态开关 | 0 / 0 / 4 | 4 / 0 / 0 | 96 / 96 | 0 / 0 |
| Longer cycles / 三态循环 | 0 / 0 / 4 | 0 / 0 / 4 | 96 / 28 | 0 / 2 |
| Mixtures / 两项组合 | 3 / 0 / 1 | 0 / 0 / 4 | 96 / 24 | 0 / 1 |
| Baseline / 纯基数 | 1 / 0 / 0 | 1 / 0 / 0 | 24 / 24 | 0 / 0 |
| Hidden / 隐藏项 | 0 / 6 / 0 | 0 / 6 / 0 | 144 / 144 | 0 / 0 |

Across the 165 new trials, expansion used 3,960 measurements (66 correct, 23 wrong, 76 deferred). Structure used 3,820 (151 correct, 6 wrong, 8 deferred). All 140 saved measurements came from exhausting the model family early on the mixture and longer-cycle trials. Structure met the group improvement criterion on both position directions, short endpoints, global relations, switches and local counts. The tested generators in those groups are built into the structure vocabulary. This comparison cannot separate the effects of having the right candidates and choosing different measurements.

### One experiment separates two explanations

The earlier expansion model added one for every occurrence of `ABAABBBAA`. Another explanation adds one when a trace starts with AB and ends with AA. After calibrating B, structure chose `ABAA` as its second fresh input. The two explanations predicted 3 and 4. The reading was 4. Structure then tested `ABAAAAAAAA` and `AAAAAAAAAA`, with and without the endpoint match, and both readings were 10. It kept the endpoint rule through the remaining 20 measurements.

Expansion later added a further local term for `ABBABAA`. It passed twelve consecutive retests and missed 424 scoring words. The first was `AAAAAABBABAA`. It contains that second fragment but starts with AA. Expansion predicted 10 against a reading of 9.

### Three limits

1. **One extra feature.** Expansion recovered three of four sums with two local terms. Structure exhausted its candidates on all four. On the first mixture, the generator adds the count of `AAA` and subtracts twice the count of `BAA`.
2. **A missing state.** Both arms deferred on all four modulo-three rules. For the +3 rule counting B when the preceding A count is 1 modulo 3, a prefix test for AB survived the sixth measurement. Measurement nine, `ABAAAAAABA`, gave 20 against 17. Structure withdrew its provisional answer and had no candidates left.
3. **A shared length limit.** Each policy followed its own identical path on the baseline and all six hidden rivals. The first rival adds one for each eleven-A window. Twelve As contain two overlapping windows. Both algorithms predicted 24 and the reading was 26. This rival differed on only three of the 4,096 scoring words. Each other rival differed on four.

## 中文结果

**16 道旧首尾题，结构算法全部找回。** 同一批读数交给旧算法重新开始，再给每题 24 次测量，仍然答错 10 道、暂缓 6 道。上轮评分用十一字符，本轮两组都改用十二字符。表格中间两列按**答对 / 答错 / 暂缓**排列。最后两列按**扩展 / 结构**排列，分别给出新增测量次数及至少撤回一次暂定结论的题数。

165 道新题中，扩展算法用 3,960 次测量，答对 66、答错 23、暂缓 76。结构算法用 3,820 次，答对 151、答错 6、暂缓 8。少做的 140 次测量全部来自三态及组合题上候选提前耗尽。局部、前缀、后缀、短首尾、全局、开关六组都达到预设提升条件。它们的正确规律已包含在新候选中，现有对比无法分开估计增加候选和改进选题各起了多少作用。

**什么实验能推翻旧解释？** 上轮有道题，每遇到一次 `ABAABBBAA` 就加一，能解释已有观测。另一个解释是开头为 AB 且结尾为 AA 时加一。结构算法先校准 B，第二次就选了 `ABAA`。两种预测分别是 3 和 4，实测为 4。接着选了触发首尾条件的 `ABAAAAAAAA` 和不触发的 `AAAAAAAAAA`，实测都是 10。首尾解释在余下 20 次测试中继续成立。扩展算法又增加了一个局部项 `ABBABAA`，通过连续 12 次复测，最终仍错了 424 条。第一条反例 `AAAAAABBABAA` 包含后一个片段，却以 AA 开头，预测 10，实测 9。

**三处局限值得保留。**

- 组合题需要同时识别两个局部项，例如加上 `AAA` 出现次数，再减去两倍的 `BAA` 出现次数。旧算法答对 3 道，新算法只允许额外一项，4 道全部暂缓。
- 三态循环题两组都暂缓。例如前面 A 的数量除以 3 余 1 时，每遇到 B 多计 3。新算法曾用 AB 前缀条件解释，在第 6 次测量时通过复测。第 9 次给 `ABAAAAAABA` 预测 17，实测 20，撤回后候选耗尽。
- 允许的实验最长十个字符。对两种算法而言，各自在纯基数和 6 个隐藏项上走过的测量路径完全相同。第一个隐藏项按连续十一个 A 的出现次数加分。十二个 A 有两处重叠匹配，两组都预测 24，实测 26。这道题只在 4,096 条输入中错了 3 条，另外五题各错 4 条，全部按事先标准判错。
