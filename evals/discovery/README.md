# Does the choice of observation change the forecast?

[中文](#中文) · [Sequence lab](../../docs/discover.html) · [Archived solver](solver-0.15.0.mjs) · [New study of representations](adapt/README.md)

The current replay imports a byte-identical copy of the original solver. Only the import locations and their corresponding manifest paths and runner hashes changed. The [original files](https://github.com/263311487-ux/falsify/tree/37e1063492069d651ba2883279c13118765de986/evals/discovery) and the unchanged first reports remain available.

**On 20 fresh sequences, probing farther turned two wrong forecasts into deferrals. Both strategies got the same six cases right.** The first study found no benefit from ranking the observations.

## Two paired studies

Each strategy saw the same integer prefix and could request up to two distinct readings among the next four positions. The fifth and sixth positions after the prefix were reserved for scoring. When no rules survived, either strategy could expand the search once if eligible. With no survivors after that, it stopped. A strategy answered only if all surviving forecast groups agreed on both held-out values. Both values had to be exact and in order. Each row counts one pass over the indicated cases.

| Cases | Strategy | Correct | Wrong | Deferred | Readings | Expansions |
|---|---|---:|---:|---:|---:|---:|
| First 12 | Earliest | 8 | 1 | 3 | 21 | 4 |
| First 12 | Ranked | 8 | 1 | 3 | 21 | 4 |
| Same 12, development replay | Farther | 8 | 0 | 4 | 21 | 5 |
| Fresh 20 | Ranked | 6 | 2 | 12 | 31 | 13 |
| Fresh 20 | Farther | 6 | 0 | 14 | 31 | 15 |

**First study.** Ranked selection favored the observation guaranteed to eliminate the most forecast groups, then the best possible elimination, then the earliest index. It needed more correct pairs than always taking the earliest index. Wrong answers and deferrals both scored zero. The two strategies chose identical positions in all 12 cases, so the criterion failed.

- **M08** began with 11, 18, 25, 32, 39, 46. The next reading was 3 against a forecast of 53. Expanding the search yielded two predictions for the following term, −290 and 10. The fresh reading of 10 favored adding seven modulo 50. The held-out pair was correctly predicted as 31, 38.
- **M10** began with 1, 3, 6, 10, 15. Both 21 and 28 fit the triangular numbers. In this case each row added at most seven tiles. Both strategies answered 55, 66. The actual pair was 49, 56.

[Design](design.json) · [Prefixes](public.json) · [Generators and values](hidden.json) · [First run](first.json)

**Follow-up.** M10 prompted a new [selection rule](../../bin/discover-choice.mjs). After a matching test since the last fit, if all surviving groups agree at every eligible position, probe the farthest available one. Otherwise use the original ranking. On the development replay this changed the choices in eight cases. M10 gave 42 at position 9 against a forecast of 45, so the solver deferred. This replay helped explain the change and was excluded from the fresh score.

The new criterion required fewer wrong pairs with at least as many correct pairs on **20 fresh cases**. It was met. Eight cases had different queries, with two changes of verdict. Both became deferrals.

- **N09** ran out of ribbon. At position 10 the forecast was −3 meters and the reading was 0. Ranked selection had answered −16, −29 for a target of 0, 0.
- **N12** grew by a quarter with each increase rounded up. At position 9 the forecast was 283 and the reading was 288. Ranked selection had answered 347, 422 for a target of 360, 450.

[Follow-up design](followup/design.json) · [Fresh prefixes](followup/public.json) · [Generators and values](followup/hidden.json) · [Replay and fresh results](followup/first.json)

## What was fixed and what was visible

Separate sessions of the same model family supplied synthetic cases. The implementer saved each design, scoring code and solver locally before opening that batch. The [first runner](replay.mjs) checks hashes of its own code, the solver and the first batch. The [follow-up runner](followup.mjs) checks its code, the solver, the selection rule and the original batch. The new data files are outside the follow-up design's hash list. [Replay tests](../../tests/discover-eval.mjs) pin them after collection and check the four pairs sharing a prefix. Local hashes check consistency and cannot establish timing.

The runner loads all values in one process. The solver gets the prefix and only the readings it requests. One fixture supplies all readings in a case. A fresh position does not provide independent replication. All files are now public. This small, adaptive exercise has no external blinding. Some cases deliberately share prefixes. It measures exact forecasts on these examples and gives no estimate of general scientific ability or reliability on new tasks.

Run from the repository root with Node.js 16+ to reproduce the two reports offline. In the second report, `replay` covers development cases and `fresh` covers the new ones. A paired `tied` result tracks equal credit for correctness, so it includes a wrong answer changing to a deferral.

```sh
node evals/discovery/replay.mjs --json
node evals/discovery/followup.mjs --json
```

## 中文

**在 20 道新题上，较远位置复测把两道错答变成了暂缓。两种策略答对的仍是同样的 6 道题。**

每题给出一段整数数列。两种策略各自从接下来的四项里选至多两项观测，每项只查一次。再往后的两项留作评分。候选全部失效时，条件允许就扩大一次搜索范围，仍无候选则停止。只有剩余各组对留出的两项都达成一致才作答，按顺序两项全对才得分。每种策略在每批题上只跑一遍。

| 题目 | 策略 | 答对 | 答错 | 暂缓 | 观测次数 | 扩大搜索次数 |
|---|---|---:|---:|---:|---:|---:|
| 首轮 12 题 | 顺序观测 | 8 | 1 | 3 | 21 | 4 |
| 首轮 12 题 | 按区分能力排序 | 8 | 1 | 3 | 21 | 4 |
| 同 12 题开发回放 | 较远位置复测 | 8 | 0 | 4 | 21 | 5 |
| 新 20 题 | 按区分能力排序 | 6 | 2 | 12 | 31 | 13 |
| 新 20 题 | 较远位置复测 | 6 | 0 | 14 | 31 | 15 |

[首轮设计](design.json)要求排序策略比顺序观测答对更多题，答错和暂缓都得零分。排序优先看最少能排除几组预测，再看最多能排除几组，平手取较早位置。两种策略在 12 题上选择的位置完全相同，未达到改进目标。

- **M08** 的前六项是 11、18、25、32、39、46。预测 53，实测 3。扩大搜索后，对下一项的预测分成 −290 和 10。新读数 10 支持每次加七再对 50 取余，留出的 31、38 都预测正确。
- **M10** 的前五项是 1、3、6、10、15。接着测到的 21、28 也符合三角数规律。实际每行最多增加七块砖，两种策略都答了 55、66，正确答案是 49、56。[首轮逐题记录](first.json)

看过 M10 的错误后才设计[第二轮](followup/design.json)。如果最近一次拟合后已有一次检验命中，且剩余各组在每个可测位置都没有分歧，就改测最远的可测项。其他情况沿用原排序。回放旧题时，8 题改变了观测位置。M10 的第 9 项预测 45，实际 42，系统转为暂缓。旧题只用于开发回放。

第二轮要求在 20 道新题上减少错答，同时答对数不能下降。结果达到这一目标。8 题改变了观测位置，其中 2 题从答错转为暂缓，其余结论不变。

- **N09** 的缎带用完了。第 10 项预测 −3 米，实际 0 米。原排序给出的答案是 −16、−29，正确答案是 0、0。
- **N12** 每次增加四分之一，增量向上取整。第 9 项预测 283，实际 288。原排序给出的答案是 347、422，正确答案是 360、450。[回放与新题记录](followup/first.json)

两批合成题由同一模型家族的不同会话提供。每次打开该批题目前，开发者先在本地保存设计、评分程序和求解器。首轮校验包含首批题，第二轮校验包含原题和新增策略，未将新题文件列入设计中的校验清单。[回放测试](../../tests/discover-eval.mjs)在收集后补录了新题文件的校验值，并核对了四对共享前缀的题目。校验值无法证明保存时间。评分程序在同一进程读入全部答案，求解器只收到前缀和自己选择的读数。同一题的读数来自同一个生成器，换一个位置仍然缺少独立来源的复核。所有题目现已公开，未经过外部盲测。样本小，部分题目刻意共用前缀，第二轮根据首轮结果设计。这里的成绩不能外推到一般科学研究。

在仓库根目录用 Node.js 16 或更新版本运行上方两条命令即可离线复跑。第二份报告的 `replay` 是旧题回放，`fresh` 是新题。配对统计中的 `tied` 按是否答对计算，答错变为暂缓也算同分。
