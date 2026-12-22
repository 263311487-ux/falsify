# How much of a saved answer can the scanner check directly?

[中文](#中文) · [Prepared percentage replay](percentages.md) · [Equation replay](README.md)

**Current preview.** Of 351 responses with a percent sign, **5** had every percentage checked (3 pass, 2 fail). The other **346** remain incomplete. The new syntax recognizes a fraction times a literal `100%`, with the same optional unit on both counts. Run this saved expression to see a failure.

```sh
node bin/falsify-skill.mjs --scan "4 cars / 20 cars * 100% = 25%"
```

The answer should be 20%. The replay reports 22 candidate expressions from 22 responses across 14 questions. Eight match, seven fail and seven are skipped, including mixed units and counts above the total. A separate `100%` earlier in a response can still be unpaired. Check `scaled.matches` for line numbers and the status of each expression and response.

**Baseline at [18d9838](https://github.com/263311487-ux/falsify/tree/18d9838a8ec32dd7fefd1a9a3cb4ac268e3f4d01).** Of 5,276 saved GSM8K responses, 351 contained a percent sign. The scanner completed zero checks on those 351 responses. It found 695 percent signs without a supported pairing of counts and displayed percentage. The other 4,925 responses had no percent sign.

For example, [question 141](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/example_model_solutions.jsonl#L141) includes `4 cars / 20 cars * 100% = 25%` in `175b_verification`. Four out of twenty is 20%. The baseline scanner skipped both percentages in that expression. The preview checks it as written.

## Reproduce

Save OpenAI's [original JSONL](https://raw.githubusercontent.com/openai/grade-school-math/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/example_model_solutions.jsonl) with unchanged line endings. From the repository root, run the following command with Node.js 16 or later. It needs no network access or model calls.

```sh
node tests/replay-raw.mjs example_model_solutions.jsonl
```

The [script](../../tests/replay-raw.mjs) checks the source SHA-256, then passes each decoded `solution` string directly to the local `scanReport` function. Each of 1,319 questions has [four saved responses](https://github.com/openai/grade-school-math/blob/3101c7d5072418e28b9008a6636bde82a006892c/README.md#L58-L60). The scanner receives no question, reference answer, label, added percent sign or external counts. The JSON output reflects the scanner in your checkout. [Source license](GSM8K-LICENSE.txt).

### Baseline counts at 18d9838

| Responses scanned as written | Questions | Responses | No percentage | Unpaired candidates | Incomplete responses |
|---|---:|---:|---:|---:|---:|
| All | 1,319 | 5,276 | 4,925 | 695 | 5,276 |
| Containing `%` or `％` | 150 | 351 | 0 | 695 | 351 |
| [Final percentage subset](percentages.md) | 11 | 44 | 10 | 74 | 44 |
| [Equation subset](README.md) | 11 | 20 | 0 | 47 | 20 |

`finalCorrect` and `finalIncorrect` group whole-response statuses by OpenAI's final-answer label. `noPercentages` counts responses with reason `no-percentages`. A response can contain several candidates. `unpaired` is a subset of `skipped`. A single skipped candidate makes the response incomplete, even if other candidates have a verdict.

## Why the prepared replays differ

The percentage replay adds a percent sign to the numeric `A:` answer and uses counts derived by hand. As a separate diagnostic, `precedingLine` compares the last printed percentage on the line immediately before `A:` with the answer, ignoring trailing decimal zeros. Of 44 responses, 33 match and 10 have no percentage there. In the remaining response, #1180 `6b_verification`, the last percentage is a multiplier of 100% and the answer is 3. Matching digits alone cannot establish what the number measures.

The equation replay selects and reformats specific expressions. The two subsets share 13 responses across six questions, identified by source line and model field. All subsets come from the same 5,276 responses. Their sizes cannot be added.

In #891 `175b_verification`, `25/75 x 100% = 25%` fails because the fraction rounds to 33%, yet the final answer is labelled correct. In #729 `175b_finetuning`, `15 spools / 150 spools * 100% = 10%` passes even though the final answer misses the dark blue spools. These results measure coverage on saved math solutions. Most contain no percentage, and final-answer labels do not grade individual calculations. With zero completed checks at baseline, there is no basis for estimating accuracy among checked claims, performance on business reports, or an effect of prompting. The five complete reviews in this preview are too few to support general accuracy claims.

## 中文

把 OpenAI 公开的 1,319 道题、每题四份模型回答原样交给扫描器。不添加计数、题目、标签或百分号。5,276 份回答中，4,925 份没有百分号，351 份带百分号。旧版 `18d9838` 在后者中核完 0 份。本版能核完 **5 份**，其中 3 份算式通过，2 份算式不符。其余 **346 份**仍有未核验项。

在 22 份回答中定位到 22 条乘以 `100%` 的候选算式。8 条吻合，7 条不符，7 条因单位、计数范围等原因未核验。只要另一处百分比未配对，就会保留整份未完成状态。第 891 题里有一份回答把 25/75 写成 25%，最终答案却被标为正确。第 729 题里有一份回答把 15/150 算成 10%，算式正确，最终答案却漏了深蓝色线轴。

旧的 44 份末答回放补了百分号和人工计数，与 20 条算式回放重叠 13 份，不能相加。下载[固定版本的原文件](https://raw.githubusercontent.com/openai/grade-school-math/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/example_model_solutions.jsonl)，在项目目录运行 `npm run eval:raw -- example_model_solutions.jsonl` 即可复查。
