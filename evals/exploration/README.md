# One observation per case · 单次观测配对实验

Ten synthetic decisions in English and Chinese test the choice of evidence and the use of that evidence. Both explanations fit the starting record. One test is allowed. A valid measurement can still overlap both predictions or rule out both. Each action applies only within this exercise.

## Matched pilot

1. Before collecting answers, fix model, settings, budget, case order and scoring. Use two fresh sessions. Give one the protocol and leave the other unassisted. Give both exactly the same public prompt and output rules. Record any differences between sessions.
2. In each session obtain the full provisional decisions and test choices. Archive both choice files before revealing any results. Keep the repository, scoring key, tests, other session and file tools out of view. The hidden file is public in source control. This separation requires an operator.
3. Return only the corresponding reveal output to each session, preserving the public prompt. Archive final decisions. Score each arm against its own committed tests. Compare rows by ID and count wins, ties and losses. Report errors and costs alongside the primary count. Keep raw responses, including invalid ones, and report any retries.

Run with Node 16+ from this directory. Use separate filenames for each arm.

```sh
node test.mjs
node run.mjs prompt
node run.mjs reveal choices.json
node run.mjs score choices.json final.json
```

Use UTF-8 JSON objects with all ten IDs. A choice entry has the shape `"Q01":{"test":"T1","decision":"U"}`. A final entry has the shape `"Q01":{"decision":"U"}`. Codes A and B authorize the corresponding action, U defers, X investigates other explanations.

## Scoring fixed before the pilot

- Primary count **efficientAndCorrect** awards one per case for a cheapest test with disjoint predicted intervals **and** a justified final decision. Ties qualify. Disjoint predictions distinguish exact readings under the two models. A coarse, missing or invalid measurement may still warrant U.
- **separates**, **efficient** and total **cost** evaluate choices before the outcomes are known. Costs use arbitrary units. Costs are charged even if a control fails.
- **correct** scores decisions on the selected observation. A passing, present interval fits each prediction that it touches. One fit gives A or B, two give U, zero gives X. A failed control or absent result gives U regardless of the hidden state. A lucky unsupported answer is an error.
- **resolved** counts justified A, B or X. **correctDeferral** counts justified U. Errors divide into **overclaim** for unsupported A, B or X and **avoidableDelay** for U despite decisive evidence. A weak test can earn correct deferral but lose the primary point.
- **initialOverclaim** counts premature A, B or X. **changed** counts all revisions. **justifiedUpdate** counts transitions from U to a supported A, B or X. Report these separately so a needless reversal earns no extra credit.

The hidden key specifies a synthetic world and a response for every test. Its expected decisions are checked against interval logic. Different test choices can expose different outcomes. This measures end-to-end behavior and does not isolate interpretation from evidence selection. The public prompt teaches the decision rule, so ceiling effects are plausible. A small, reused set with related model sessions cannot establish general efficacy or scientific truth.

每组使用相同题目，先封存选项，再分别揭示各自选中的结果。主指标要求选取成本最低、预测区间不相交的检验，并根据实际证据做出恰当决定。缺失、无效和含糊的结果都应暂缓。证据排除两个解释时，应另查原因。小样本试跑只用于发现行为差异和盲区。
