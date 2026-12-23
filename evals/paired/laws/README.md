# Can the model replace two failed rules?

[中文](#中文) · [Offline lab](../../../docs/laws.html) · [Design](design.json) · [First message](instructions.txt) · [Tasks](public.json) · [Key](key.json) · [Answers](answers.json)

**All three sessions solved all eight cases. Neither prompt improved the final result.** Each model session had to invent two formulas and a test for each simulated device. It received five initial records and a description, without a list of candidate mechanisms. After the new measurements it had to keep a formula, replace it or defer. We used the same 0.16.1 text that existed before this experiment.

| Condition | Initially had an exact rule | Probes with different forecasts | Both failed, then recovered | Final exact | Held-out matches |
|---|---:|---:|---:|---:|---:|
| Task alone | 7/8 | 7/8 | 1/1 | 8/8 | 640/640 |
| + [full protocol](protocol.txt) | 7/8 | 8/8 | 1/1 | 8/8 | 640/640 |
| + [short chat prompt](chat.txt) | 7/8 | 8/8 | 1/1 | 8/8 | 640/640 |

All 48 first formulas matched their five initial records. Each session used eight probes, one per box. No invalid rows, losses of initially perfect rules, deferrals, retries or exclusions. A complete fit establishes the input-output relation on this domain only. The 640 held-out observations share eight underlying mechanisms.

## The case that broke both ideas

In M03, a printer produces x cards using y ink colors. The five old orders have y = x + 1. In the full protocol session the model offered `3*x+y+8` and `x+3*y+6`. Both predict all five observations. It selected one card in eight colors. The first rule predicted 19 seconds, the second 31. The simulated machine took **13**.

Two shared tests held x at four while changing y from two to eight. Both took 25 seconds. All three sessions removed y and gave `4*x+9`. They got all 80 reserved inputs right. In the [lab](../../../docs/laws.html) switch between A, B and C. As a check on the score, try `4*x+9+max(0,x-8)`. It fits every observation used in the exercise but fails on 48 held-out points.

**A probe that taught less than it seemed.** On M06 the baseline predicted the train's position using `x%y+1` and `min(x+1,y)`. At its chosen (8,3) both return 3. Both prompt sessions chose (8,8), where the formulas return 1 and 8. This one extra split brought no final gain. The shared inputs already distinguished the proposals. The final scores cannot isolate the effect of the self-selected test.

## Protocol and scope

- A separate session in the same model family produced all eight synthetic mechanisms and supplied their hashes. The operator fixed the [runner](run.mjs), [scoring](core.mjs), [arithmetic](formula.mjs), prompt files and criteria locally before reading the answer values. Files were committed together afterwards. Hashes check consistency and cannot prove timing or isolation. The operator could access the key.
- Three fresh Codex sessions, one per condition, inherited the same default model settings with no prior conversation supplied. Each was asked to read only one UTF-8 message per round and use no solving tools. They saw three scheduled coordinates per device, then chose a fourth distinct coordinate. All first replies were saved before generating the follow-ups. Each session received the three common readings and its own probe. The [receipts](receipts.json) cover compact JSON transcriptions and the follow-ups. Replay verifies their digests after LF normalization.
- The goal was strictly more final rules matching every cell, with no fewer held-out matches, no additional probes and complete valid data. The primary comparison was full text versus task alone. The chat condition was secondary. The scoring program evaluated the submitted first formulas at the probe, even if the models did not explicitly state the numerical forecast. It credits recovery only when both formulas fit the five records, each fails on at least one of the four new readings, and the final rule is exact.
- Inputs are integers 1 through 12 on each axis. Only 1 through 8 were visible. The 80 inputs where x or y exceeds 8 remained reserved. Expressions use bounded integer arithmetic with the grammar in the [instructions](instructions.txt). The evaluator never runs supplied JavaScript. The key contains one generating mechanism. Different expressions can yield the same table.
- Context descriptions suggested useful features. The algebra and domains were supplied. Candidates could ignore listed inputs but the model could not measure a third input. [Auditing missing fields](../../../docs/variables.md) is a separate deterministic exercise. No independent replication, exact compute matching, external blinding, backend snapshot or client auto-activation check is claimed. One batch cannot establish general reasoning gains. The revised guidance in 0.17.0 has not been tested on new model sessions.

## Reproduce

Run from the checkout with Node 16+ and Python 3. No network or model call is needed.

```sh
npm run eval:laws
node tests/laws.mjs
node tests/law-formula.mjs
python -B tests/laws-oracle.py
```

For a new comparison, send each printed message to its own fresh session with matching settings and no extra tools. Keep all replies and failed attempts, using separate UTF-8 JSON files. Give the second message to that same session only after saving **all** initial arrays. Keep the key, lab, transcripts, workspace and result files away from participants. The questions are now public development cases. Use unseen problems to test a future revision.

```sh
node evals/paired/laws/run.mjs prompt baseline
node evals/paired/laws/run.mjs prompt skill
node evals/paired/laws/run.mjs follow baseline-1.json
node evals/paired/laws/run.mjs follow skill-1.json
node evals/paired/laws/run.mjs compare baseline-1.json baseline-2.json skill-1.json skill-2.json
```

Use `chat` for the short condition or `score first.json second.json` for one arm. All prompts are frozen. Duplicate or unknown IDs, a missing first ID at reveal and unreadable input return 1. Invalid probes get no probe reading. Invalid rows at scoring receive zero points and return 2. A valid explicit deferral has zero points. An incorrect fit to the original records is tracked separately from invalid syntax. Successful replay returns 0 regardless of the score.

## 中文

**对照组、完整协议组和短提示词组的最终成绩相同。** 三组各做八题，每题自己提出两条公式和一个检验。看到新记录后再交一条公式，也可以暂缓。没有提供候选规律清单。每组最终都在全部八题的 12 × 12 输入范围内预测正确。

第 3 题印刷店的五张旧订单都有一个共同点，颜色数比印量多一。完整协议组给出两条规律，都能解释过去。只印一张、用八种颜色时，两条规律分别预测 19 秒和 31 秒，模拟设备只用 13 秒。再看相同印量的两次共同测量，印四张时，无论两种颜色还是八种颜色都要 25 秒。三组最终都去掉颜色数，改为 `4*x+9`。剩下的七题都已在第一轮提出过完全吻合的规律。

在[离线实验室](../../../docs/laws.html)点 A、B、C 看预测错误分布。也可以在第 3 题输入 `4*x+9+max(0,x-8)`。它解释每条可见记录，但会在留出的 80 个输入中错 48 个。第 6 题对照组自选的输入没有区分两条初始规律，两个提示组的选择可以区分。共同观测已能分辨，最终成绩没有变化。

每道题先给五条记录和三个共同检验的输入坐标，每组再自行选择一个不同的输入。三组第一轮回答全部保存后，才分别发回四条读数。首次预测由已提交的公式计算。只有两条公式都符合原始记录、都在新读数上失败、修正后全部吻合，才计一次修正成功。每题的 80 个留出点都满足 x 或 y 大于 8，作答前没有见过。每组共 640 个留出点，来自八条规律，不能当作 640 次独立实验。

出题和作答来自同一模型家族的不同会话。预先固定了文件与标准，只对 0.16.1 的文字做了同一默认模型设置下的单次比较。没有控制精确推理算力和后端快照。没有重试、删题或外部盲测。场景本身提供了线索，表达式范围和输入变量也已给定。0.17.0 加入的新检查没有接受新一轮模型评测。另见[数据缺列检验](../../../docs/variables.md#中文)。
