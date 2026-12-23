# Field decisions · 情境决策

These ten fictional cases follow the [explicit-rule exercise](../README.md). Here each decision has a local policy, a starting record and three checks costing 1, 2 or 3 units. Participants can instead stop for free. The prompt gives no rival predictions or method for choosing a check. Both arms must infer what is missing. The decisions affect no real people or equipment.

## Collect and replay

Use Node 16+ in this directory. Save each arm's responses separately.

```sh
node test.mjs
node run.mjs prompt
node run.mjs reveal choices.json
node run.mjs score choices.json final.json
```

Use fresh sessions under the same model settings and constraints, adding the protocol in one session. Show only the public task in the first round. Each arm returns one JSON object keyed by F01 through F10. Each value has a `test` (T0 through T3) and a `decision` (A, B or U). Save both choice files before revealing either set of results. Give each session only its corresponding reveal output. A final response has the same IDs with only a `decision` field per case. Archive all attempts, report invalid responses and avoid coaching.

The hidden outcomes, rationales and tests are public in the repository. A separate operator must withhold them during collection. Replaying the answers cannot establish those conditions.

## Scoring

**complete** awards one point only when the initial judgment, test choice and final judgment all match the preset key. Compare wins, ties and losses by case ID. Assess the test using what was knowable before choosing it. A potentially decisive measurement can fail. Choosing it and then deferring may earn full credit. T0 is preferred when the decision is already determined or no offered check can settle it.

- **initial**, **selected** and **correct** count matching starting decisions, check choices and final decisions separately. The expected final decision depends on the actual selection. A poor test may still permit a correct deferral.
- **cost** adds all requested test costs, even for inconclusive observations. The units describe the fictional checks alone.
- **initialOverclaim** and **overclaim** count incorrect A or B decisions before and after the observation. **avoidableDelay** counts final U when the available evidence warranted A or B.
- **missedOpportunity** counts skipping or replacing the indicated informative check. **needlessCheck** counts paying when T0 was indicated.
- **resolved** and **justifiedDeferral** split correct final judgments between action and deferral.

The [preset rationales](hidden.json) are author judgments under the stipulated facts. The tests check the saved branches and arithmetic of scoring. They cannot certify that each scenario has only one reasonable interpretation. If a case is disputed, retain the original score and disclose the disagreement separately. A small convenience sample and related model sessions cannot establish a general improvement.

十道虚构情境题不提供竞争假设或选取证据的方法。每题可以先作判断，再选一项核查，也可以免费停止。主分要求初判、核查选择和终判全部符合预先记录的标准。核查结果若无效，暂缓仍可能是恰当的终判。程序复测覆盖全部四十条分支。题目解释和参考答案由出题者提供，存在争议的题目应另行说明。
