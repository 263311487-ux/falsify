# Which experiment tells the explanations apart?

[中文](#中文) · [Offline lab](structure.html) · [26 readings](structure.json) · [MCP](mcp.md#compare-structures) · [181 trials](../evals/discovery/structure.md) · [Lean](Structure.lean)

The previous experiment counted each A and added one for every occurrence of `ABAABBBAA`. It got all 26 development readings right. A competing explanation counts each A and adds one when the trace starts with AB and ends with AA. Shortening the input to **ABAA** separates them. The first predicts **3**, the second **4**. The simulated reading is **4**.

## Try it

Open the [lab](structure.html) offline, choose **English** and take a reading to calibrate B. Examine the two predictions before measuring ABAA. Then try **Order**, **Counts** and **Blind spot**. That final instrument hides an extra unit on twelve consecutive As. A single miss among 4,096 new inputs refutes the selected formula.

```sh
node bin/falsify-skill.mjs --measure --file docs/structure.json --json
node bin/falsify-skill.mjs --measure utf16
node evals/discovery/structure.mjs --check
python -B tests/structure-oracle.py
```

The first command only proposes a measurement. The second measures Node's UTF-16LE decoder locally. The third compares two search policies on simulated data. The fourth independently checks the forecasts, selection and replay. No model calls or downloads are needed.

### Record your own test

Begin with an [ordered measurement plan](measure.md) and add `"structure":[]`. Use two distinct uppercase ASCII symbols. Supply 2–32 original traces of length 1–16 with exact integer readings within ±10⁹. Each trial must start in the same state. The assumed empty reading is zero. For MCP use the same plan inside `{"plan": ...}` with `design_measurement`. Use non-sensitive readings and retain the plan yourself. The tool returns traces and forecasts.

Keep all previous attempts. The tool replays `events`, any completed pair in `challenge`, and any `revision`, `expansion` or final `contrast`. Those phases are optional. A completed contrast may now be reopened under a new search. The old result stays in `prior`. Old observations constrain the new search and never count as fresh tests.

Before measuring, record `next.trace` and all groups in `next.predictions`. Submit each reading by appending one object to `structure`, keeping all earlier fields unchanged. For the [worked example](structure.json), these are the four simulated events in order.

```json
[
  {"trace":"B","value":0,"control":"pass"},
  {"trace":"ABAA","value":4,"control":"pass"},
  {"trace":"ABAAAAAAAA","value":10,"control":"pass"},
  {"trace":"AAAAAAAAAA","value":10,"control":"pass"}
]
```

The first event calibrates an unknown baseline, with no prediction. The second eliminates the local explanation. The last two exercise the selected condition with and without a match. Both readings are 10 for different reasons. Only those last two count as retests. Stop at the agreed budget or append further fresh tests. A later contradiction can revoke `survived`.

## Scope of the search

Each formula sums the two single-symbol readings over the trace. It may add **one** feature with coefficient ±1, ±2, ±3 or ±4. Every listed feature vanishes on a single symbol. Measurements of A and B are therefore sufficient to calibrate the shared baseline under these assumptions.

| Family | Meaning of each feature |
|---|---|
| Additive | The baseline alone |
| Local | Count every occurrence of a contiguous pattern of length 2–6, including overlaps |
| Position | Match one prefix or suffix of length 2–4, or match both ends with 1–2 symbols on each side and no overlap |
| Global | Product or minimum of symbol counts, unordered same-symbol pairs, complete pairs of one symbol, or ordered pairs with the other symbol first |
| State | Start off. Every occurrence of the other symbol flips a switch. Count the named symbol only when on |

There are 226 fixed features and 1,809 possible formulas including the baseline. At calibration, extract any 7–10 symbol windows from the shortest trace where the baseline disagrees, breaking ties in observation order. Freeze these additional local candidates in `added`. This lets the old nine-symbol explanation compete directly. No later measurement introduces candidates. When a feature is nonzero on a trusted trace, the residual divided by that feature fixes its only possible coefficient. If the feature is absent everywhere, all eight weights may survive.

For multiple fits, consider every unused trace of length 1–10. Minimize the largest group giving one prediction, then the sum of squared group sizes. Resolve ties by length then alphabet order. With one fit, alternate between maximizing and minimizing the active feature, preferring longer traces and then alphabet order. A minimum is a negative control only when it is zero. For the additive model all feature values are zero. Review `families` and `examples` to see which explanations remain.

| Status | Interpretation |
|---|---|
| `calibrating`, `blocked` | A single-symbol reading is missing. If no fresh calibration is possible, inspect the instrument |
| `same-trace-conflict` | Identical traces gave different exact readings. Check noise and missing state |
| `open`, `indistinguishable` | Multiple fits. In the latter case no remaining allowed probe separates them |
| `pending`, `survived` | One fit. Two trusted matches after selection are needed for provisional survival |
| `out-of-family`, `exhausted` | No fit, or 40 attempts used without a decision |

Each attempt consumes a slot. Single-symbol calibration readings must be integers within ±10¹², other structure readings within ±10¹⁴. A `fail` or `unknown` control can carry null. It contributes no evidence and the attempted trace is excluded. The planner checks order, not timing or measurement independence. A missing model can produce a wrong survivor even with reliable data.

### What requires memory?

Read `memory` for four observations when available. Append the same suffix to two prefixes, then compare **increments** after subtracting each original total. For an initially closed gate, B flips the state and A scores when open. BA and BAB both read 1. Appending A changes the first by 1 and the second by 0. In a deterministic machine with cumulative output these prefixes must leave different states. One tie cannot establish the same state. A difference cannot tell you which implementation produced it.

[Ten Lean results](Structure.lean) include this implication and an endpoint example. Even equal total length, equal current reading and the same arbitrarily long recent suffix cannot always replace the information in the first two symbols. The proofs concern mathematical models. They do not certify the JavaScript or its inputs.

### A real decoder

`--measure utf16` runs two designed demonstrations on one runtime. It checks positive and negative controls of length 13 and freezes all 4,096 twelve-symbol forecasts before collecting the validation batch for each task.

- **Prefix.** A emits byte FF and B emits FE. Compare the output lengths with and without preserving the initial byte order mark. The difference is one only when the input begins with AB. The fitted model is `+prefix(AB)`.
- **Alignment.** A emits bytes 41 00 and B emits one byte 42. Count decoded Latin capital As. Each B shifts byte alignment, so only As preceded by an even number of Bs contribute. The fitted model is `+A-toggle(A)`.

Both fit all 4,096 checks. The encodings were chosen with these behaviors in mind. The results cover these inputs only. In JSON, the trial's top-level `status` and `validation` describe the batch. Its nested `report` records the model before validation.

## 中文

[打开离线实验室](structure.html)，先点一次“读取模拟值”。旧公式认为每出现一次 ABAABBBAA 就多算一，另一条公式只要求开头是 AB、结尾是 AA。这两条公式都能解释全部旧记录。新输入 **ABAA** 把它们分开，分别预测 3 和 4。模拟器给出 4。接下来一条满足首尾条件，一条不满足，用两次新测量重新验证。

**用自己的数据。** 在两种大写字母组成的有序测量计划中加入 `"structure":[]`。原始记录为 2 至 32 条，每条长 1 至 16，读数是正负十亿内的整数。假定空输入读数为零，每次都从相同状态开始。可用上方命令或 MCP 工具 `design_measurement`。保留所有旧记录和尝试，已经发起的配对挑战需先完成。旧结论留在 `prior`，当前结论看顶层 `status`。

**怎样选择实验？** 先测两个单字，得到每次出现该字应累加的数。再比较局部片段、开头或结尾、全局数量关系、先后顺序和二态开关。基础公式以外最多加一项，权重允许正负一至四。固定的 226 种特征对应 1,809 条候选公式。校准时，系统还会从最短的基数错例中提取七至十个字符的片段，保留可能成立的旧解释。

每次从未尝试过的一至十字符输入中选题。优先让最大一组相同预测尽可能小。只剩一条公式时，交替选择让对应特征尽量多、尽量少出现的输入。先记录预测，再把读数按顺序追加到 `structure`，上面列出了第一题四条完整记录。单字符校准上限为正负十的十二次方，其他新增读数为正负十的十四次方。失败或未知的对照允许填 null，不计为证据。最多尝试 40 次，选择公式后另需两次新复测。已经通过的公式仍可被后来的读数推翻。

**怎样知道有些历史不能忘？** 对两个不同前缀追加相同输入，分别减去原读数，比较增量。在从关开始、B 切换开关、开时才计 A 的例子里，BA 和 BAB 都读作 1，再加 A 后却分别读作 2 和 1。如果机器确定且逐步累加输出，两个前缀就必须留下不同状态。查看 `memory` 可核对四个读数。[Lean 证明](Structure.lean)还说明，只记住任意固定长度的最近片段、总长度和当前读数，仍可能无法实现首尾规则。

**实测与限制。** 运行 `node bin/falsify-skill.mjs --measure utf16`。第一项比较保留和移除开头字节顺序标记的长度差，第二项测量单字节插入后还能解出多少个大写 A。两项都通过全部 4,096 条十二字符输入的验证。这里刻意选择了能展示相关行为的字节，只测同一个运行时。

[181 道模拟题的报告](../evals/discovery/structure.md#中文结果)分别列出已有题、新题和失败。全部 16 道首尾旧题得到修正。两项组合题上，旧方法能答对的 3 道新方法全部暂缓。两组还共同误判了 6 道在允许输入长度内无法区分的题。比较结果仅适用于已知构造和各自的选题方式。
