# Which failures can new counting terms repair?

[中文](#中文) · [Run the comparison](expansion.mjs) · [Previous round](revision.md)

## Design

This plan was fixed locally before scoring the new comparison. The script checks the SHA-256 of everything above the results, with LF line endings. There was no external registration. The designer knows the earlier results, the five-symbol challenge and the new generator types.

- **Replay.** Use every case from `revision.mjs --json`. Keep its `history.records` and the adaptive arm's `probes` and `trial`, in order, including readings that refuted predictions. Feed the planners only the trace and value of each observation. Never feed them a generator, group, outcome, scoring witness or other scoring data. Report the 232 original, 208 triple, 416 quadruple and 832 quintuple generators separately. Subdivide the last group by the prior 78 wrong answers and 754 deferrals. Re-score the prior adaptive decisions with no new tests for context.
- **New trials.** Start each with just `AB` and `BA`. The base reading counts A. Add the overlapping count of a word with weight +1 or +2, crossing both weights with every binary word of length five or six (32, 32, 64 and 64 trials). The 32 weight-one, width-five generators also occur in the replay with different histories. Keep the new trials separate. Include 16 endpoint rules adding one for traces of length at least four whose first two and last two symbols concatenate to a specified four-symbol word. Include the base alone, and 16 hidden rivals adding one per occurrence of seven As followed by a specified four-symbol word. These last additions vanish on every allowed probe.
- **Equal access.** Both new arms receive the same ordered observations. Ask `expandMeasurement` for each next input until 24 new measurements or no recommendation. Keep testing even after two successful retests. Require distinct new inputs with one to ten symbols. Every simulated control passes. Charge all measurements, including retests, to both arms. This comparison holds observations fixed to the expansion policy. It cannot isolate the merits of different probe policies or equalize computational costs.
- **Enumeration.** As a strong comparator, widen the catalog again to every signed sum of one or two distinct pattern counts through width five plus all original rules, giving 7,848 distinct expressions. Keep every exact fit. Require one sole fit followed by two or more fresh matches among the new observations, with no subsequent failure. All 1,688 replay generators are in this catalog.
- **Expansion.** Use the final report only. Accept a model only at `survived`, requiring two fresh matches after selection. Check that the model reproduces all accepted readings. Count every other final status as deferred. Record any time a provisional survivor later loses that status.
- **Scoring.** Freeze both decisions before evaluating them on all 2,048 binary words of length eleven. Count an answer as correct only with exact agreement everywhere. Otherwise count one wrong answer, showing its first failure. Retain deferrals in all denominators. Report paired transitions for each group. The previous scoring grid used length ten. Its labels never enter the new observations.
- **Expectations.** Test whether expansion repairs all 78 old errors and whether it recovers at least one weight-two, width-six generator. Credit a gain over enumeration in a group only for strictly more correct answers without more wrong ones. Neither arm can distinguish the base from its 16 hidden rivals using these measurements. A correct decision on the base could coexist with 16 false survivors. These related, deterministic challenges do not estimate error rates in the field.

## Results

Run from the repository root with Node.js 16 or later. The first command prints summary counts and paired transitions. The second includes all histories and new probes, final decisions and the first scoring failure per wrong answer. The third checks the design, prior observation logs, previous error identities and fresh results.

```sh
node evals/discovery/expansion.mjs
node evals/discovery/expansion.mjs --json
node evals/discovery/expansion.mjs --check
```

A new probe may coincide with a length-ten input that was scored in the earlier study. Its reading comes from a fresh query to the same deterministic generator. Both arms get the value at once. No earlier scoring result selects the probe or counts as a new reading. Only length eleven is held out here.

Each cell gives **correct / wrong / deferred**. The two indented rows subdivide the quintuple group.

| Replay | Prior decision | Enumeration | Expansion |
|---|---:|---:|---:|
| Original | 232 / 0 / 0 | 232 / 0 / 0 | 232 / 0 / 0 |
| Triple | 208 / 0 / 0 | 208 / 0 / 0 | 208 / 0 / 0 |
| Quadruple | 416 / 0 / 0 | 416 / 0 / 0 | 416 / 0 / 0 |
| Quintuple | 0 / 78 / 754 | 832 / 0 / 0 | 832 / 0 / 0 |
| ↳ Prior errors | 0 / 78 / 0 | 78 / 0 / 0 | 78 / 0 / 0 |
| ↳ Prior deferrals | 0 / 0 / 754 | 754 / 0 / 0 | 754 / 0 / 0 |

**Both arms repaired all 78 errors.** The old `+AABB` predicted zero on eleven As when counting `AAAAA` should give seven. Both arms recovered `+AAAAA`. Expansion used the readings for five As, four As twice, and three As to determine the coefficient as `1 − 0 − 0 + 0 = 1`. The prior decisions used no new tests. Every trial in both new arms used all 24 additional readings. Their tie on all 1,688 cases prevents attributing the repairs specifically to expansion.

| New trials | Enumeration | Expansion | Trials with a withdrawal in expansion |
|---|---:|---:|---:|
| Width five, weight one | 32 / 0 / 0 | 32 / 0 / 0 | 0 |
| Width five, weight two | 0 / 0 / 32 | 32 / 0 / 0 | 0 |
| Width six, weight one | 0 / 0 / 64 | 57 / 0 / 7 | 24 |
| Width six, weight two | 0 / 0 / 64 | 57 / 0 / 7 | 24 |
| Endpoint rules | 0 / 5 / 11 | 0 / 10 / 6 | 9 |
| Base alone | 1 / 0 / 0 | 1 / 0 / 0 | 0 |
| Hidden rivals | 0 / 16 / 0 | 0 / 16 / 0 | 0 |

The gain criterion held for weight two at width five and for both width-six groups. These generators lie outside the comparator's catalog. The expansion policy deliberately favors previously unseen five-, six- and seven-symbol windows. Only final outcomes count. A withdrawal means that a later reading revoked at least one earlier `survived` decision on that trial.

**Why keep testing?** For `+A+2*AAAAAA`, counting only A passed its second retest at measurement 9. At measurement 11 the input `BABBAAAAAA` gave 9 against a prediction of 7. The shorter readings forced a weight of `8 − 5 − 5 + 4 = 2` for `AAAAAA`. The revised model passed its second fresh retest at measurement 23 and got all 2,048 scoring inputs right.

**Five extra mistakes.** Neither arm solved any endpoint trial. Expansion made five mistakes that enumeration deferred on, in addition to five shared errors. Consider the rule that adds one if the trace starts with AB and ends with AA. Expansion counted every occurrence of `ABAABBBAA` instead. Its model survived three retests but missed 136 scoring words. On `AAABAABBBAA` it forecast 8 when the reading was 7. The word contains that fragment but begins with AA.

## Shared blind spot

The base counts A. The first hidden rival adds the count of eleven consecutive As. On every input up to length ten the added count is zero. Even an adaptive policy gets the same readings on the base and every hidden rival, so it can follow exactly the same path. The script checks that the paths coincide in this run. On eleven As the base reads 11 and the first rival reads 12. The other 15 rivals each diverge on a different word. This test deliberately isolates the restriction on probe length.

## 中文

方案在本机跑分前固定，没有外部登记。已知上轮结果、五字符挑战和新增题型。前面三条命令依次输出汇总、逐题记录和回归检查。

**两种方法读取完全一样的数据。** 先保留上轮主动组实际读过的探索与复测记录，包括推翻旧预测的读数。再由扩展算法每题选最多 24 条新输入，每次测得的数值同时交给两组。对照组穷举 7,848 条公式，包含全部 1,688 道旧题的真实规律。只有唯一候选留下且又通过至少两次新检验，才保留对照组答案。扩展组仅在最后仍为 `survived` 时作答。两组允许继续检验并撤回先前的结论。

本轮选题最长十个字符，可能重新测到上轮十字符评分集中的输入。旧评分结果没有传入选题。两组都锁定答案后，再用全部 2,048 条十一字符输入独立评分。全部吻合才计对，一条不符就计错，暂缓仍计入总题数。

第一张表从左到右依次是上轮结论、穷举组、扩展组的**答对 / 答错 / 暂缓**。最后两行拆分了上一行的 832 道题。第二张表是新增试验，两组都从 `AB` 和 `BA` 两条读数开始。其中五字符、权重一的 32 道题与上轮使用相同的真实规律，起始信息不同。所有题目均为构造题，结论只适用于这里的选题方式和有限评分范围。

- **上轮的 78 个错解，两组都纠正了。** 两组每题都增加了 24 次测量。上轮结论沿用原有读数。全部 1,688 道旧题两组打平，不能把修复归功于扩展算法本身。
- **五字符权重二、六字符权重一和二这三组，扩展组达到预设提升标准。** 这三组真实规律都超出了穷举组的目录。扩展组优先覆盖尚未见过的五、六、七字符片段。128 道六字符题里有 48 道曾撤回通过复测的模型。例如只数 A 的公式在第 9 次新测量通过复测，第 11 次给 `BABBAAAAAA` 预测 7，实际为 9。缩短输入后，得到六连 A 的权重 `8 − 5 − 5 + 4 = 2`，修正后的模型在第 23 次新测量再次通过复测，最后 2,048 条评分输入全部预测正确。
- **16 道首尾规则题，两组都没答对。** 扩展组比穷举组多错 5 道。例如真实规律在开头是 AB 且末尾是 AA 时多算一次，扩展组却对每个 `ABAABBBAA` 加一。三次复测都吻合，评分时错了 136 条。第一条 `AAABAABBBAA` 以 AA 开头，预测 8，实际 7。
- **16 个在允许的实验范围内无法区分的竞争者，两组都误判了。** 只数 A，与再加上一个指定十一字符片段的出现次数，对所有十字符以内的输入都给出相同读数。第一个竞争者在十一个 A 上给出 12，两组却都预测 11。它们各自只错了 2,048 个输入中的一个，仍按事前标准计为错误。
