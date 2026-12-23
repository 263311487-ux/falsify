# Can the test catch a known error?

[中文](#中文) · [Offline experiment](../audit.html) · [Protocol](../../SKILL.md) · [Evidence ledger](../../templates/thinking-ledger.md)

An alarm stays silent. Before treating that as evidence of a safe temperature, replay one trace that should set it off and one that should keep it quiet. If it misses the first, its silence tells you little about the temperature. Locate an independent reading.

## Try the experiment

Open `docs/audit.html` locally. **English → Find blind spots** runs the [fault search](mutations.md). Choose **Swap counts** for the experiment below. Or run these in the project directory with Node.js 16+.

```sh
node bin/falsify-skill.mjs --audit
node bin/falsify-skill.mjs --audit --json
node bin/falsify-skill.mjs --audit --file docs/audit/controls.json
```

The page and command use the same local checkers. No model, network, Lean installation or uploaded data is required. The page varies the counts experiment. The command also accepts custom JSON plans.

| Step | A claim about the checker |
|---|---|
| Hypothesis | A correct percentage guarantees correct sample counts. |
| Prediction | If someone substitutes different counts, the check will reject them. The original should still pass. |
| Counterexample | For the same observation, replace 8/100 with 16/200 and keep 8%. |
| Test | The arithmetic checker accepts both. The substitution refutes the guarantee. |
| Audit the test | A fixed reference of 8/100 exposes the change. A reference copied from the altered draft lets it through again. |
| Revision | Comparing both integers can expose a substitution when the reference faithfully records the original counts. |
| Retest | 13/37 and 39/111 repeat the pattern. This is another instance of the same template. An independent collection is still needed. |

Both experiments simulate a source. Verify the provenance of real counts separately. Unfalsifiable claims make no distinguishing prediction. Even surviving a demanding test leaves other explanations open.

## Test the controls themselves

The [generator](../../bin/audit.mjs) constructs 48 synthetic controls before any observation. It changes comparisons, counts, percentages and inferences. Only the input and optional evidence go to a local method. The expected decision stays with the scorer.

- **Hypothesis.** For equal ratios, changing `=` to `<` makes a false claim. On another pair the inequality is true.
- **Data.** Doubling both counts leaves the percentage unchanged. A separate count comparison should catch the substitution. A correctly recorded larger sample must also pass.
- **Inference.** Going from 10/100 to 8/80 reduces failures by 20% while the rate stays at 10%. Going to 4/50 reduces the rate by 20% and the count by 60%. Neither comparison alone identifies the cause.

The real methods detected 21 errors, accepted 21 valid cases and withheld judgment for the expected reason in six. **A keyword-only program passed the original 27.** It used cues like `=`, `/100` and “failure rate”. We kept that program fixed and added 21 controls designed to reverse those cues. It missed nine errors and rejected twelve valid cases. This is a targeted repair.

A separate agent wrote [12 contrast cases](contrast.json) from format instructions without viewing the code. The same shortcut missed two errors and rejected four valid inputs. The real methods met all 12 expectations. Both sets are public regression cases now. Another shortcut could memorize them.

A further probe keeps the inputs and the false rate claim fixed, changing “20%” to “a fifth”. The 0.11.0 reviewer caught the first form and deferred the second. The current reviewer catches both. [Replay the bilingual cases](mutations.md). Inspect `probes` separately from `summary`. Changing the labels after seeing an answer would invalidate the comparison.

## Supply a plan

```json
[
  {"id":"safe","checker":"scan","input":"rate: 8/100 (8%)","evidence":"rate 8/100","expected":"pass"},
  {"id":"swap","checker":"scan","input":"rate: 16/200 (8%)","evidence":"rate 8/100","expected":"fail"},
  {"id":"power","checker":"scan","input":"2/4 = 50%²","expected":"incomplete","expectedReason":"ambiguous"}
]
```

Use a local UTF-8 JSON array of 1–100 objects, up to 65,536 bytes. Pass it via `--file` or pipe the JSON to `--audit`. A file takes priority. Empty stdin without a file selects the built-in plan. Use `--file -` in automation to require a nonempty pipe. JSON results include the inputs and evidence. Keep sensitive records local.

| Field | Meaning |
|---|---|
| `id` | Unique within the plan. For IDs and method names use 1–64 ASCII letters, digits, dots, underscores or hyphens, starting with a letter. |
| `checker` | [check](../report.md), [scan](../scan.md), [review](../review/README.md) or `recorded`. |
| `input` | Nonblank text. One decision per case. Repeated input and evidence for the same method are rejected. |
| `expected` | Set `pass`, `fail` or `incomplete` from evidence independent of the method. |
| `evidence` | Optional raw count text for `check` or `scan`. Paths within the plan are never opened. |
| `expectedReason` | Optional reason code for a local `incomplete` expectation. A mismatched deferral becomes `unresolved`. |
| `method`, `observed` | For `recorded` only. Name the method or revision. Use the same three decisions for an observed outcome. Omit `observed` for a pending test. |

A case scores the whole response. The reported reason uses the first gap, then the first row reason, then the report reason. Without an expected reason, matching the status alone counts. In a mixed report a different error may drive the same verdict. Isolate the target and inspect the original checker output. Supply at least one known valid and one known invalid input per method.

| Expected ↓ / observed → | pass | fail | incomplete |
|---|---|---|---|
| pass | accepted | falseAlarm | unresolved |
| fail | missed | detected | unresolved |
| incomplete | overreach | overreach | abstained if the requested reason matches |

Missing observations, checker exceptions and malformed responses count as `unavailable`. **Exit 1** for a miss, false alarm or overreach, even if another case is pending. **Exit 2** for incomplete coverage, unresolved or unavailable results without a definite error. **Exit 0** when the selected controls meet their expectations. Invalid arguments or plans write an error to stderr and exit 1. The built-in exit code covers only the fixed 48. The broader claims and deliberately weak checker are separate challenges.

### A test outside falsify

```sh
node bin/falsify-skill.mjs --audit --file docs/audit/alarm.json
node bin/falsify-skill.mjs --audit --file docs/audit/pending.json
```

These are simulated observations. Quiet means `pass`, alarm means `fail`. The [original method](alarm.json) missed 80°C, so the full history exits 1. The [revision](pending.json) replays 79°C and 80°C correctly but lacks an independent 81°C trace, so it exits 2. The scorer takes recorded observations as supplied. It never runs an external device or script. Keep original observations, freeze fresh predictions and test a revision before inspecting the new labels.

## Scanner history

The original scanner accepted `2/4 = 50%²` by evaluating only the prefix. Squaring 50% gives 25%. The scanner supports standalone percentages, so it should defer expressions that continue. Separate agents generated targeted inputs from instructions without inspecting the scanner. Each collection was scored against its frozen revision before the misses were examined.

| Synthetic cases | Baseline errors | Errors at first run on that set | Current replay errors |
|---|---:|---:|---:|
| [18 expressions](expressions.json) | 7 accepted | 1 accepted | 0 |
| [18 more](transfer.json) | 8 accepted | 2 accepted | 0 |
| [15 retest cases](retest.json) | 5 rejected | 0 | 0 |

Every listed error involved a case that should have been deferred. Early revisions missed “times 4”, “raised to the power of 3” and “的平方”. Review after the third batch found more false acceptances, including “times two” and “✕ 2”. The current scanner flags these too. There has been no separate blind round for this last change. It still cannot interpret arbitrary mathematical prose. The 51 distinct cases now yield 14 acceptances, 11 rejections and 26 deferrals. This selection cannot estimate real-world accuracy.

```sh
node tests/audit.mjs
node tests/audit-page.mjs
python -B tests/audit-oracle.py
node tests/replay-audit.mjs
```

The first three work offline in the unpacked preview. The Python check independently derives 54 labels from exact fractions and counts, and six deferrals from explicit scope rules across the 48 built-in and 12 contrast cases. The last command requires Git history including [8bb96d8](https://github.com/263311487-ux/falsify/commit/8bb96d803319d4e62ad5a89751ed5cb6297c00f0), [6f5c922](https://github.com/263311487-ux/falsify/commit/6f5c922c2123f7aea5bb5dccf928ee01faa5a916) and [affe8f3](https://github.com/263311487-ux/falsify/commit/affe8f3b0a75ae9d4d835e58621f17faf703b22a). It rebuilds the intermediate scanners in memory from [the versioned edits](revisions.json), verifies each SHA-256 and reruns every historical observation. No checkout or working files change.

## 中文

报警器没响，温度就安全吗？先用两段已知温度的记录做一次隔离试验。79°C 应保持安静，80°C 必须报警。如果两次都没响，就不能靠这台报警器排除超温。下一步是查独立温度记录。

在本机打开 [audit.html](../audit.html)。“寻找盲区”可以[自动搜索反例](mutations.md#中文)。点“替换计数”做下方实验，或在项目目录用 Node.js 16+ 运行下面的命令。无需联网、模型或 Lean。页面和命令使用同一套检查器。

```sh
node bin/falsify-skill.mjs --audit
node bin/falsify-skill.mjs --audit --json
node bin/falsify-skill.mjs --audit --file docs/audit/controls.json
```

### 走完一次科学探索循环

| 步骤 | 怎样检验“百分比对了，样本量就对” |
|---|---|
| 提出假设 | 百分比正确就能保证计数正确。 |
| 推导预测 | 一旦有人替换计数，核验就会拒绝这份报告，原稿仍能通过。 |
| 设计反例 | 把同一次观测的 8/100 写成 16/200，保留 8%。 |
| 主动检验 | 只验算比例时，两份报告都通过。这次替换推翻了假设。 |
| 审查检验能力 | 用原始计数复核，能发现替换。若依据也抄自报告，仍会漏报。 |
| 修正理论 | 当参照记录忠实保留原计数时，分别核对两个整数能发现这种替换。 |
| 再次检验 | 13/37 换成 39/111 也得到同样的结果。这是换数复测，仍需独立取样。 |

这里的原始记录由程序模拟。实际使用时应追查记录的来源。一个主张如果根本没有可能推翻它的观察，检验就无法区分它和其他解释。即便经受住了有力的检验，也不能据此算出它为真的概率。

### 再检验这套题

[生成器](../../bin/audit.mjs)在观察前构造 48 个样本和预期。检查器只能看到输入和可选的计数依据。三类错误分别是把两个相等的比率说成一个严格小于另一个，等比例篡改计数，以及从次数降低推导出比率也降低。另有正确对照和应该暂缓判断的边界情况。

实际检查器检出 21 条错误，正确放行 21 条，按预设原因暂缓 6 条。**第一版的 27 条题有个缺陷。** 一个只看等号、`/100` 和 “failure rate” 等线索的程序，完全不做算术也能通过。我们保留这个假检查器，再加 21 道反向题。比如从 10/100 变成 8/80，失败次数下降 20%，失败率没变。变成 4/50 时，失败率下降 20%，次数下降 60%。假检查器漏掉 9 个错误，误报 12 个正确样本。

另一个没看过源码的智能体按照格式说明写了 [12 道新题](contrast.json)。假检查器漏掉 2 条错误，误报 4 条正确结论，真实检查器 12 条都符合预期。两组题现在已公开，仍有可能被其他投机策略通过。

额外挑战单列在 JSON 的 `probes` 中。把同一句错误结论中的 “20%” 换成 “a fifth”，0.11.0 版就从检出变成无法判断。新版能检出这两种写法。[重放中英对照](mutations.md#中文)。这些测试未覆盖任意自然语言，也没有测量新版协议能否改善通用模型推理。

### 用自己的对照

复制[最小计划](controls.json)，给每种方法至少一个应该接受和一个应该拒绝的样本。先独立写下预期，再观察结果。使用 UTF-8 JSON 数组，限 1 至 100 项，最多 65,536 字节。可传 `--file`，也可用管道输入 JSON。文件优先。没有文件且标准输入为空时使用内置计划。自动化流程可用 `--file -` 要求管道传入非空计划。JSON 输出含原文和证据，注意隐私。

| 字段 | 用途 |
|---|---|
| `id` | 每条唯一。编号和方法名用 ASCII 字母开头，可含字母、数字、点、下划线和连字符，最长 64 个字符。 |
| `checker` | [check](../report.md#中文)、[scan](../scan.md#中文)、[review](../review/README.md#中文) 或 `recorded`。 |
| `input` | 非空文本。同一方法不能重复相同的输入和证据组合。 |
| `expected` | 预期放行 `pass`、拒绝 `fail` 或暂缓 `incomplete`。 |
| `evidence` | 仅前两种本地检查器可选，直接写计数文本。不会打开计划内的路径。 |
| `expectedReason` | 本地检查器预期暂缓时可指定原因。若实际原因不同，计为未判定。 |
| `method`、`observed` | 仅用于 `recorded`。必须区分方法或版本。实际观测与预期使用同样的三个状态，没测就省略 `observed`。 |

每条按整体结果计分。原因依次取第一处证据缺口、第一个带原因的结果行、报告级原因。若未指定原因，只比较状态。多条结论混在一起时，别处的错误可能刚好给出预期状态。尽量只测一个判断，必要时核对原始输出。

| 预期＼实际 | 放行 | 拒绝 | 暂缓 |
|---|---|---|---|
| 放行 | 正确放行 | 误报 | 未判定 |
| 拒绝 | 漏报 | 检出 | 未判定 |
| 暂缓 | 越界判断 | 越界判断 | 符合指定原因时算正确暂缓 |

出现漏报、误报或越界判断返回 1，即使还有待测项。没有明确错误，但缺少正反对照、结果未判定、检查器异常或观测缺失时返回 2。所选对照均满足预期时返回 0。参数或计划无效时错误写入标准错误并返回 1。内置模式的退出码只覆盖固定的 48 条，额外挑战单独报告。

```sh
node bin/falsify-skill.mjs --audit --file docs/audit/alarm.json
node bin/falsify-skill.mjs --audit --file docs/audit/pending.json
```

报警器例子采用模拟记录，安静记为放行，报警记为拒绝。[完整历史](alarm.json)保留旧方法在 80°C 漏报的事实，返回 1。[修订版](pending.json)通过了两条旧记录，但尚无独立的 81°C 新记录，返回 2。外部观测由操作者提供，程序只计分，不会运行外部脚本或操作设备。

### 回放扫描器的失败

旧版把 `2/4 = 50%²` 当作 `2/4 = 50%` 放行。50% 的平方其实是 25%。扫描器只支持独立的百分比，发现后续运算应暂缓判断。三批题均由未查看源码的智能体按主题生成，先用冻结版本测试，再查看错题。

| 合成题 | 旧版误判 | 当轮修订版首次误判 | 目前回放误判 |
|---|---:|---:|---:|
| [第一批 18 条](expressions.json) | 错放 7 条 | 错放 1 条 | 0 |
| [第二批 18 条](transfer.json) | 错放 8 条 | 错放 2 条 | 0 |
| [第三批 15 条](retest.json) | 错拒 5 条 | 0 | 0 |

前两轮分别漏掉了 “times 4” 和 “raised to the power of 3”、“的平方”。第三轮后又发现 “times two” 和 “✕ 2” 等写法被错放，已修订并增加回归测试。这次补充还没有做新一轮盲测。当前回放合计 14 条正确放行，11 条正确拒绝，26 条暂缓。暂缓不算检出错误。这些针对特定写法的合成题无法估计真实环境中的准确率。

解压后可用 `node tests/audit.mjs` 和 `node tests/audit-page.mjs` 核对当前版本。`python -B tests/audit-oracle.py` 另用精确分数和原始计数核对 54 个标签，按明确的适用范围核对其余 6 个暂缓原因。拥有包含 `affe8f3`、`6f5c922` 和 `8bb96d8` 的 Git 历史时，运行 `node tests/replay-audit.mjs` 可按[修订记录](revisions.json)在内存中重建当时的检查器，校验每个版本的 SHA-256，再逐条核对历史结果。
