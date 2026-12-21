# Check the translation before proving the arithmetic

[中文示例](#中文示例) · [30 development cases](../evals/alignment.json) · [Checker](../bin/claim-alignment.mjs) · [Lean backend](lean.md)

A calculation can be impeccable and answer a different question. Consider an observed rate of 8/800 in group A and 10/1000 in group B. The statement says A is **lower**. A translator writes **at most**. The second assertion has a valid proof because the proportions are equal. It changes the claim.

## Try it

Use a checkout of this branch with Node.js 16+ and [Lean 4.24.0](lean.md). Supply the original text to `--against`, and give the proposed translation as a quoted argument or on standard input.

```sh
node bin/falsify-skill.mjs --lean --against "Group A had 8 failures in 800 requests. Group B had 10 failures in 1000 requests. Group A failure rate was lower than group B." "failure(A:8/800) < failure(B:10/1000)"
```

This translation matches. The printed comparison is 8/800 < 10/1000. Lean checks its negation. Try changing only `<` to `<=` or replacing 800 with 900. Each change stops the check before Lean runs.

Add `--json` for a machine-readable report. Only submit original records that you are authorized to process. Input is processed locally. The report repeats the supplied text.

| alignment | checked | verdict | Meaning |
|---|---|---|---|
| matched | true | proved or refuted | The fields match and Lean checked the resulting arithmetic. |
| matched | false | deferred | A proof is unavailable. Inspect `reason`. |
| mismatch | false | deferred | Check `normalized` and `differences` against the translation. |
| unsupported | false | deferred | The statement or translation cannot be interpreted safely within the grammar. |

A completed proof or refutation exits 0. A deferred check exits 2. Usage errors exit 1. Read the verdict to distinguish a proof from a refutation.

## Exact scope

The parser accepts two observations followed by a comparison. The two group labels must be distinct ASCII letters. Each observation is either a rate or a number of successes or failures among a total number of requests. Use one event type throughout. The rate may be zero. The denominator must be positive. Each count uses 1–30 decimal digits and cannot exceed its total. Each source is limited to 512 characters and each translation to 256.

- English records use `Group A failure rate was 8/800.` or `Group A had 8 failures in 800 requests.` Separate sentences with a space. Replace failure with success where appropriate.
- The final sentence names the two groups, as in `Group B failure rate was higher than group A.` Supported relations are lower than, at most, no higher than, equal to, at least, no lower than, and higher than.
- Translate each side as `failure(A:8/800)` or `success(B:12/50)`. Use uppercase group labels and one of `<`, `<=`, `≤`, `=`, `>=`, `≥`, `>`. Reversing both the groups and the relation preserves meaning. Reversing only the groups can change it.
- Leading zeroes have no meaning. Reducing a fraction discards the original counts. Even if mathematically equivalent, 1/100 cannot stand in for 8/800 in this check.
- A bare formula belongs to `--lean` alone. It carries no event or group labels. Only the labeled syntax is accepted with `--against`.

The checker reads the statement and the proposed translation separately. It compares the group binding, event, numerator, denominator, direction and inclusion of equality. Only after they agree does it rebuild a numeric formula **from the source** and call the existing Lean backend. It never executes a user-supplied proof. The labels and translation rules remain outside the proof. The Lean kernel checks arithmetic on the original counts.

A matching template cannot authenticate a data source, establish causation, decide what counts as “better” or infer future outcomes. Do not strip a qualification merely to make a sentence parse. Keep the original and defer. This is a controlled-language check, with no claim of general natural-language understanding.

## Reproduce the comparison

```sh
npm test
npm run test:lean
npm run eval:alignment
node evals/claim-alignment.mjs --json
```

The ordinary suite simulates the subprocess and checks that blocked translations never invoke it. It also checks all five relations at, below and above equality in both languages and substitutes every other operator. The remaining commands require a real Lean executable.

| Authored cases | Count | Observed behavior on Lean 4.24.0 |
|---|---:|---|
| Faithful translations | 8 | 5 proved and 3 refuted |
| Deliberately altered translations | 11 | All 11 blocked before proof |
| Incomplete or unsupported records and translations | 11 | All 11 deferred before proof |

The arithmetic control strips labels from each of the 11 preselected altered translations and checks the remaining arithmetic in isolation. Three proposed relations were true and eight were false. All eleven arithmetic answers were valid for the formulas tested. None establishes that the translation preserved the original statement. The control tracks failed executions separately. A missing backend cannot count as successful deferral on a valid input.

These examples are public, intentionally constructed development cases. Several share one source. This comparison tests error detection on known changes. It gives no estimate of error frequency or accuracy gains for a model in production.

## 中文示例

```sh
node bin/falsify-skill.mjs --lean --against "A组失败率为8/800，B组失败率为10/1000。A组失败率低于B组。" "failure(A:8/800) < failure(B:10/1000)"
```

两组都是 1%。原句说“低于”，译式忠实，Lean 会反驳这条主张。如果将符号改成 `<=`，算式本身成立，但“低于”被改成了“不高于”。程序会报告“译式不符 · 比较关系”，暂缓判断。

也可以直接给出请求总数和成功次数，再把两组位置连同比较方向一起调换。

```sh
node bin/falsify-skill.mjs --lean --against "A组有40次请求，其中11次成功。B组有50次请求，其中12次成功。A组成功率高于B组。" "success(B:12/50) < success(A:11/40)"
```

支持失败率、成功率，以及低于、严格低于、不高于、等于、不低于、高于、严格高于。组名使用单个大写英文字母。限定语、因果断言、缺失数据和模糊的“表现更好”会暂缓。原句和译式按模板核对，Lean 仅验证提取出的算术命题。请保留原始计数和必要限定条件。
