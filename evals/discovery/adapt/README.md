# Does changing the representation help?

[中文](#中文) · [Design](design.json) · [Inputs](public.json) · [Generators and answers](hidden.json) · [First run](first.json) · [Matched replay](matched.json)

**On 20 synthetic sequences the additional rules gave seven more exact answers, all on cases previously deferred.** Five used repeating increments and two used rounded ratios. No improvement in general agent reasoning was tested.

| Experiment | Search | Correct | Wrong | Deferred | Readings | Expansions |
|---|---|---:|---:|---:|---:|---:|
| Initial | Standard | 8 | 0 | 12 | 19 | 13 |
| Initial | Additional representations | 15 | 0 | 5 | 33 | 13 |
| Matched replay | Standard | 8 | 0 | 12 | 40 | 13 |
| Matched replay | Additional representations | 15 | 0 | 5 | 40 | 13 |

A separate session in the same model family generated 20 cases with 8–12 known terms each. The request included cycles with drift, changes of regime and three pairs with identical prefixes. The implementer received the file hashes and fixed the design, [runner](run.mjs) and [solver](../../../bin/discover.mjs) locally before reading the values. Hashes cannot prove chronology. All values are loaded in one process. The solver sees only the prefix and the readings requested so far.

Each strategy could request at most two of the next four positions, using the same ranking and farther retest. Both expanded once when the search ran out of candidates and expansion was possible. The second search also tried transformations. Only groups agreeing on both reserved positions five and six after the prefix could answer, with at least one compatible reading since the latest fit. Both values had to be exact. The criterion was strictly more correct answers with no increase in wrong answers. This was met.

**Did extra readings explain the result?** Standard expansion often stopped before using the full allowance. After seeing the result we reran the same cases with both strategies always given positions one and four after the prefix, even without a surviving rule. This [retrospective control](matched.mjs) uses the archived 0.15 solver as baseline. It reproduced the same seven changes. It equalizes readings, not computation. It is no independent replication.

**T02** starts with 7, 18, 23, 30, 41, 46, 53, 64, 69. The increments cycle through 11, 5 and 7. Two new readings of 76 and 99 agree. The held-out values are 110 and 115. The numbers alone do not identify what is being counted. **T05 and T17** share all ten prefix values and every eligible test result (74, 80, 86, 92). Their targets differ (100, 106 versus 108, 114). Any deterministic strategy restricted to these observations must give the same answer to both. Neither search answered either case.

Reproduce from the project root with Node.js 16+. Keep this targeted sample separate from the [earlier studies](../README.md). The tasks deliberately include patterns the new solver can express. There was no external blinding, noisy measurement or host comparison.

```sh
node evals/discovery/adapt/run.mjs
node evals/discovery/adapt/matched.mjs
node tests/discover-eval.mjs
```

## 中文

**20 道新合成题中，多答对了 7 道。原方法在这 7 道上全部暂缓。** 其中 5 道靠周期增量，2 道靠比例取整。结果只反映此次规则搜索。

每题先给 8 至 12 项。接下来四项里最多测两项，再预测后面的两项。两组沿用相同的排序和远期复测策略，候选耗尽后各允许扩展一次。新方法额外尝试[几种描述方式](../../../docs/discover/README.md#中文)。最近一次拟合后至少有一次新观测吻合，而且剩下各组都对留出的两项达成一致，才允许作答。两项全对才得分。预定目标是答对更多题，且不增加错误。

原方法答对 8 道、暂缓 12 道，新方法答对 15 道、暂缓 5 道，两组均无错答。实际观测为 19 次和 33 次。原方法找不到候选时往往提前停止。得知结果后做了[事后对照](matched.json)，固定给两组看接下来的第 1、4 项，即使无候选也照常提供。各组都看到 40 次读数，答案仍有同样的 7 处改善。对照使用旧版存档，未匹配计算量，也没有增加独立样本。

T02 的前九项为 7、18、23、30、41、46、53、64、69。逐项求差能看到 11、5、7 循环。实测 76 和 99 与预测吻合，留出的 110、115 也都正确。仅凭这些数字无法知道原场景在统计什么。T05 与 T17 的前十项和允许观测的全部四项（74、80、86、92）都相同，留出的答案却分别是 100、106 和 108、114。任何只看这些观测的确定性方法都会给这两题相同答案。两种搜索都对这两道题暂缓。

出题来自同一模型家族的独立会话，要求中指定了带漂移的周期、阶段变化和三对相同前缀的样本。开发者先拿到文件校验值，固定评分办法与代码后才打开数据。校验值无法证明时间先后。程序在同一进程加载全部答案，求解器只接收前缀和已查询读数。样本有针对性，未做外部盲测，也未测各宿主模型的推理能力。请用上方命令复跑。
