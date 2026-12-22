# Checking 44 saved percentage answers against counts

[中文](#中文) · [Original response coverage](raw-coverage.md) · [Selected questions and answers](percentages.json) · [Replay code](../../tests/replay-percentages.mjs) · [Source license](GSM8K-LICENSE.txt)

What happens if a reviewer has the counts and an agent provides only the percentage? We replayed all four saved answers for each of 11 questions from OpenAI's [GSM8K examples](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/example_model_solutions.jsonl). The counts below were reconstructed by hand from the questions. The scanner gets only the numeric answer and these counts.

| Original final-answer label | Answers | Pass | Fail | Incomplete |
|---|---:|---:|---:|---:|
| Correct | 9 | 9 | 0 | 0 |
| Incorrect | 35 | 0 | 30 | 5 |

Three values (220%, 110%, 250%) exceed the supported range. Two have more than six decimal places. All five remain incomplete, even though the source labels them incorrect. The two pooled questions alone have eight answers, one pass and seven failures. These results are conditional on the supplied counts. They do not measure automatic interpretation of questions, data extraction, general accuracy or the impact of prompting. Four responses on one question share the same evidence.

## Replay

Run the first command offline. For a full audit, save the [original JSONL file](https://raw.githubusercontent.com/openai/grade-school-math/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/example_model_solutions.jsonl) unchanged and run the second. The script verifies its SHA-256 and reproduces the snapshot. No API key or model call is needed.

```sh
npm run eval:percentages
npm run eval:percentages -- --source example_model_solutions.jsonl
```

This is a retrospective selection. Of 1,319 questions, take all whose text contains `what percent` (case insensitive) and contains neither a percent sign nor a dollar sign. The rule targets questions asking for a percentage without explicit percentage or dollar amounts. It is a text filter and can miss other wording. We chose the filter after inspecting the dataset. For each question retain the final `A:` string and `is_correct` label for every [model field](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/README.md#L58-L60). Append a percent sign to the original digits, keeping their precision. For example, `0.75` becomes `0.75%`. The earlier [equation replay](README.md) uses a different filter and partially overlaps this set. Do not add the two sample sizes.

## Reconstruct the inputs

| Source line | Quantity / 计量单位 | Counts derived from the question | Reference |
|---|---|---|---:|
| 141 | Semi-automatic cars / 半自动汽车 | (20 − 12 − 4) / 20 | 20% |
| 394 | Editing minutes / 编辑分钟数 | 90 / (240 + 120 + 90) | 20% |
| 459 | Spotted puppies by litter / 分窝统计有斑点的小狗 | (3 + 4) / (8 + 12) | 35% |
| 474 | Length in inches / 英寸 | (2 × 6) / (10 × 12) | 10% |
| 729 | Blue spools by shade / 按深浅统计蓝色线轴 | (15 + 45) / (55 + 95) | 40% |
| 773 | Soccer hours / 足球小时数 | ((12 − 3) × 2/3) / 12 | 50% |
| 891 | Flowering plants / 开花植物 | (75 / 3) / 100 | 25% |
| 1000 | One adult's shares / 一名成人的份额 | 2 / (2 × 2 + 4) | 25% |
| 1180 | Treated teeth / 治疗牙齿数 | (4 + 11) / 30 | 50% |
| 1236 | Distance in km / 公里 | (50 × 3 × 24) / 6,000 | 60% |
| 1240 | Daily minutes cleaning / 每日清洁分钟数 | (80 × 15 / 5) / 480 | 50% |

For #1180 we follow the reference's assumption that drilling and capping apply to different teeth. For #729 the 55 light spools include 15 blue and 40 green. The 95 dark spools include 45 blue and 50 green. Only #459 and #729 send separate groups to `--pool`. Try the 15% answer to #459 with the [two counts](litters.csv). The expected exit code is 1. Changing 15% to 35% yields 0.

```sh
node bin/falsify-skill.mjs --scan "spotted: 15%" --evidence docs/cases/litters.csv --pool spotted
```

## 中文

使用 OpenAI 公开的 GSM8K 历史回答，按题目筛选并保留每题四份回答。从 1,319 道题里选出包含 `what percent`（不区分大小写）且没有百分号或美元符号的全部 11 道题。这个筛选规则是在看过数据后选定的，会漏掉别的问法。每份回答取最后一行 `A:` 后面的原始数字，直接加百分号并保留原精度。例如 `0.75` 按 `0.75%` 核对。

计数由人工根据题意整理，见上表。#1180 沿用参考答案中两种治疗涉及不同牙齿的假设。只有 #459 和 #729 使用合计重算，分别按两窝小狗、两种深浅分组。其余九题提供已整理的单个分子、分母。两道分组题共八份回答，一份通过，七份被指出有误。

原标注正确的 9 份全部通过。35 份错误回答中，30 份被判为错误，5 份未核验。其中 220%、110%、250% 超过支持的范围，另两项超过六位小数。未核验项单列，不能计入查出的错误。运行 `npm run eval:percentages` 可离线重放。也可使用上面的第二条命令，核对原始文件摘要并重新筛选。

这项测试只衡量给定计数后能否检查最终百分比。题目理解、计数提取和模型推理能力的变化都没有测量。同题的四份回答共享输入，且与[算式回放](README.md#中文)有 13 份重叠，样本量不能相加。另见[不做任何改写的原文回放](raw-coverage.md#中文)。
