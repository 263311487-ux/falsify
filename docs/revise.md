# Reopen an experiment

[中文](#中文) · [Next experiment](expand.md) · [Interactive lab](revise.html) · [Example](revise.json) · [MCP](mcp.md#revise-the-measurement) · [Comparison](../evals/discovery/revision.md) · [Lean](Revision.lean)

A rule that counts A passed the old matched pair. Neither input contained four consecutive As. What if a run of four contributes an extra unit? Both rules explain every old reading. The new experiment keeps the old failures and asks what to measure next.

## Run locally

```sh
node bin/falsify-skill.mjs --measure --file docs/revise.json --json
node bin/falsify-skill.mjs --measure decode
node evals/discovery/revision.mjs --check
```

The first command **plans** a test. Supply measurements yourself. The second measures Node's built-in decoder locally. The third reproduces a synthetic study. All three work in the complete preview on Node.js 16+ without installing dependencies.

### From a previous plan to a new prediction

Use a [measurement plan](measure.md#supply-your-own-plan) with exactly two uppercase symbols, ordered records and the original event history. Finish both observations of any requested matched challenge. Add `"revision":[]` even if the earlier result appeared satisfactory. The same plan works inside `{"plan": ...}` for `design_measurement`. The existing two-to-four-symbol planner remains available without `revision`.

Open [revise.json](revise.json). There are seven previous readings. Four occurrences of A gave 4 twice on the matched pair. The wider search has **15 fits**, including the earlier rule. Write down all three forecast groups before measuring. For this worked example the synthetic instrument adds the count of overlapping AAAA windows to the count of A.

| Input chosen by the search | Predictions | Reading | Remaining | Fresh matches since selection |
|---|---|---:|---:|---:|
| BBBBAAAA | 3, 4, 5 | 5 | 5 | 0 |
| BBAAAAA | 5, 6, 7 | 7 | 1 | 0 |
| AAAABABA | 7 | 7 | 1 | 1 |
| ABABBAAB | 4 | 4 | 1 | 2 |

To reproduce this simulation, append the readings below to `revision`, one at a time. Re-submit the plan with the earlier fields unchanged. The result keeps earlier conclusions in `prior`. Inspect the current top-level `status`, `rule`, `next` and `history`.

```json
[
  {"trace":"BBBBAAAA","control":"pass","value":5},
  {"trace":"BBAAAAA","control":"pass","value":7},
  {"trace":"AAAABABA","control":"pass","value":7},
  {"trace":"ABABBAAB","control":"pass","value":4}
]
```

The third row exposes why unique means *within the search*. The rule `+A+AAAA` predicts 7. Adding another unit for each `AAAAB` predicts 8. The extra term was zero on all previously trusted traces. This outside rival fits them all. It is a counterexample to unrestricted uniqueness. It can fail too.

### What the program can and cannot infer

- **Evidence.** `development` counts original rows plus accepted old events and challenge readings. Their role is fitting only. Controls marked `fail` or `unknown` are ignored and their attempted traces are excluded. `excluded` counts those earlier attempts. The planner trusts the original records. If an instrument is later found unreliable, review its entire history before continuing.
- **Search.** Count overlapping occurrences. Keep all 232 original signed sums of one to three distinct symbol or pair counts. Add every signed sum of one or two distinct counts with pattern length one to four. Deduplication leaves 1,960 expressions. There is no intercept. `count` includes all surviving fits. `originalFits` counts survivors from the smaller family. `candidates` shows at most 12. `rule` is null unless exactly one expression remains. The expansion and its limit are specified by the authors. The search selects the actual features and signs.
- **Choice.** For a tie, evaluate every previously untried trace of length one to eight. Minimize the largest prediction group, then the sum of squared group sizes. For a sole fit, favor the largest number of previously unseen distinct length-five patterns, then the greatest total count of active terms ignoring signs. Break remaining ties by shorter input then alphabet order. `next.boundary` gives one rival formed by adding a fresh length-five pattern when possible. Only the selected test is planned. The rival is outside the 1,960 candidates and cannot silently become a new fit. No such rival in the current test does not establish completeness.
- **Retest.** Append at most 12 events, each matching the then-current `next.trace`. Only `pass` with an exact integer value can exclude rules. `fail` or `unknown` allows a null reading. All attempts use a slot. Failed attempts supply no confirmation. A test that selects the sole fit supplies zero retest credit. Two later trusted matches give `survived`, still provisional. A later miss can invalidate it. The remaining statuses are `open`, `pending`, `same-trace-conflict`, `out-of-family`, `indistinguishable` and `exhausted`. Exhaustion at step 12 takes precedence over a positive status. Check `retests` separately.
- **Scope.** Use safe, feasible probes and non-sensitive data. The tool may return symbols, traces and values. Replay checks order, not timestamps, independence or truthfulness. A selection under exact equality is unsuitable for noisy counts without a separate measurement model. Normal CLI completion exits 0, including refutations. Invalid input exits 1. For inline JSON use `--file -` up to 65,536 UTF-8 bytes.

### A real decoder

The live example uses `URLSearchParams` with an input alphabet chosen to isolate a known behavior. A stands for a percent sign and B for the digit 4. Only `%44` decodes to D in these strings. No URL is opened. The program collects two related outputs from the same runtime.

- **Percent signs remaining.** The old matched pair yields 2 and 3, contradicting every deterministic rule using just the six shared counts. One wider fit remains, `+A-ABB`.
- **Letters D produced.** All four initial readings are zero. The old family lacks a constant zero rule. This only defeats that restricted menu. The wider search starts with 1,152 fits. Five proposed inputs narrow them to 297, 104, 18, 5 and 1. The selected formula is `+ABB`.

Both rules matched two fresh retests and all 512 length-nine inputs per output. The program fixes all forecasts first. Calibration uses separate eleven-character inputs. Inspect each output's `status` and `check.failure` for the reserved result. `report` describes the earlier discovery run. `python -B tests/revise-oracle.py` independently compares both learned counts to Python decoding on all 2,046 traces of lengths 1–10 and verifies the finite search. The two counts are related and the alphabet is deliberately restricted.

### Try to break it

[The lab](revise.html) simulates four instruments. Its archive includes one more old reading, `ABBAAB`, than the small CLI example, so its first proposal differs. Case 3 runs out of candidates. Case 4 is a deliberately constructed failure. The wrong fit `+A+BABA` passes twice and misses 111 of the 512 longer forecasts. Its first miss is `AAAABBABA`, where it predicts 7 and the simulator returns 6. This is separate from the [1,688-generator study](../evals/discovery/revision.md), which uses two common validation inputs and a length-ten scoring grid.

[Lean 4.24](Revision.lean) shows that an included true predictor survives reliable readings, and a discriminating probe strictly reduces a fixed candidate list on any accepted reading. Uniqueness identifies truth under the stated premises. A missing term can make those premises false. The proofs do not verify JavaScript, the physical instrument or the completeness of the search.

## 中文

打开[离线实验室](revise.html)，或在完整项目目录运行上面的命令。第一条只设计和回放实验，第二条在本机实测 URL 解码行为，第三条复核模拟题。五项 MCP 工具中仍用 `design_measurement`，无需改客户端配置。

**重新检验旧结论。** 对只含两种符号的[有序实验计划](measure.md#中文)，保留原始记录、事件和配对读数，增加 `"revision":[]`。已经开始配对时，先把两次读数记录完。原有结论保存在 `prior`。包括失败在内的可信读数都用于重新筛选。对照失败或未知的读数不参与拟合，尝试过的输入不能重新算成新证据。

**选择下一次测量。** 原有 232 条公式全部保留。再选一至两种长度不超过四的片段，对出现次数分别加减，去重后一共 1,960 条公式。允许重叠。程序只在给定范围内生成并筛选公式。并列时，选最坏情况下留下候选最少的输入，再比较各预测组大小的平方和。只剩一个解时，优先让新输入包含尽可能多的未见五字符片段，再尽量多地触发公式中的计数项。其余并列先选短的，再按字母表顺序。

**看懂复测。** [示例](revise.json)中的七条旧读数允许 15 条公式。先保存 `next` 里的预测。对上表中的四次模拟读数，按顺序一次一条追加到 `revision`，每次重交完整计划。第二次只剩 `+A+AAAA`，即 A 的个数加连续四个 A 的出现次数。这时复测次数仍为零。第三条输入上，范围外的 `+A+AAAA+AAAAB` 也符合此前全部读数，却预测 8 次。新读数 7 才把两者分开。这类额外反例见 `next.boundary`，不计入候选数。

每轮最多 12 次新尝试，输入长度 1 至 8。只有对照通过的读数才能排除候选。两次可信的新复测吻合后暂记为 `survived`。用完 12 次时查看 `retests` 和 `count`。搜索范围用尽不代表规律不存在。若有旧仪器故障，先重新审查受影响的历史读数。工具无法核实提交时间、数据真实性和测量独立性。

**实测与模拟分开。** 命令行的 `decode` 用 A 表示百分号、B 表示数字 4。只有 `%44` 会解码成 D。程序找到剩余百分号数 `+A-ABB` 和输出 D 的个数 `+ABB`。两条规律各自在全部 512 条九字符输入上吻合。两次统计共用同一个解码过程。仅统计 D 时旧读数都是零，原候选列表没有常零公式，无解不能据此推翻所有计数方法。

网页用模拟仪器，比命令行示例多一条历史记录 `ABBAAB`，所以首轮选题不同。第四题是事后构造的反例，通过两次复测仍在 512 条输入上错 111 条。[正式比较](../evals/discovery/revision.md#中文)另有固定的两条九字符复测和全部十字符计分输入。[Lean 证明](Revision.lean)中的唯一解结论依赖两个前提，真实规律在候选内，接受的读数可靠。这里没有证明真实世界满足这两个前提，也没有评估宿主模型推理增益。
