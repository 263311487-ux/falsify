# What can the measuring instrument miss?

[中文](#中文) · [Offline lab](measure.html) · [Plans](measure.json) · [MCP](mcp.md#design-a-measurement) · [Proofs](Measurements.lean)

A summary counts one carriage return (`C`) and one line feed (`L`). Another has the same totals. Yet a reader reports one break in the first string and two in the second. No deterministic calculation on those totals can fit both. Check the reader and units. If order was discarded, retrieve a retained trace or collect it on a new run. A conflict alone cannot tell you which character came first.

## Run locally

Open [measure.html](measure.html) offline for the browser experiment, or use Node.js 16+ in the unzipped project.

```sh
node bin/falsify-skill.mjs --measure breaks
node bin/falsify-skill.mjs --measure --file docs/measure.json --json
node bin/falsify-skill.mjs --measure --file docs/measure-challenge.json --json
```

Only `breaks` collects measurements. A file or `--file -` supplies one complete plan as UTF-8 JSON, up to 65,536 bytes. The planner also runs as the local MCP tool `design_measurement` with the plan inside `{"plan": ...}`. It has no file, network or command execution capability. Use non-sensitive symbols and readings. Outputs include real and proposed traces, formulas and measurements. Clients can log them. A completed search exits 0 even on a refutation. Invalid input exits 1. Inspect the status.

## What did the search see?

The lab stores `CL` and `LC` separately from the summaries. Recovering those strings provides old information. New evidence starts when the program picks a fresh input and measures it. Here `X` is ordinary text. `+C+LC` means count C and add the count of adjacent LC. It fits both strings, as does `+L+LC`. There are 33 other, longer fits.

| New input | Forecasts of the shortest rules | Observed breaks | What changed |
|---|---|---:|---|
| C | 0 or 1 | 1 | One shortest rule remains. The 17 longer fits still matter. |
| CCXL | 2 | 3 | The favorite fails. Five three-term rules remain. |
| LXL | 0, 1 or 2 | 2 | Only `+C+L-CL` remains. No retest yet. |
| L | 1 | 1 | The selected rule has one fresh match. |

Node uses [readline](../bin/measure-cli.mjs) with a final ordinary character so even a trailing break counts. The browser reads a textarea after its native line-ending normalization. A [Python client](mcp.md#test-locally) can run the search using universal newlines. The first two experiments separately forecast all 729 length-six strings before testing them. All matched in the tested runtimes. The search gets no six-character outcomes. These are related checks of known behavior over a chosen alphabet. They give no estimate of model performance or general causation.

**Could the controls have missed the fault?** A separate reader drops every C. Both `XXXXX` and `XLXXX` still give the expected 0 and 1. Add `XXCXX`, `XCLXX`, `XLCXX` with known answers 1, 1, 2. The bad reader fails. A reading of 0 on C is therefore logged and ignored. Calibration uses length five, separate from discovery, probes and the final checks. It does not rule out every error.

## Supply your own plan

Start with [this file](measure.json). Keep only authorized, safe and feasible input symbols. All combinations used by the planner must make sense for your system. If a proposal cannot be tested, defer it. The tool does not know what the symbols mean.

```json
{"version":1,"alphabet":"CLX","records":[{"trace":"CL","value":1},{"trace":"LC","value":2}],"events":[]}
```

1. Give 2–4 distinct uppercase ASCII letters in `alphabet` and 2–32 original records. Every record needs an integer `value` of magnitude at most one billion. Supply either a `trace` of 1–16 symbols in every record, or `counts` in every record. Counts are nonnegative integers in alphabet order, summing to 1–16. With counts only, leave `events` empty and omit `challenge`. A one-based `witness` identifies a conflict in original symbol totals. `need-traces` means the ordered search has not run, even if the totals are consistent.
2. Record `next.trace` and `next.predictions` before observing the result. Then append an event such as `{"trace":"C","control":"pass","value":1}` to `events`. Submit the complete plan again. Use `pass` only for a trusted exact reading. Use `fail` or `unknown` for a failed or unavailable control, with an integer reading or `null`. Failed or unknown checks consume the input and one slot but cannot change the fits. A later failed control does not retract earlier events automatically. If it undermines the same source, revisit affected records, preserve the original log and begin a new run.
3. A plan accepts up to 12 ordered events. Each must match the next proposed trace at that step. Keep earlier data fixed. The replay reconstructs the recommendations from the submitted history. It cannot certify when a reading was made, input freshness outside the plan, source independence or the reliability of a control.
4. The search enumerates sums of one to three distinct counts with coefficients +1 or −1, no intercept. Each count measures one symbol or ordered pair. Overlaps count, so `AAA` contains two `AA` pairs. There are at most 9,920 rules. `total` counts all exact fits. `terms` is the minimum size and `count` counts all fits of that size. `candidates` lists up to 12 shortest formulas. Prediction groups include the number of shortest rules per value and one example. All fits participate in selection, including unlisted rules.
5. Probes range over fresh traces of lengths 1–4. `worst` and `allWorst` count the largest group sharing a prediction among shortest and all fits respectively. With a tie the search minimizes `worst`. With a unique shortest rule it minimizes `allWorst` to challenge it. Ties go to shorter inputs then alphabet order. If only one rule fits, the next fresh trace is a retest. A successful retest increments `retests` only for a rule already leading alone. New selection resets the counter. `history` preserves predictions, outcomes and exclusions. `revised` means all shortest fits failed, even if the search found no replacement.

| Search status | Interpretation |
|---|---|
| `same-trace-conflict` | Identical original traces disagree. Check `conflict`, units, noise and unmeasured state. |
| `out-of-family` | No tested expression fits all accepted readings. |
| `open` | Several shortest rules disagree on a feasible probe within the search. |
| `pending` / `survived` | A unique shortest rule has zero / at least one fresh match since selection. Longer fits may remain. |
| `indistinguishable` | Unseen probes remain, but none separates the shortest rules. |
| `exhausted` | The event or input budget ran out. Inspect the fit and retest counts separately. |

## Challenge the whole representation

With one shortest fit, add `"challenge":[]` and keep the original records and events fixed. The program considers every two-symbol subset of the alphabet. For each, it pairs fresh length-eight traces with identical symbol and adjacent-pair counts. It maximizes the number of triple counts that change, keeping the first pair encountered on a tie. This is a bounded search for a specific omitted feature. It does not cover every sequence or type of interaction.

[Example](measure-challenge.json) · [Submit observations](mcp.md#challenge-the-measurement-method). A rule counting BB predicts 2 on both `AAABBABB` and `AABAABBB`. A simulated system counting BB plus BBB returns 2 and 3. No deterministic function of those six shared counts can produce both readings. Trying a more complex formula over the same counts cannot help.

Record `challenge.prediction` for both traces first. Append up to two events in `challenge.nextTrace` order using the same controls. The top-level status is current. `prior` is history. One trusted miss gives `rule-refuted`. Two trusted unequal outcomes give `family-refuted`. If the first misses, still finish the pair. Otherwise expect `challenge-pending` until both readings arrive, then `inconclusive` on insufficient controls or `challenge-matched` on two trusted matches. Keep new hypotheses separate and reserve new inputs before claiming a repair. With two symbols, [reopen the search](revise.md) even if the earlier pair passed.

**How often was it useful?** In the [first study](../evals/discovery/measure.md), fitting and one successful validation still left 84 errors on 208 synthetic tasks containing triples. A [targeted follow-up](../evals/discovery/blind-pairs.md) turned all 84 into deferrals. When four-symbol patterns mattered, the same test left 144 errors on 416 cases. A pair with no run of four As cannot reveal a dependency on AAAA.

[Lean](Measurements.lean) proves information loss, when two exact predictions can be distinguished and the line-break identity for the specified parser. It does not verify JavaScript, the instruments or their connection to the model. Run `lean docs/Measurements.lean` with Lean 4.24 and `python -B tests/measure-oracle.py` for independent checks.

## 中文

[双击离线实验页](measure.html)，或在解压目录运行上面的三条命令。第一条用 Node.js 的逐行读取功能实测换行次数。后两条只规划或回放实验。也可通过 [MCP](mcp.md#设计新测法) 调用 `design_measurement`。请使用非敏感输入，客户端可能记录参数与结果。

**先问原记录省掉了什么。** 两条摘要各有一次回车 C、一次换行 L，输出却是 1 和 2。只看总数的任何确定性公式都无法兼容这两个精确读数。先核对测量仪、单位、噪声和状态。实验里另存了原始顺序 CL 和 LC。提取顺序属于重新利用旧记录。没有原始序列时，必须另行采集，不能猜出旧记录的排列。

**先写预测再读数。** 两条最简公式都统计紧邻的 LC，一条再加 C 的次数，另一条再加 L 的次数。程序自动选出 C，实测 1。剩下的最简公式预测 CCXL 有两次换行，实测 3 次。重新挑出的五条公式遇到 LXL 后只剩一条。此时复测次数仍为零。用新输入 L 测到 1，才获得第一次复测。最终公式把 C 和 L 的个数相加，减去相邻 CL 的对数。X 代表普通字符。

**检查仪器。** 浏览器用文本框的换行处理规则，命令行用 Node.js。两者都先固定预测，再分别测量全部 729 条六字符输入。故障示例故意漏掉 C，只拿不含 C 的样本校准时发现不了。补入单独的 C、CL 与 LC 后能检出故障。对照失败的读数保留在历史中，不参与筛选。此处仅覆盖指定符号和已知行为。

**换自己的数据。** [示例文件](measure.json)中，`alphabet` 为 2 至 4 个不同的大写英文字母，`records` 有 2 至 32 条。每条用 `trace` 表示 1 至 16 个符号的顺序，或全部用 `counts` 按字母表顺序提供各符号出现次数。后者只能查总数冲突，会返回 `need-traces`。数值为绝对值不超过十亿的整数。相同原始序列的读数仍冲突时，先查 `conflict` 指向的行。行号从 1 开始。

每次先记下 `next.trace` 和预测，再把测得的读数追加到 `events`，重交完整计划。最多 12 次。只有对照通过的 `pass` 读数才会用于筛选。`fail` 和 `unknown` 允许读数为 `null`，这条输入已使用。若后续发现同一来源早先的读数也不可靠，请保留旧日志并剔除受影响的证据，重新开始。回放只能核对顺序，无法核实采集时间和真实性。请仅执行安全、可行且有授权的测量。

搜索会组合一至三种单字符或相邻字符对的次数，每项加或减一次，允许重叠。`total` 为全部拟合数。`count` 为并列最简数，最多展示 12 条。优先挑选即使在最坏情况下也能尽量减少并列候选的输入，长度限 1 至 4。唯一最简公式出现后，用所有较长候选一起挑选复测输入。`pending` 表示尚无新复测，`survived` 只说明有过吻合。搜索无解、预算用完、候选分不开时，分别返回 `out-of-family`、`exhausted`、`indistinguishable`。命令行正常完成即返回 0，包括发现反例的情况。

**检验整套测法。** 有唯一最简公式时，加入 `"challenge":[]`，或打开[配对示例](measure-challenge.json)。系统在任意两种符号组成的八字符输入里，保持所有单字符和相邻对计数不变，尽可能多地改变三连计数。先记录两条输入的共同预测，按 `challenge.nextTrace` 顺序把两次读数追加到 `challenge`。一次可信失误足以推翻当前规则。两个可信读数不同，才能据此推翻只用这些计数的所有确定性公式。检查最外层状态，`prior` 只保留先前结论。通过配对仍可能漏判。对于两种符号的有序记录，可以[重新寻找测法并复测](revise.md#中文)。

[首轮比较](../evals/discovery/measure.md#中文)和[针对性复查](../evals/discovery/blind-pairs.md#中文)保留了通过复测仍出错的题。独立程序复核了 1,644 份方案、58 个配对挑战、856 道复查题和 3,279 条换行序列。[Lean 证明](Measurements.lean)覆盖数学模型中的信息损失、预测分辨能力和换行计数恒等式。程序实现、真实仪器和宿主模型的行为仍须单独验证。
