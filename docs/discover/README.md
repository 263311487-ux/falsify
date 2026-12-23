# From a fit to a risky prediction

[中文](#中文) · [Offline lab](../discover.html) · [Agent interface](../mcp.md#discover-rules) · [Paired studies](../../evals/discovery/README.md)

**What process could produce this record, and what could show that process is wrong?** Start with integers at equally spaced positions. The tool generates rules from a finite list of families, suggests tests and replays supplied observations. The underlying [skill](../../SKILL.md) also works without these tools.

## Try a failure first

Open `docs/discover.html` offline, choose **English** and try **Outside 33**. Doubling and the polynomial `1 + C(n,2) + C(n,4)` both fit 1, 2, 4, 8, 16. Neither predicts 33. Expand the search. The new fit uses 33, so it has earned zero fresh matches. Test 69 at position 7. Now withdraw the source for 33. The revision loses its basis and the original forecasts still fail on 69. Undo or export before resetting the experiment.

For a successful revision, choose **Edit → Try a dial**. The [first six readings](dial.json) suggest adding seven. Enter 3 at position 7 under **Simulate another integer**. Expand the search. One rule predicts −290 at position 8, another predicts 10. Choose 10 and inspect the surviving rule. Adding seven modulo 50 correctly predicts 31 and 38 at positions 11 and 12 in [case M08](../../evals/discovery/first.json). This guided replay reveals the readings in advance.

The buttons simulate outcomes. Use the JSON editor to supply measurements, source IDs and controls. Keep a separate dated copy before testing. The plan is editable and makes no claim about when a prediction was recorded.

## Local commands

Use the preview directory and Node.js 16 or newer. No install, model, network or credentials are required. The first two commands return 2 while the question is open. The third selects 11 for a farther retest.

```sh
node bin/falsify-skill.mjs --discover
node bin/falsify-skill.mjs --discover "0,0,1,2" --json
node bin/falsify-skill.mjs --discover --file docs/discover/stress.json --far
node bin/falsify-skill.mjs --discover bytes
```

For `0,0,1,2`, two of the five forecast groups agree at position 5. Position 6 separates all five. For a simple input string use commas and a six-term horizon. For custom settings use [a plan](demo.json). The following replay writes to new paths. Use a UTF-8 shell and choose unused names. `--file -` reads standard input. Each local input must be nonempty UTF-8 JSON up to 65,536 bytes.

```sh
node bin/falsify-skill.mjs --discover template > start.json
node bin/falsify-skill.mjs --discover append start.json docs/discover/outside.json > failed.json
node bin/falsify-skill.mjs --discover append failed.json docs/discover/expand.json > revised.json
node bin/falsify-skill.mjs --discover append revised.json docs/discover/check69.json > tested.json
node bin/falsify-skill.mjs --discover --file tested.json --json
node bin/falsify-skill.mjs --discover append tested.json docs/discover/withdraw.json > withdrawn.json
node bin/falsify-skill.mjs --discover --file withdrawn.json
```

The final command returns 1 for a conflict. Template, append and the local bytes experiment return 0 on successful execution. A discovery query returns 0 only for a single forecast group with at least one compatible reading since the fit. Other unresolved results return 2. Invalid input returns 1 with an error on stderr.

## What gets searched

Let L be the current training length. Require all predicted training terms to match exactly. Use the first term, first two terms or first period as seeds where needed. Arithmetic uses integers, including binomial coefficients in Newton's forward series.

| Rule | Initial limits | After one expansion |
|---|---|---|
| `a x(n−1) + b` | a from −3 to 3 | −6 to 6 |
| Polynomial | Degree ≤ 4 | Degree ≤ 7 |
| `x(n−p)` | 1 ≤ p ≤ floor(L/2) | 1 ≤ p < L |
| `a x(n−1) + b x(n−2) + c` | L ≥ 4, a and b from −2 to 2, b ≠ 0 | −4 to 4, same restrictions |
| `(x(n−1) + step) mod m` | Omitted | 2 ≤ m ≤ 64, a nonzero step and an observed wrap |

The first applicable transition determines an additive constant or modular step. The polynomial is the minimal-degree interpolant through the training prefix. General polynomials of higher degree, noise, units, causal relations and arbitrary programs fall outside this model. For ranges, costs and named alternatives, use the [exploration lab](../explore/README.md).

Group formulas with identical forecasts across the whole horizon. `aliases` lists other formulas in the same group. Each group counts once. At each untried index, group the survivors by predicted value. Rank by the number excluded in the worst case, then the best case among predicted outcomes, then the earliest index. An unexpected value rules out all groups. When fresh readings agree and there is no distinguishing position, `--far` selects the farthest untried index for this check. Use it only for directly accessible positions. JSON keeps the default `next` and records the chosen `selected`. Skipped positions stay unknown.

The `witness` gives two compatible continuations with different values at a specified position, possibly beyond the horizon if all positions are spent. Fill any gaps with zero for the construction, change the chosen value and interpolate each resulting list. This unrestricted construction stays outside the score. The [Lean proof](lean.md) explains why any finite prefix permits arbitrary next terms without additional constraints.

## Evidence and revision

```json
{
  "version": 1,
  "prefix": [1, 2, 4, 8, 16],
  "horizon": 6,
  "events": [
    {"index": 6, "value": "33", "source": "probe6", "independent": true, "control": "pass"},
    {"expand": true},
    {"index": 7, "value": 69, "source": "probe7", "independent": true, "control": "pass"}
  ]
}
```

- Use 3–16 integer terms of magnitude at most one billion and 1–8 future positions. Number positions from 1. Try each future position at most once, even if a reading is unusable. Use safe JSON integers or decimal strings with up to 60 digits, no leading zeros or plus sign. Use `null` for missing data.
- Start each source ID with an ASCII letter. Use at most 32 ASCII letters, digits, periods, hyphens or underscores. Reuse an ID and its Boolean independence flag for the same channel. Only independently obtained readings with a passing control are used. The operator is responsible for those claims. `unknown` skips the reading. `fail` or `{"withdraw":"probe6"}` invalidates the whole source, including previous readings.
- `open` means there are separable groups. `indistinguishable` means no untried position separates the remaining groups. `narrowed` means one forecast remains within the bounds. `unsupported` means no rule fits the training prefix. `conflict` means later readings eliminate every fit.
- Expand only when `canExpand` is true. Expansion requires exhaustion, an unused position and a contiguous training prefix within the input limits. Earlier sparse readings also constrain the new groups. Keep `prior` and reset the match count. A withdrawal can make the refit invalid. Check `history` for `invalid-expansion`. Keep the old record and create a fresh plan for a different search.
- `confirmed` counts compatible readings since the fit if a group survives. Multiple readings can come from one source. The CLI lists these sources in `matchSources`. `dependencies` tracks sources whose removal restores groups or changes whether a refit holds. The count can fall to zero while the same group survives. No field establishes truth or estimates its probability.

## Try a different representation

With `canExpand` true, use [`{"expand":"adapt"}`](adapt.json) in place of `{"expand":true}`. It includes standard expansion and also tries the following. Either choice uses the one expansion. The response sets `adapted` only while the revised fit is valid.

- Repeat a cycle of consecutive changes, requiring two full cycles in the training data. Translate back by adding each change to the previous value.
- With at least five changes and at least three equal initial changes, try a new constant increment from the first break. If the break is at position 10, also try an increment linear in the number of decimal digits of the index. For a smaller final step in the same direction or a stop, test a fixed upper or lower limit at that reading.
- With at least five changes, multiply the previous value by a reduced positive fraction up to 2, denominator 2–10, rounding down or up. Test all training values with signed integer arithmetic.

Try [the example](changes.json) with **Also test changes, limits and ratios** or in a UTF-8 shell. The answer after refitting is still untested. The next prediction is 76. [Inspect the study](../../evals/discovery/adapt/README.md) to see how a genuine disagreement can remain invisible for every eligible test.

```sh
node bin/falsify-skill.mjs --discover append docs/discover/changes.json docs/discover/adapt.json | node bin/falsify-skill.mjs --discover --file - --json
```

## A real measurement

Open **Live experiment** below the log or run `--discover bytes --json`. The program measures the UTF-8 length of compact JSON arrays in one runtime. Cycling digits 1–9 fit all eight new readings. Ascending IDs follow the same pattern through nine items. At ten the model predicts 21 bytes and measures 22. The expanded search has no fit.

The program then fits increment rules to the first ten readings. One step rule adds an extra byte per item starting at 10. A second increases the increment with the decimal width of the index. They agree within the normal eight positions. This demonstration extends only these incremental forecasts through 128, finds their first disagreement at 100 and measures there and at adjacent lengths. Both give 289 at 99 items. At 100 the step gives 292 and the width rule gives **293**, matching the measurement. This is a known boundary and the experimenter supplied the rule families. The [paired trials](../../evals/discovery/README.md) address a different question about selection on unseen synthetic inputs.

## 中文

**从“万物皆代码，底层皆算法”出发，先问什么过程能产生这些记录，再问什么观测能使这个解释失败。** 这是一种研究思路。数列实验只能说明几类规则如何被检验，无法证明世界由算法构成。

### 亲手检验

打开[数列实验室](../discover.html)。翻倍和四次多项式都符合 1、2、4、8、16，第六项分别预测 32 和 31。试试“预测外 33”，两组都失败。点“扩展规则族，重新拟合”，新规则预测第七项为 69。33 已参与拟合，复测次数从零开始。再选 69，然后撤回 33 的来源。重新拟合失去依据，原来的规则也解释不了 69。

也可以点“换数列 → 表盘示例”。[前六次读数](dial.json)看起来每次加七，原预测是 53。展开“模拟其他整数”，输入 3 后重新拟合。两组新预测分别是 −290 和 10。选 10，再查看保留下来的规则。每次加七后对 50 取余，正确预测了[首轮 M08](../../evals/discovery/first.json)留出的 31 和 38。这个引导示例会预先显示读数。

页面按钮产生的是模拟结果。可用 JSON 编辑器输入自己的观测、来源和对照状态。请在测量前另存带日期的原始计划，关闭页面前导出。文件可编辑，不能证明预测时间。

### 一次能用本机复测的失败

展开实验记录下方的“本机实测”，或运行上面的 `--discover bytes`。程序测量两种紧凑 JSON 数组的 UTF-8 字节数。循环使用 1 至 9 的数组，八次新预测都吻合。连续编号的数组在第十项预测 21 字节，实测 22 字节。扩大搜索后仍找不到规则。

程序改看前十次实测的增量，拟合出两条规则。第一条从 10 开始，每个数多计一字节。第二条让增量随编号的十进制位数变化。接下来八项的预测相同。演示把增量预测延长至 128，找到首次分歧的第 100 项，再实际测量。长度 99 时两者都预测 289 字节。到 100 时分别预测 292 和 293，实测 **293**。设计者事先知道这个边界，提供了可选的规则类型。观测来自同一运行环境。[两轮合成试验](../../evals/discovery/README.md#中文)另行检验了选取观测位置的效果。

### 搜索范围和限制

输入 3 至 16 个等间距整数，绝对值不超过十亿。设拟合长度为 L，检验后续 1 至 8 项。默认从四类规则里搜索，全部使用精确整数计算。一次递推的斜率限于 −3 到 3，多项式插值最高四次，周期不超过 L 的一半。L 至少为 4 时，额外尝试二阶递推，两项系数在 −2 至 2 之间，第二项系数非零。递推的常数项由首次转移确定。

所有候选都失败或没有找到候选，且仍能复测时，检查 `canExpand`。允许显式扩展一次。斜率改为 −6 到 6，插值最高七次，周期最长 L−1，二阶系数扩到 −4 至 4。加入模数为 2 至 64 的固定非零步长循环，要求已看到回绕。扩展只用通过对照且连续的前缀重新拟合，长度和取值仍受输入限制。跳过空缺后取得的读数也会筛选新候选。已见过的数据都不算新检验。可在 `prior` 回看原有预测。

另一种扩展方式是用 [`{"expand":"adapt"}`](adapt.json) 替代普通扩展，或在网页点“同时检验增量、上下限和比例”。两种方式共用一次扩展机会。可导入[增量示例](changes.json)试用，新预测为 76。新规则除常规扩展外还包括以下几类。

- 重复增量，要求已有两个完整周期。逐步累加，还原为原始单位。
- 至少五个增量，且前三个相同时，从第一次变化起尝试新的固定增量。若第一次变化在第十项，另试随序号十进制位数变化的增量。若同向减速或停止，再试上限或下限。
- 至少五个增量时，尝试把上一项乘以不大于 2 的正既约分数，再向上或向下取整。分母限于 2 至 10。

[查看新试验](../../evals/discovery/adapt/README.md#中文)。整个检验范围内预测相同的公式合为一组，其他写法见 `aliases`。优先选最坏情况下能排除最多组的位置，再看命中某个预测时最多能排除几组，最后取较早位置。例如 0、0、1、2 的五组候选在第五项有两组重合，第六项就能全部分开。拟合后已有命中且没有可区分的位置时，可用 `--far` 改测最远可读项。命令行 JSON 中 `next` 是默认位置，`selected` 是实际推荐位置。跳过的项保持未知。对有噪声、需要比较区间或检验成本的问题，请用[探索实验室](../explore/README.md#中文)。

`witness` 展示不受上述限制的两种延续。仅为数学构造，把其他空缺临时填零，给目标项赋两个不同的值，分别插值。检验范围已用完时可展示范围外的下一项。构造不参与计分。[Lean 证明](lean.md#证明范围)说明了为什么有限整数前缀不能唯一决定下一项。

### 读懂计划与结论

在预览版目录用 Node.js 16 或以上版本运行上方命令。简写输入用逗号分隔，默认向后看六项。用 `template` 输出[示例计划](demo.json)，用 `append` 追加单个事件并输出新计划。写入时用 UTF-8 和新文件名。单份输入上限 65,536 字节。用 `--file -` 从标准输入读取。

- 序号从 1 开始，未来每个位置只试一次，失败或缺测也占用一次机会。使用安全整数或最多 60 位的十进制整数字符串，不加正号或前导零。缺测写 `null`。
- 来源编号以英文字母开头，最多 32 个字符，可含英文字母、数字、点、短横线和下划线。同一来源沿用同一编号和独立性标记。仅采信独立取得且对照通过的读数。独立性由使用者判断。`unknown` 跳过本次，`fail` 或 `{"withdraw":"probe6"}` 使该来源全部失效。若重新拟合失去依据，历史中会出现 `invalid-expansion`。
- `open` 还有可区分的预测。`indistinguishable` 表示剩余检验分不清各组。`narrowed` 表示搜索范围内只剩一组。`unsupported` 表示无法拟合前缀。`conflict` 表示后续有效观测排除了全部候选。
- `confirmed` 统计仍有预测存活时拟合后的相符读数。同一来源可能贡献多次，命令行用 `matchSources` 列出来源。`dependencies` 列出撤回后会恢复候选或使拟合失效的来源。即使候选不变，复测次数仍可能降为零。
- 查询返回 0 需要只剩一组且至少有一次拟合后命中。冲突或输入错误返回 1，其余返回 2。最后一条撤回示例预期返回 1。生成计划、追加事件和运行本机实验成功时返回 0。返回码不能表示理论为真的概率。
