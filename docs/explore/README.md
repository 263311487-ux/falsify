# Two explanations, one record

[中文](#中文) · [Offline lab](../explore.html) · [Alarm plan](alarm.json) · [Cache diagnosis](cache.json) · [Agent tool](../mcp.md#compare-hypotheses) · [Lean proof](lean.md)

An alarm stays silent at a displayed 79°C and sounds at 80°C and 81°C. Replaying those three events through the [trial scorer](../../bin/trial.mjs) gives **3/3**. Now let the sensor read 2°C low. The complete report still matches, but the first true temperature is 81°C. That silence was a missed alarm. A second judge reading the same log has no access to the missing fact.

## Run a simulation

Open `docs/explore.html` locally and choose **English**. Reread the log. Next check a reference probe at the same place and instant. Reset or undo between scenarios. Export your plan before a revision or reload. The page keeps changes in memory and makes no network requests.

| Probe bounds | What the measurement establishes | Compatible listed explanations |
|---|---|---|
| 78.8–79.2°C | Below 80°C | Accurate |
| 79–80°C | Undecided at the inclusive threshold | Accurate only |
| 79–81°C | Undecided | Both |
| 80.8–81.2°C | Threshold crossed | Reads 2°C low |
| 83–84°C | Threshold crossed | Neither. Revisit the assumptions and rivals. |
| Missing or failed control | No usable reading | Both, absent other evidence |

The judgments assume that the probe actually bounds the same quantity. A surviving explanation cannot fill in a missing measurement. Withdraw a source to see which claims lose support. If accepted references cannot simultaneously be right, inspect the setup before interpreting their disagreement.

Use Node.js 16+ from the checkout. The first command exits 2 because the question is still open. The second prints a pairwise audit using only the original predictions. The third replays a categorical example. The last two exercise the actual local scanner and the simulated alarm respectively.

```sh
node bin/falsify-skill.mjs --explore
node bin/falsify-skill.mjs --explore challenge docs/explore/alarm.json
node bin/falsify-skill.mjs --explore --file docs/explore/cache.json --json
node tests/explore-live.mjs --json
node tests/explore-alarm.mjs --json
```

In the [local experiment](../../tests/explore-live.mjs), identical ASCII lengths leave three counting rules viable. An emoji excludes counting code points. A Han character then excludes counting UTF-16 code units. A different heading passes at 65,536 UTF-8 bytes and fails one byte later. The six probes each have a shorter control. All twelve processes run the same CLI. Treat the result as a retrospective behavior check of that version.

## Preserve a failed prediction

Use new filenames in a fresh directory or working copy. The shell redirects below assume UTF-8. The CLI reads local files or one `-` stream, prints to stdout and never updates your files. The examples supply **simulated** readings.

```sh
node bin/falsify-skill.mjs --explore freeze docs/explore/alarm.json > start.json
node bin/falsify-skill.mjs --explore append start.json docs/explore/unexpected.json > failed.json
node bin/falsify-skill.mjs --explore --file failed.json
node bin/falsify-skill.mjs --explore revise failed.json docs/explore/fresh.json > new-round.json
node bin/falsify-skill.mjs --explore append new-round.json docs/explore/heldout.json > retest.json
node bin/falsify-skill.mjs --explore --file retest.json --json
```

The third command intentionally exits 1. At 83–84°C both original predictions fail. Two new proposals are a persistent 4–5°C offset and a transient one. For a new display reading of 75°C they predict 79–80°C and 75°C respectively. The second simulated reference gives 79.1–79.9°C. Only the persistent offset fits this second round. This does not establish the original cause. These public fixtures illustrate the sequence and cannot serve as blinded evidence.

To try a withdrawal, append [independent.json](independent.json) to `start.json`, then append [withdraw.json](withdraw.json) to that output. The earlier value is retained. Its exclusion and threshold judgment are retracted. [ambiguous.json](ambiguous.json) illustrates an inconclusive measurement.

- `template` prints the demo plan. `freeze` accepts a plan without observations. Each `append` adds one event to the current round. `revise` keeps prior rounds, requires an earlier attempt and starts an empty plan with no previously observed test or source IDs. Record a calibration failure in the affected round. For a retrospective change to a closed round, branch from that snapshot and retain both records.
- Snapshots contain the rounds and a SHA-256 checksum over their compact JSON in key order. Keep each original independently before revealing results. The checksum detects accidental edits. Anyone can recompute it. New identifiers cannot certify an unseen result or independent provenance. Raw plans and the editable page are replays.
- `--file` accepts either a plan or a snapshot. Snapshot results include round summaries and details of the latest round. Exit 1 means conflict or invalid input (stderr for errors), 0 means one candidate remains and any requested threshold is resolved, 2 means otherwise. Check the two judgments separately. Snapshot creation exits 0 when successful.

## Write a plan

Start with [alarm.json](alarm.json), [cache.json](cache.json) or [limit.json](limit.json). Every field shown in the first two examples is required except `target`. Use unique JSON keys and UTF-8 files up to 65,536 bytes, including any wrapper. Keep originals outside the working copy.

- Set `version` to 1. Give a question (1–500 characters), 2–12 hypotheses and 1–32 safe, authorized tests. Labels are 1–240 characters. IDs start with an ASCII letter and allow letters, digits, periods, hyphens and underscores, up to 32 characters. Use a distinct ID per hypothesis and per test.
- Give each test a cost (integer 1–1,000,000), source and one prediction per hypothesis ID. All predictions within a test are closed numeric intervals or all are sets of 1–32 distinct categories (nonblank strings up to 120 characters). Category matching is exact. Length limits use UTF-16 code units.
- Use finite numbers of magnitude at most 9,007,199,254,740,991. JSON numbers use JavaScript binary64. Prefer safe integer units. Rescale before parsing if rounding could change the decision. Use hard bounds that include uncertainty. Confidence intervals and probabilistic forecasts need a different decision rule.
- `independent` declares whether a test avoids the suspected failure. Group shared sources under the same ID. Do not vary independence for that ID. A shared channel, missing reading or unknown control cannot eliminate a rival. A failed control invalidates the whole source. The engine cannot audit the declarations themselves.
- Start `observations` at `[]`. Append one `{"test":"reference","control":"pass","value":[80.8,81.2]}` per measured test. Use `null` for missing data, a string for a category, or a pair of endpoints for a number. Control is `pass`, `fail` or `unknown`. An event `{"withdraw":"probe"}` revokes a previously observed source for the round. The history is recomputed under current validity. Save earlier snapshots to reconstruct prior beliefs.
- Optional `target` lists direct independent test IDs and an inclusive `atLeast` threshold. These tests must predict the same quantity, interval by interval, in the same units. Their accepted bounds must intersect jointly. Other tests are checked separately. The engine cannot infer unlisted constraints across tests.
- Direct decisions are `reached`, `below`, `unknown` or `inconsistent`. If unknown, `target.next` names the highest ranked available direct measurement, even when no hypotheses differ. `target.dependencies` lists sources whose removal changes that answer. Separately, top-level `dependencies` lists sources whose removal restores at least one rival.

## How the next observation is selected

The solver keeps listed explanations compatible with all usable evidence. It compares untried tests across the survivors. For each exact outcome predicted by at least one remaining rival, count the exclusions. Numeric tests examine both endpoints and the open segments between them. Categories use the union of predicted values. Rank by most exclusions in the worst case, then most in the best case, then lowest cost, then input order. A test with no possible exclusions cannot become `next`.

`guaranteed` and `possible` apply **only** to exact results in the predicted union with valid controls. Coarse evidence may eliminate fewer. An unexpected result may eliminate every rival. This is a one-step rule over supplied tests. It treats hypotheses equally and cannot infer feasibility, safety, action costs, expected utility or experimental precision.

| Model status | Meaning |
|---|---|
| `open` | Multiple rivals still fit and a test could discriminate. |
| `indistinguishable` | None of the remaining tests can distinguish these rivals. Seek a different measurement or finer precision. |
| `narrowed` | One listed candidate survives under the stated assumptions. |
| `conflict` | No listed candidate fits all accepted observations. Inspect the measurements and expand or revise the model. |

## Challenge the method

Expand **Before collecting evidence** in the offline lab. The `challenge` command also compares every pair from the starting plan. It ignores recorded observations. Disjoint predictions separate that pair for exact in-model results. Partially overlapping predictions leave some ambiguity. Identical predictions across all independent options reveal a blind spot. Check whether all disjoint predictions rely on a single source.

The audit generates isolated point, coarse, missing, failed-control, unknown-control and withdrawal cases where applicable. It samples first and last values per rival and tries a value outside the predicted sets. It checks exclusions and evidence use. It does not test the sensors. Exit 1 flags a check failure or invalid input, 2 flags any pair without a disjoint independent test, 0 means neither condition occurred. Synthetic checks share implementation assumptions. A separate [Python enumeration](../../tests/explore-oracle.py) checks 10,879 small plans. A deliberate endpoint-only rule changes the recommendation on 270 of 1,548 unobserved numeric plans.

See [what the Lean proof covers](lean.md) and [two paired tests of the protocol itself](../../evals/exploration/results.md).

## 中文

**让有限的智能，拥有不断突破自身认知边界的能力。** 一次探索可以改变判断，也可以揭示现有方法分不清哪些解释。先记录要做的决定，再想象两种记录完全相同、决策却相反的情况。

### 从模拟报警器开始

打开 [explore.html](../explore.html)，点“重读原传感器记录”，再选“仍是 79°C”。两种解释都保留。改查同一时刻、同一位置的独立探头，分别试下面几种读数。每次可以撤销或重置。页面离线运行，刷新前请导出记录。

| 独立探头的确定范围 | 当时是否达到 80°C | 仍可解释记录的候选 |
|---|---|---|
| 78.8–79.2°C | 未达到 | 传感器准确 |
| 79–80°C | 未知，范围包含临界值 | 仅剩传感器准确 |
| 79–81°C | 未知 | 两者都保留 |
| 80.8–81.2°C | 达到，报警器漏报 | 传感器偏低 2°C |
| 83–84°C | 达到，报警器漏报 | 两者都不成立，检查遗漏的解释和测量条件 |
| 对照失败、未核验或无读数 | 无其他证据时暂缓 | 两者都保留 |

显示 79、80、81°C 时，报警器依次静默、响、响。让传感器整体偏低 2°C，原有的三道测试还是全过，但第一次静默变成了漏报。可用 `node tests/explore-alarm.mjs --json` 重算两个模拟世界的完整记录。多找一位只看原记录的评审，仍然缺那次真实温度。

### 换成自己的问题

从 [报警器](alarm.json)、[缓存](cache.json) 或 [程序输入长度](limit.json) 任选一份 JSON 改写。网页下方可导入、编辑和导出。命令行在解压目录用 Node.js 16+ 运行。页面不会操作仪器，真实观测需要自己采集或接入经授权的工具。

1. 写下 2–12 个可竞争的解释，1–32 个安全且可行的检验。用简短的英文编号。问题不超过 500 个字符，标签不超过 240 个字符。计划版本为 1，文件为 UTF-8，最多 65,536 字节。只使用示例中声明的字段。
2. 每项检验填写来源、是否避开原来的可疑环节、成本（1 至 1,000,000 的整数）和每个解释的预测。可以是闭区间，也可以是一组 1–32 个不重复的类别，同一检验内类型须一致。数值以 JavaScript 双精度解析，绝对值不超过 9,007,199,254,740,991。优先换成能精确表示的整数单位。这里的区间是确定上下界，不能把置信区间直接当成排除依据。
3. 展开“采集证据前，检验能分清这些解释吗？”。逐对查看能完全分开预测的检验、仅部分可分的检验，以及只能靠单一来源分辨的解释。程序还会自动构造带错误、缺失、撤回和正常结果的模拟输入。这个审查忽略已填入的观测，只考查原计划和内部规则。
4. 在精确结果落入预测范围且对照通过的前提下，优先选最坏情况下排除解释最多的检验，再比较最佳情况、成本和填写顺序。实际读数精度低，可能一个解释也排除不了。用户需另行权衡安全、决策后果和精度。
5. 添加观测。区间写成两个端点，类别写成一个字符串，无读数写 `null`。对照写 `pass`、`fail` 或 `unknown`。同源数据共用来源编号。只有声明独立、对照通过、记录有效的结果才能排除候选。对照失败或添加 `{"withdraw":"probe"}` 后，整个来源的证据都撤回并重算。来源是否真正独立仍需核查。
6. 如需判断阈值，增加可选的 `target`。指定的检验须直接测量同一对象的同一数量，各假设对这些检验的预测须一致。程序取各次可靠观测的交集，达到或超过 `atLeast` 记为 `reached`，低于为 `below`，证据不足为 `unknown`，互相矛盾为 `inconsistent`。未列入的其他检验分别判断，程序不会推断它们之间未声明的约束。
7. 分别查看解释和阈值判断的 `dependencies`。前者列出撤回后会恢复候选的来源，后者列出撤回后会改变测量判断的来源。解释无法区分时，阈值仍可能有可行的独立测量，见 `target.next`。

### 保留失败，再改假设

按上方 [Preserve a failed prediction](#preserve-a-failed-prediction) 的六条命令依次运行。使用新文件名和 UTF-8 输出。第三条预期返回 1，表示新读数与所有预测冲突。第二轮比较“持续偏低 4–5°C”和“只在第一次出现偏差”。当另一时刻显示 75°C，两者分别预测 79–80°C 和 75°C。给出模拟观测 79.1–79.9°C 后，第二轮只剩持续偏低的解释。第一轮的失败仍在，也还不能据此证明最初的原因。

- `freeze` 接受空观测计划，`append` 一次追加一条观测或来源撤回事件，`revise` 保留前一轮记录，用新检验和新来源开始下一轮。命令只输出新记录。若后来发现旧轮次来源失效，从当时的快照另开记录并保留原件。
- 每份快照含校验值，请在看结果前独立保存原件。重新计算校验值或更换编号都做得到，程序无法证明观测确实未见过。网页可以自行修改计划，公开样例只演示过程。
- 用 `--explore --file` 重算计划或快照。候选仅余一个且所要求的阈值已解决时返回 0。所有候选失效或输入错误返回 1。其他情况返回 2。用 `challenge` 单独检查原计划时，内部检查失败或输入错误返回 1，存在无法完全区分的候选对返回 2，其余返回 0。

### 检验 falsify 自己

用 `node tests/explore-live.mjs --json` 检验本地程序。先用英文和空格，三种长度计算方式都能解释结果。程序选取表情符号，排除码点计数，再选汉字排除 UTF-16 编码单元计数。另用不同字符复查，65,536 字节通过，多一个字节就超限。六次实测各有一份较短的对照，十二个进程均运行同一版本。这是对已知规格的回顾性核验。

[独立程序](../../tests/explore-oracle.py)在小规模网格上复核了 10,879 个方案。故意让排序只看区间端点，1,548 个未填观测的数值方案中会有 270 个推荐改变。可运行 `python -B tests/explore-oracle.py` 复现。[Lean 证明](lean.md#中文)覆盖记录相同导致的判断极限和抽象筛选规则。两次[配对试验](../../evals/exploration/results.md#中文)均未显示协议给智能体带来了额外决策收益。
