# Did the protocol improve decisions?

**Neither pilot met its improvement criterion.** Each arm made one attempt per batch. There were no retries, incomplete responses or invalid entries. Each batch had ten ties, no gains and no losses. All final decisions were identical across arms.

| Exercise | Primary score without / with | Resolved per arm | Justified deferrals per arm | Check cost per arm |
|---|---:|---:|---:|---:|
| [Explicit rules](README.md) | 10 / 10 vs 10 / 10 | 7 | 3 | 21 |
| [Field decisions](field/README.md) | 10 / 10 vs 10 / 10 | 8 | 2 | 14 |

Each arm had zero initial overclaims, final overclaims and avoidable deferrals. On Q09 the baseline chose T3 and the protocol arm chose T2. The two options cost the same and produced the same reading. The second exercise had no differences in choices. It permitted stopping. Both arms stopped on two decisions already settled by the record and one that no offered test could settle.

## Collection and replay

We recorded the [first design](pilot/design.json) locally before collecting the first batch. After seeing its ceiling, we designed the [follow-up](field/pilot/design.json) and fixed its key and scoring before collecting fresh answers. This was an adaptive follow-up. The two primary scores have different definitions. A tie fails the stated aim of improving the score. The records were committed to Git together after collection.

Four fresh Codex sessions used the same default model settings in this environment. Each read a separate UTF-8 prompt file once. The task instructions requested no additional tools or code for solving. The shared prefix is in each design. The baseline received compact public JSON. The protocol arm received the extra line, the [full protocol at collection](protocol.txt), a newline and the same JSON. The first batch launched the baseline first. The second launched the protocol first. Within a batch, both sets of choices were saved before either session received its own selected observations. The second message used “Here are your committed observations. Decide now under the original rules. No tools. Return JSON only.” followed by the corresponding reveal JSON.

After the pilots the distributed skill clarified the distinction between direct measurement and competing causes, refined the test selection wording and added an optional tool pointer. The replay checks the exact earlier text. The pilots did not evaluate those later edits or interactive tools.

The [first responses](pilot/) and [second responses](field/pilot/) include choices, selected observations and decisions. Run `node tests/explore-pilot.mjs` from the checkout to check file hashes with normalized line endings, regenerate the reveals and score the responses. For row-level output use the score command in each exercise's guide. No model is called by replay.

A separate same-family session reviewed the field task and outcome texts after collection without the author's labels. [Its entries](field/review.json) are the initial decision, preferred check and final decisions for T0–T3. All agreed. It flagged three ambiguities. F05 assumes the original inspection concerns handoff. F08's first check returns the hotel's UTC offset without explicitly promising that in its description. F09 assumes the recording was cut while the live performance could continue. We kept the original wording and scores.

The participants, reviewers and exercise designers can share biases. The operator knew the keys. Isolation depended on message routing and instructions. No external blinding or tamper-proof time record is claimed. Check costs are fictional. Additional context, inference time and compute were not matched. There was one session per condition per exercise. The first supplied the interval rule, the second still supplied choices and a simple decision policy. Neither measures the ability to invent new rival explanations, carry out real experiments or improve open-ended research. A more informative test would withhold the menu of checks and use fresh decisions and independent adjudication.

## 中文

**两轮均未观察到额外收益。** 第一轮提供明确区间规则，每组 10/10，检验成本各 21。第二轮只给情境、备选核查和决策条件，允许免费停止，每组仍为 10/10，成本各 14。两组的终判完全一致，第一轮各暂缓 3 题，第二轮各暂缓 2 题。没有删题或重试。第一轮第 9 题选了不同的等价检验。

第一轮出现满分后才设计第二轮。每轮均在收集回答前把题目、答案和计分规则存入本地，收集结束后一并提交。四个独立会话使用同一环境下的默认模型设置，每个条件只跑一次。各组先提交初判和检验选项，两份都保存后才分别揭示对应观测。第二轮另有一个未看标签的同系列会话复核，判断相同，并指出交接时间、时区信息和录音截断三处表述有歧义。

试验后又澄清了测量判断和归因的区别、选取检验的措辞，并补上可选工具入口。试验对应存档的协议文本，未测这些后续编辑和交互工具。这里的成本只指模拟检验，未等量控制模型计算、时间或上下文长度。出题、作答和复核可能存在共同偏差。题目已经给出有限选项，基线也满分，不能推断协议提高了一般推理能力，也不能据此判定协议对其他任务无用。
