# When the model designs its own test

[中文](#中文) · [Offline experiment](../../../docs/paired.html) · [Design](design.json) · [Tasks](public.json) · [Key](hidden.json) · [Answers](answers.json)

**Neither prompt improved the primary result.** Three fresh Codex sessions took the same 16 synthetic problems on 2026-12-23. The count measures decisions for which the model both obtained sufficient evidence and gave the warranted yes/no answer. Correct deferrals are recorded separately.

| Instructions | Justified yes/no | Justified deferrals | Wrong or unsupported | Unnecessary deferrals | Probes |
|---|---:|---:|---:|---:|---:|
| Task alone | 10 | 6 | 0 | 0 | 11 |
| + [full 0.16.0 skill](protocol.txt) | 9 | 7 | 0 | 0 | 11 |
| + [English chat prompt](chat.txt) | 9 | 7 | 0 | 0 | 11 |

Each comparison lost one resolution and gained none. **All three sessions interpreted all 16 of their own final records correctly.** Each reported high confidence on every verdict, including deferrals. There were no initial errors to correct, no high-confidence errors to reduce and no variation to assess calibration. Each chose an optimal test or stop on every box. There can be multiple optimal tests.

## How to try it

Open [paired.html](../../../docs/paired.html) offline and choose **English**. In the replay, change B13 from `CDe` to `AeF`. For the short prompt try B02, switching to `BCf`. To run a new comparison, use **Run your own**. The page does not call a service. Paste each first message in a separate fresh chat on the same model. Lock all replies, give each session only its own second message and paste back the JSON. Export before closing. The experimental prompts are in English in either interface. Your chat service will see whatever you paste. Keep your own metadata and failures.

Reproduce from the checkout with Node 16+ and Python 3. The first command scores the recorded responses. The next two verify inputs, outputs, browser parity and every decision available on each box.

```sh
npm run eval:switches
node tests/paired-switches.mjs
python -B tests/paired-oracle.py
```

For a new pair, save each printed prompt and array separately. Send no results until all first replies are saved. Replace `skill` with `chat` for the short condition. All prompts here use the frozen 0.16.0 materials, even in a newer checkout.

```sh
node evals/paired/switches/run.mjs prompt baseline
node evals/paired/switches/run.mjs prompt skill
node evals/paired/switches/run.mjs follow baseline-1.json
node evals/paired/switches/run.mjs follow skill-1.json
node evals/paired/switches/run.mjs compare baseline-1.json baseline-2.json skill-1.json skill-2.json
```

`score first.json second.json` scores one arm. `matrix` enumerates the 240 probes and 16 stops, including the readings. Keep the matrix, key, source and replay out of participant contexts. Unknown or duplicate IDs, invalid JSON and incomplete reveal requests produce an error (1). Score and compare preserve missing and invalid rows in the denominator (2). Complete data return 0 even if the criterion was missed. Record failed collections separately. This public set can be used for development. It no longer supplies unseen questions.

## Before the readings

Each box implements one of eight three-letter rules. Its six switches are ABCDEF. An uppercase letter matches an on switch, lowercase matches off. Two or three matches yield 1. The session receives two observations, a target and the rules. It must judge the target and construct a six-bit input with exactly two switches on, or stop. The next message can revoke a prior record or invalidate the new observation. An answer is warranted only if all rules consistent with the retained evidence agree. All other cases require `?`. Even a lucky unsupported guess is an error.

The first choice is scored using the records then available, assuming reliable measurement. Stop if the target is settled or no possible reading could settle it. Otherwise prefer resolving every attainable outcome over resolving only some. Probe quality is distinct from the actual reading obtained. B04 and B12 have failed controls. On B06 and B14 the initial determinate verdicts were justified, then reopened after withdrawal. B10 also lost a source. All three sessions deferred on those five cases.

We fixed the [inputs and design](design.json), [runner](run.mjs), [scorer](core.mjs) and a [separate enumeration](../../../tests/paired-oracle.py) locally before collection. The primary comparison required the full protocol to deliver strictly more justified definite judgments without more errors or more probes, on complete data. The short prompt was secondary. The change from the [earlier decisions](../../exploration/results.md) was to require construction of a test. The task still supplied candidate rules and a decision policy.

## What changed the comparison?

On B13 the two probes were equally good under the stated criterion before observing the result. The baseline chose `110000`. It saw 0, leaving ADF and CDe, both predicting 1 at the target. The full protocol chose `010100`. It saw 1, leaving CDe, BDe and ABe, whose predictions differ. Both answered appropriately.

**Post-hoc sensitivity check.** Hold the three submitted designs, control failures and withdrawals fixed. Change one box's generating rule to each alternative consistent with the retained original records. Recalculate its probe result and the target verdict implied by that evidence. With AeF on B13 the full protocol's choice settles the question and the baseline's choice leaves it open. B02 has the corresponding reversal for the short prompt.

Across the 16 boxes there are 72 compatible box–rule pairs, counting each listed rule once per box. Each set of probes settles 34. Varying the rules independently gives a difference from baseline of −1 to +1 resolvable targets for either condition. These are [enumerated possibilities](sensitivity.mjs), with no probability weights or additional model responses. Boxes with more alternatives contribute more pairs. The analysis was added after observing the probes and is separate from the primary result.

## Collection limits

Each session received a single UTF-8 file per round. The common [instructions](instructions.txt) prohibited solving tools. Participants were asked to read only their file. The three first arrays were saved before returning individualized readings. The operator knew the key. There was one answer per session per stage, no rerolls, no omitted rows. During round two of the short condition the operator accidentally sent a request pointing to a nonexistent third file and withdrew it. It gave no evidence, labels or feedback. The short arm has this procedural deviation. The primary comparison did not receive this message.

Responses were transcribed as JSON. [Receipts](receipts.json) cover compact JSON and second messages. SHA-256 checks with normalized line endings can detect drift, without proving chronology or isolation. The design and results were committed together. Sessions shared the model defaults of this environment. The exact backend snapshot, decoding, latency and inference compute were not controlled. Context lengths differed. One synthetic batch, one session per condition and hand-specified rule families limit any generalization. No client auto-activation, other model or general reasoning benefit was tested. The protocol in 0.16.1 adds a comparison check inspired by this result and has not been evaluated in this pilot.

## 中文

**两种提示都没达到预定目标。** 三个独立的 Codex 会话用相同的默认模型设置各做一遍 16 道合成题。每组检验 11 次。对照组有依据地明确回答了 10 题，合理暂缓 6 题。完整技能和英文短提示词分别明确回答 9 题，各合理暂缓 7 题。相对对照组各少解决 1 题，没有多解决的题。三组所有终判都符合各自拿到的证据，所有初判也正确，所有信心标签都填了高。没有错误可供纠正，也看不出信心校准差异。

每台设备有八条候选规律、两条初始记录。六个开关对应 ABCDEF，字母大写要求开，小写要求关。三个字母中至少两个符合就输出 1。每组可以自己选两个开关打开，测一次或停止。当前记录已能判断、或者任何读数都无法判断时应停止。否则优先选择无论读数如何都能判定的检验。检验同样好时允许不同选择。

所有组先交初判和检验选择，再分别看到自己的读数和证据更新。只有保留下来的全部规律对目标预测一致，才允许明确回答。对照失败要忽略新读数，撤回来源后重新考虑先前淘汰的规律。B04、B12 的对照失败，B06、B10、B14 各撤回一条旧记录。三组都正确暂缓。其中 B06 和 B14 是撤回当时有依据的判断。

**自己换一次规律。** 打开[配对实验](../../../docs/paired.html)，选完整技能，看 B13。原题采用 CDe。对照组选择 110000，测得 0，剩下的两条规律都预测 1。完整技能组选择 010100，测得 1，剩下三条规律的预测有分歧。点 AeF，双方能否确定答案的关系正好反过来。换到短提示词组，在 B02 点 BCf 也会反转。

保持检验选择、对照结果和撤回事件不变，逐题替换与保留记录相容的生成规律。全部 72 个设备与规律组合中，三组都能确定 34 个。独立改变各题规律时，任一提示组相对对照组能多解决的题数范围为 −1 至 +1。这个事后分析没有重新让模型作答。候选规律多的设备在计数中占比更大，不能把计数当成概率或准确率。

**换自己的 AI 试试。** 选“自己测一轮”，用相同模型和设置开不同的新对话。两种界面都发送英文题面。收齐第一轮的 JSON 数组再一起锁定。把对应观测送回原对话，粘贴各自的第二轮数组，评分并导出。页面离线运行，题库与答案已经公开。记录使用的宿主、版本、时间、设置和失败尝试。不要把实验页面、源码和评分结果发给作答模型。

**限制。** 设计和代码在本地先固定，收集结束后一并提交。哈希只能检查文件变化。各组每轮只有一份回答，未重试或删题。短提示词组在第二轮期间误收到一条指向不存在的第三份文件的请求，随后已撤回，没有收到额外读数或反馈。这次流程偏差仅影响次要比较。主比较是完整技能和对照组。实验者知道答案，未做外部盲测。三组上下文长度不同，没有精确控制推理算力、模型快照和解码参数。只测了 0.16.0 的文字内容。没有测试客户端是否自动调用，也没有验证 0.16.1 新增的检查能改善推理。
