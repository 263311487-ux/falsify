# When the calculation is right and the answer is wrong

[中文](#中文) · [Interactive example](../case-lab.html) · [Source excerpts](records.json) · [Model equations](answers.md) · [Revisions](corrected.md)

In [OpenAI's example #729](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/example_model_solutions.jsonl#L729), a model wrote `15/150 = 10%`. The 15 light blue spools account for exactly 10%. The question also includes 45 dark blue spools. The blue share is **60/150 = 40%**.

[Replay 44 final percentage answers](percentages.md) or run the separate equation checks below.

## Check a report against a separate file

From this branch with Node.js 16+, try the following command. It should exit 1.

```sh
node bin/falsify-skill.mjs --check --evidence docs/cases/blue.txt '<!-- falsify[blue]: 15/150 = 10/100 -->'
```

```text
Arithmetic · PASS · 15/150 = 10/100
Counts · mismatch · 15/150 → 60/150
With evidence · FAIL · 60/150 = 10/100  Actual · 60/150 > 10/100
```

For your own report, put a named marker on its own line under the claim. Keep a separate UTF-8 file of independently reviewed counts. A dashboard export or an agreed query is a useful source. Let the reviewer control this file and the mapping from IDs to quantities. Copying numbers from the answer into both files can make a wrong claim pass.

| [Report](blue.md) | [Counts file](blue.txt) |
|---|---|
| `<!-- falsify[blue]: 60/150 = 40/100 -->` (revised) | `blue 60/150` |

- The ID starts with an ASCII letter, followed by up to 47 ASCII letters, digits, underscores or hyphens. IDs are case sensitive. In the counts file, separate the ID and `N/D` with spaces or tabs. Blank lines are allowed. Use 1–30 digits per number, with `0 ≤ N ≤ D` and `D > 0`.
- Match every named marker to exactly one row, in any order. Missing, extra, repeated or malformed entries, unnamed comparisons in evidence mode, unreadable files and incomplete checks give exit 2. A file is required for named markers. Each file has a 65,536-byte limit. Check up to 100 rows, or 10 with Lean.
- The original comparison must hold and the **left counts** must match exactly as integers. A reduced fraction like `2/5` loses the raw sample size of `60/150` and fails. The check keeps the submitted operator and right side when recomputing. Review their meaning, the data, the prose and missing claims separately.
- Exit 0 means every row passed. Exit 1 means a completed check found a false comparison or a count mismatch. Invalid flags also exit 1, with an error on stderr. See [report checks](../report.md) for syntax. Omit the positional claim when piping a document. An argument takes precedence over stdin.

### Reproduce the full replay

Run the first command for an offline summary. The next two Bash commands exit 1 and 0 respectively.

```sh
npm run eval:cases
node bin/falsify-skill.mjs --check --evidence docs/cases/counts.txt < docs/cases/answers.md
node bin/falsify-skill.mjs --check --evidence docs/cases/counts.txt < docs/cases/corrected.md
```

With `--json`, check the row's overall `status`, original `arithmetic`, `evidence.match` and recalculated `evidence.status`. With [Lean 4.24.0](../lean.md), try this smaller example in Bash.

```sh
node bin/falsify-skill.mjs --check --lean --json --evidence docs/cases/blue.txt < docs/cases/blue.md
```

The original `proof` proves the equality. The `evidence.proof` refutes it after substituting the reference counts. Each contains standalone Lean source. Identical formulas reuse a proof. Lean only checks the arithmetic. The CLI compares integer counts. Neither determines which spools count as blue.

## What the replay measures

| OpenAI final-answer label | Equations | Flagged by arithmetic | Flagged with counts |
|---|---:|---:|---:|
| Incorrect | 10 | 3 | 10 |
| Correct | 10 | 1 | 2 |

All 20 revised equations pass. Two originally correct final answers merit review.

- **#773** reports 2 hours out of 4. The schedule implies 6 out of 12. Both are 50%. The count mismatch matters when reporting actual hours. If only the proportion matters, use plain `--check`.
- **#1160** reports `2/8 = 50%`. The final answer matches the reference by chance. Of the four babies wearing bows, two wear purple. Replacing the denominator gives `2/4 = 50%`.

This is a retrospective test on repeated responses to 11 questions. The numbers describe these equations only. The reference counts were prepared for the replay, so checking them against the submitted percentages directly tests the answers. There was no new model run, automatic understanding of the questions or measurement of skill-induced improvement.

### Selection and audit

The [source](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/example_model_solutions.jsonl) and [field definitions](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/README.md#L58-L60) come from OpenAI's grade-school-math repository. [MIT license](GSM8K-LICENSE.txt). The small snapshot stores the questions, reference percentages, model fields, equation excerpts and original `is_correct` labels. Each ID starts with `q` and the one-based JSONL line number.

The [replay script](../../tests/replay-cases.mjs) scans the line immediately before the final `A:` in each of 1,319 × 4 saved solutions. Its expression matches a narrow form of integer fraction times 100 with a whole percentage, including trailing decimal zeros. It found 30 candidates. In order, four fell outside the accepted range, five would require a fractional percentage, and one mixed minutes and hours. The unit filter permits “blue / spools” in #729, where both counts refer to spools. The filter and this exception were chosen after inspecting the data. The script compares the displayed and marked equations, replays the CLI logic, and checks both files against the derived counts below.

Download the [original JSONL](https://raw.githubusercontent.com/openai/grade-school-math/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/example_model_solutions.jsonl) without changing line endings. Pass the local path for an optional SHA-256 check and a fresh scan of every solution.

```sh
npm run eval:cases -- --source example_model_solutions.jsonl
```

| Line | Quantity / 核对对象 | Derivation / 计算依据 | Counts / 计数 |
|---:|---|---|---:|
| 15 | Hip-hop / 街舞 | (20 − 4 − 16/4) / 20 | 12/20 |
| 141 | Semi-automatic / 半自动车 | (20 − 12 − 4) / 20 | 4/20 |
| 349 | Revenue increase / 日收入增幅 | (5×220 − 10×100) / (10×100) | 100/1000 |
| 459 | Spotted puppies / 斑点幼犬 | (3 + 4) / (8 + 12) | 7/20 |
| 729 | Blue spools / 蓝色线轴 | (15 + 45) / (15 + 45 + 40 + 50) | 60/150 |
| 773 | Soccer hours / 踢球时间 | ((7 + 5 − 3) × 2/3) / (7 + 5) | 6/12 |
| 891 | Flowering plants / 开花植物 | ((100 − 25) / 3) / 100 | 25/100 |
| 1080 | Watch discount / 手表折扣额占比 | (2000 − 2000×0.75×1.2) / 2000 | 200/2000 |
| 1095 | Shaken cans / 摇过的汽水 | (3 − 1) / (12 − 1 − 1 − 2) | 2/8 |
| 1160 | Purple among bow wearers / 戴蝴蝶结者中穿紫色的比例 | (6/3) / (2 + 6/3) | 2/4 |
| 1180 | Treated teeth / 治疗的牙齿 | (4 + 4 + 7) / 30 | 15/30 |

## 中文

[回放 44 份模型回答里的最终百分比](percentages.md#中文)，或使用下面的算式核验。

[第 729 题](records.json)中，模型写了 `15/150 = 10%`。算式成立，但它只数了浅蓝色，漏掉 45 个深蓝色线轴。按题意合计 60 个，正确比例为 40%。在本机打开[离线实验](../case-lab.html)，切换两份原回答和修正示例，或直接改数字。

用 Node.js 16+ 和 PowerShell 7 在本分支源码根目录运行。第一条检查会返回 1，第二条返回 0。第三条离线重放这 20 条算式，并按最终答案对错分组。

```powershell
Get-Content -Raw -Encoding utf8 docs/cases/blue.md | node bin/falsify-skill.mjs --check --evidence docs/cases/blue.txt
Get-Content -Raw -Encoding utf8 docs/cases/corrected.md | node bin/falsify-skill.mjs --check --evidence docs/cases/counts.txt
npm run eval:cases
```

**用于自己的报告**时，在正文下单独一行写 `<!-- falsify[blue]: 60/150 = 40/100 -->`。从已复核的查询结果或其他独立来源，另存一行 `blue 60/150`。让审核人控制这份计数文件，避免把报告里的错误同时复制过去。通过管道输入时不要再附带算式参数，否则只检查参数。

- 名称区分大小写，以英文字母开头，后面最多 47 个英文字母、数字、下划线或短横线。用空格或制表符分隔名称和分数，允许空行。两边名称一一对应，顺序不限。分子、分母各 1 至 30 位数字，分母为正，分子不超过分母。
- 每份文件最多 65,536 个 UTF-8 字节，最多 100 条。全部通过返回 0。原式错误或左侧计数不同返回 1，参数错误也返回 1。名称缺失、混用无名标记、重复、多余、数据无效或核验不完整返回 2。
- 检查左侧原始计数，再保留原比较符和右侧目标重算。即便比例相同，`2/5` 也不能代替 `60/150` 的样本量。只关注比例时可用[普通检查](../report.md#中文)。正文、漏标、指标定义、右侧目标和来源可靠性都需要另行核对。
- 加 `--json` 查看原算式、左侧计数是否一致和重算结果。加 `--lean --json` 每次最多 10 条，可用单条蓝色线轴示例复核。Lean 验算原式和替换计数后的算式。相同算式会复用证明。选择哪些数据计入分子仍由使用者决定。

**怎么读结果**。在 OpenAI 的 1,319 题、5,276 份历史回答中，按末答前一行的整百分比算式筛到 30 条，依次排除 4 条超范围、5 条需小数百分比、1 条单位混杂的记录。第 729 题允许把 “blue / spools” 视作同一单位。筛选规则是在看过数据后确定的。上表列出 11 道题的计数推导。

10 份最终答错的回答里，单查算术标出 3 份，加入参考计数后标出 10 份。10 份最终答对的回答里，两种检查分别标出 1 份和 2 份。第 773 题的 `2/4` 和 `6/12` 都是 50%，小时数不同。第 1160 题的 `2/8 = 50%` 算式错误，最终答案恰好正确。20 条修订算式都通过。这里有同题多答，参考计数由项目按题意另行整理，不能据此外推检出率或推断模型能力提升。

[下载固定版本的原始数据](https://raw.githubusercontent.com/openai/grade-school-math/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/example_model_solutions.jsonl)后，可运行 `npm run eval:cases -- --source example_model_solutions.jsonl` 核对文件摘要并重新筛选。日常重放只用仓库里的摘录。
