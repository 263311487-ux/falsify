# What did we leave out?

[中文](#中文) · [Offline lab](laws.html) · [CLI](../bin/variables-cli.mjs) · [MCP](mcp.md#audit-variables) · [Lean](Variables.lean)

Two rows have the **same recorded inputs and different exact outputs**. No deterministic function of those inputs can agree with both. Before looking for another formula, check units, noise, changing state and measurement error. If the exact records stand, what other fields were available before observing the output?

## Minimal example

A machine takes 9 or 12 seconds on two jobs of size 2. The old records differ in both mode and batch. A new job uses the second mode in the first batch and takes 12 seconds. Save this [plan](variables.json) or pass it as the `plan` argument to the local MCP tool `audit_variables`.

```json
{
  "version": 1,
  "records": [
    {"inputs": [2], "value": 9},
    {"inputs": [2], "value": 12}
  ],
  "fields": [
    {"name": "mode", "values": [0, 1]},
    {"name": "batch", "values": [0, 1]},
    {"name": "ticket", "values": [1, 2]}
  ],
  "holdout": [
    {"inputs": [2], "value": 12, "values": [1, 0, 3]}
  ]
}
```

```sh
node bin/falsify-skill.mjs --variables --file docs/variables.json --json
node bin/falsify-skill.mjs --variables bytes
```

| Additional field | Retest | What happened |
|---|---|---|
| mode | survived | Rows 2 and 3 agree at size 2 in mode 1. |
| batch | refuted | Rows 1 and 3 disagree in batch 0. |
| ticket | pending | Every ticket differs. There is no comparable pair. |

Each proposed set separates **every** original conflicting pair and loses this property if any of its fields is removed. The tool lists all such inclusion-minimal sets, including ties of different sizes. It cannot measure an unrecorded variable. Do not use the output itself, decisions made after the outcome or one-off identifiers as explanatory variables. A consistent lookup table can still have no predictive power.

## Reading the result

- `status`, `conflicts` and the first `witness` refer only to the original records. Each conflict counts an unordered pair. An empty list of solutions means no supplied combination works. If the original data are consistent, the sole minimal set is empty. Its retest can still fail.
- A candidate is tested only on pairs with identical original inputs **and** all chosen fields, where at least one row is from the holdout. This includes two new rows. `testedPairs` counts comparable pairs, which may share rows. A new conflicting pair refutes that candidate. One matching pair suffices for `survived`, which means only that a check was possible and did not contradict the candidate. Every witness uses one-based indices into the original rows followed by the holdout.
- The program does not infer missing values, select a causal mechanism or give statistical confidence. The experimenter must reserve new data independently, keep the original choices and report failures. A reshuffled copy is no new evidence. If a retest leads to a revision, it has become development data. Reserve fresh tests for the new proposal.
- Use 2–128 records, each with the same 1–4 inputs, 0–10 named fields with values in record order and optionally 0–128 holdout rows with values in field order. All measurements are integers between −1,000,000,000 and 1,000,000,000. Field IDs are case sensitive, up to 32 ASCII letters, digits, underscores or hyphens, starting with a letter. Use `fields: []` to check the original inputs only. The CLI accepts `--file -` for standard input, up to 65,536 bytes of UTF-8 JSON. Exit 0 means a completed audit, including conflicts. Invalid input returns 1. Use non-sensitive data. MCP responses include field IDs, counts and row numbers.

## A live counterexample

The [lab](laws.html) measures the bytes of JSON strings in your browser. The CLI measures them with Node. Each string contains four Unicode code points. First try counting quotes and non-ASCII characters. Both `aaéa` and `山aaa` have one non-ASCII character and no quote. Their JSON encodings take 7 and 8 bytes. Replacing that count with the raw UTF-8 excess over the code point count handles these widths. The next challenge, a backslash, breaks the revision because JSON escapes it.

On five new strings the scripted rule predicts 7, 8, 8, 8 and 10 bytes. It adds the original UTF-8 byte count, two outer quotes and one byte per double quote or backslash. The chosen alphabet excludes control characters and unpaired surrogates. The test designer knew JSON encoding and supplied the fields and formula. Batch and ticket labels are synthetic. This checks a known boundary and demonstrates how to challenge a candidate. It does not count toward model scores.

`python -B tests/variables-oracle.py` compares the implementation with independent lookup tables on 1,224 plans. `lean docs/Variables.lean` checks the mathematical criteria in Lean 4.24. The statements cover finite exact records, fields separating all collisions and refutation on new data. They make no claim about implementation correctness or causation.

## 中文

两条记录的输入完全相同，精确输出却不同，任何只看这些输入的确定性公式都会失败。先检查单位、噪声、测量错误和状态变化。如果原记录可信，再问有哪些字段能在知道结果之前就测到。

[示例](variables.json)中，同样大小的订单分别耗时 9 秒和 12 秒。模式、批次、流水号都能区分这两条记录。第三条记录只用于复测。模式相同的两行都用了 12 秒。批次相同的两行耗时不同。流水号从未重复，检验能力为零。三种结论分别为暂未推翻、已推翻、待检验。

在解压后的项目目录运行上面的两条命令。也可让智能体调用 `audit_variables`，把示例对象放在 `plan` 中。程序只检查你提供的字段，无法测到从未记录的变量。请勿用结果、事后标签或唯一编号解释结果。若数据带噪声，精确相等假设本身就可能不合适。

- `records` 为 2 至 128 行原始记录，`inputs` 每行 1 至 4 个输入，顺序和数量固定。`fields` 最多 10 列，`values` 按原记录顺序排列。可选的 `holdout` 最多 128 行，其中 `values` 按字段顺序排列。数值为绝对值不超过十亿的整数。
- `status` 只针对原始记录。每个最小字段组合都能区分全部冲突，删去其中任何一列都会失效。程序列出所有这样的组合。无解时列表为空。原始记录无冲突时，只检验原有输入。
- `testedPairs` 仅统计至少涉及一条新记录、原输入和所选字段全部相同的行对。行对可以共用记录。没有这种配对时保持待检验。`witness` 从 1 开始编号，先排原记录，再排新记录。命令行返回 0 表示检查已完成，详细结论要看每组的 `retest`。
- [打开规律实验室](laws.html)，在“本机实测”中依次加入汉字、反斜杠。最后五条新字符串按原文 UTF-8 字节数加 2，再加双引号数和反斜杠数预测。该公式只覆盖选定的字符范围。作者预先知道 JSON 的编码原理。批次与流水号为模拟标签。
- [Lean 证明](Variables.lean)覆盖有限记录能否拟合、额外字段何时足够以及新冲突如何推翻旧方案。独立程序另行核对了 1,224 份方案。复测通过只说明指定的记录暂时没有反例。
