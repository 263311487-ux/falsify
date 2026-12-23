# Can a wider search repair a false survivor?

[中文](#中文) · [Reproduce](revision.mjs) · [Original experiment](measure.md) · [Matched pair](blind-pairs.md)

## Design

The previous matched pair left 144 incorrect rules standing on four-symbol generators. Those results motivated this experiment. This plan was written locally before scoring the new comparison. The checksum covers this section and the title with LF line endings. There was no external registration.

- **Generators.** Reuse all 232 original signed sums of one to three distinct symbol or adjacent pair counts, all 208 generators with a triple and all 416 with a quadruple. Add all 832 signed five-symbol counts alone or with one signed original symbol or pair count. Count every matching position, including overlaps. Keep the four groups separate. Also report the subset of 144 old errors within the quadruples, identified using the original 95 scoring inputs. Subset membership never influences a probe.
- **Common history.** Replay the [adaptive procedure](measure.md) for each generator, including the new group. Measure `AB`, `BA`, three fresh adaptive probes of length at most four (first unseen in length then alphabet order on exhaustion), then `ABBAAB` for everyone. Only a sole shortest rule passing that last check gets the two extra measurements `AAABBABB` and `AABAABBB`. Keep all readings, including failures. The **unchanged** baseline keeps that rule only if both extra predictions were right. It spends no new reads. Re-score it on the new grid for context.
- **Revision.** Both new schedules use the same 1,960 expressions. Keep the original family and add every signed sum of one or two distinct pattern counts of lengths one through four, removing duplicates. Give the planner only the observations, never generator labels. Allow six new distinct inputs of length one through eight. Stop early on zero fits or no eligible next probe. Keep probing even after finding a sole fit if possible. Report discovery and validation costs separately.
- **Fixed.** Select six length-eight words before measuring any generator, excluding the previous pair. At each step prefer the most previously uncovered four-symbol patterns across the selected words, aiming to cover all 16. Break ties by grouping the 1,960 expressions by predictions on `AB`, `BA`, `ABBAAB`, previous selections and the proposed word. Minimize the sum of squared group sizes, then the largest size, then choose the first word in alphabet order. This comparator knows the search space.
- **Adaptive.** Take each recommendation from `reviseMeasurement`, including retests, with current readings as records. It tries to split competing fits and tests a sole fit with a preference for unseen five-symbol contexts. This preference was designed with knowledge of the type of stress test. These are constructed challenges with known structure.
- **Validation.** Lock a rule only if exactly one expression fits every observation. Require both fresh predictions on `AAAABABBB` and `BBBBABAAA` to match. Defer on no fit, a tie or any miss. Never refit after validation.
- **Scoring.** A retained rule must predict all 1,024 binary words of length ten exactly to count as correct. A single miss counts as wrong. Report the first failing input. Include deferrals in each denominator. Compare paired outcomes. The criterion for a gain from adaptive selection in each group is strictly more correct answers than fixed selection without an increase in wrong answers.
- **Scope.** Each expression gets one vote. Related expressions and repeated inputs do not provide independent trials. Budgets count measurements, without equalizing input length or computation. This tests exact deterministic readings on one finite grid. It cannot measure AI performance, establish a general law or estimate real-world error frequencies.

## Results

Run from the repository root with Node.js 16 or later. The default prints totals and fixed-to-adaptive transitions. Use `--json` for the observations, decisions and first failures. The regression check also compares the two replay implementations on the original 856 generators, verifies the identities of the previous 144 errors and independently enumerates all fits at each final decision.

```sh
node evals/discovery/revision.mjs
node evals/discovery/revision.mjs --json
node evals/discovery/revision.mjs --check
```

Each cell gives **correct / wrong / deferred**. The indented subset is already included in the preceding row.

| Generators | Unchanged | Fixed revision | Adaptive revision |
|---|---:|---:|---:|
| 232 original | 232 / 0 / 0 | 232 / 0 / 0 | 232 / 0 / 0 |
| 208 with a triple | 0 / 0 / 208 | 198 / 0 / 10 | 208 / 0 / 0 |
| 416 with a quadruple | 0 / 144 / 272 | 396 / 0 / 20 | 416 / 0 / 0 |
| ↳ 144 previous errors | 0 / 144 / 0 | 144 / 0 / 0 | 144 / 0 / 0 |
| 832 with a quintuple | 0 / 528 / 304 | 0 / 224 / 608 | 0 / 78 / 754 |

The fixed inputs were `AAAABBBB`, `AABABAAA`, `BBBABBAA`, `AAAABAAB`, `BBBBAAAA` and `AABABBBA`. Together they cover all 16 four-symbol patterns. Both schedules corrected every one of the previous 144 errors. Adaptive selection met the gain criterion on triples and quadruples only, resolving 10 and 20 ties respectively.

For example, `+AAAA+A` fooled the previous pair. The old rule `+A` predicted 4 on each input and both readings were 4. During revision, the adaptive readings `ABABAAAA=7`, `ABABAB=3` and `AAAA=5` narrowed 13 possibilities to `+A+AAAA`. That rule passed three further discovery probes, both validations and the scoring grid. On ten As it predicts 17, including seven overlapping runs of four. The old rule predicted 10.

**An error created by revision.** On the five-symbol challenge neither schedule gave a single correct answer. Adaptive selection deferred on 198 fixed errors, made 52 errors where fixed deferred, shared 26 errors and shared 556 deferrals. For `+AAAAA` both the old and fixed procedures deferred. The adaptive probe `AAAAABBA` produced 1. It contains both `AAAAA` and `AABB` once. After six probes the sole fit was `+AABB`. Both validation traces yielded the predicted zero. On ten As this formula gives 0 while the true answer is 6.

New discovery reads and validation reads across each group are shown separately below. Both revision schedules had the same maximum budget. The unchanged results use only the common history.

| Generators | Fixed discovery | Fixed validation | Adaptive discovery | Adaptive validation |
|---|---:|---:|---:|---:|
| Original | 1,392 | 464 | 1,392 | 464 |
| Triples | 1,248 | 396 | 1,248 | 416 |
| Quadruples | 2,496 | 792 | 2,496 | 832 |
| Quintuples | 4,224 | 596 | 3,564 | 184 |

## 中文

上次配对检验漏掉了 144 个错解。这次把搜索范围从 232 个公式扩大到 1,960 个，原有公式全部保留，另允许把长度一至四的不同片段选一到两种，分别加减其出现次数。重叠也计数。方案在本机跑分前锁定，未在外部登记。主动组在只剩一个解时优先测尚未见过的五字符片段，设计时已知压力测试会用五字符规律。

每题重放 `AB`、`BA`、原先三次主动测量和 `ABBAAB`。只有唯一最简公式通过最后一次检验，才追加上一轮的两条配对实测。失败记录也保留。原方案沿用通过检验的旧公式。两组修正方案各有最多六次新测量，固定组事先选出覆盖全部 16 种四字符片段的六条输入，主动组按已有读数逐步决定下一条。只剩一个完全吻合的公式才锁定，之后必须在两条九字符新输入上都预测准确，失败就暂缓。最后用全部 1,024 条十字符输入检验，一次不符就计错。

上面第一张表依次列出原方案、固定组和主动组的**答对 / 答错 / 暂缓**。144 个旧错例已包含在 416 道四字符题中。第二张表列出各组实际使用的新增探索和复测次数。

- 两组都纠正了原先 144 个错误。例如 `+AAAA+A` 曾被误判成只数 A。主动组测得 `ABABAAAA=7`、`ABABAB=3`、`AAAA=5`，将 13 个候选缩小到唯一解。十个 A 含七个重叠的四连 A，正确读数是 17，旧公式只预测 10。
- 相比固定组，主动组在三字符和四字符题中分别多答对 10 道和 20 道，错误数没有上升。只有这两组达到预设的提升标准。
- 五字符题中两组都没有答对任何一道。固定组误判的 198 道题在主动组得到暂缓，反过来有 52 道固定组暂缓的题被主动组误判。两组共同误判 26 道、共同暂缓 556 道。
- 例如真实规律只数 `AAAAA`。原方案和固定组都暂缓，主动组在 `AAAAABBA` 上测得 1，但其中 `AAAAA` 和 `AABB` 都恰好出现一次。六次测量后只剩下 `+AABB`，两次复测也都正确预测为零。换成十个 A，实际读数是 6，它仍预测零。

这里验证的是程序在构造题和有限输入上的行为。题目共享规律，测量次数上限相同，输入长度和计算成本可以不同。不能据此推算真实场景的错误率或宿主 AI 的能力提升。上方三条命令分别输出汇总、逐题记录和回归检查结果。
