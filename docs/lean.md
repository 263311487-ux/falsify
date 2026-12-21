# Lean 4 checks for observed proportions

[中文说明](#中文说明) · [Standalone Lean proofs](ObservedRates.lean) · [Implementation](../bin/lean-rate.mjs) · [Cases](../evals/rate-cases.json)

For changes across channels, see [pooled conversion, counterexamples and the fixed-share theorem](cohorts.md). For named groups and a proposed translation, start with [source alignment](claim-alignment.md). The bare rate checker below verifies the formula as written.

For a report or CI job see [marked comparisons](report.md). Add `--check` to fail on a false ratio comparison. This page describes standalone Lean exit codes.

## Try a claim

Use Node.js 16+ and a trusted local [Lean 4.24.0 release](https://github.com/leanprover/lean4/releases/tag/v4.24.0). Put the executable on PATH as `lean` or set `FALSIFY_LEAN` to its absolute path. Check `lean --version` first. If using elan, select an installed toolchain to avoid its automatic download. No Mathlib, model key or npm dependency is required. The default coach and Markdown skill run without Lean.

```sh
node bin/falsify-skill.mjs --lean "8/800 is lower than 10/1000"
node bin/falsify-skill.mjs --lean --json "8/800 = 10/1000"
node bin/falsify-skill.mjs --lean "fewer events imply a lower rate"
npm run test:lean
npm run eval:rates
```

The two observed proportions are equal. An event count can even fall while the proportion rises. The program searches for a strict reversal among small counts. The witness it finds is one event in one observation versus two in three. The generated theorem proves the negation of the universal implication by applying it to that witness.

## What the parser accepts

Write `a/b operator c/d` with 1–30 ASCII digits per count, positive denominators and event counts no greater than totals. Every observation contributes at most one event. Keep the claim within 256 characters. Both sides must already refer to the intended events, groups and time windows.

| Symbol | English | Chinese |
|---|---|---|
| < | is lower than | 低于、严格低于 |
| ≤ or <= | is at most | 不高于 |
| = | is equal to | 等于 |
| ≥ or >= | is at least | 不低于 |
| > | is higher than | 高于、严格高于 |

For bare rates, the exact universal phrases above and below trigger counterexample search. Additional qualifiers, causal statements, raw Lean code, conventional percentage changes and free-form descriptions fall outside this grammar. Confirm the normalized formula before applying any result to a decision.

## Evidence contract

1. JavaScript BigInt compares the cross products exactly to select a proposed proof. For positive denominators, comparing a/b and c/d is equivalent to comparing a×d and c×b. This avoids truncated natural-number division. The translation into this representation is a design assumption open to review.
2. Only normalized digits and fixed templates enter Lean via standard input. Lean checks the bounds and either the relation or its explicit negation using [decide](https://lean-lang.org/doc/reference/latest/Tactic-Proofs/Tactic-Reference/#decide). No upstream data source or statistical interpretation is certified.
3. The process must return successfully within 15 seconds and emit only the expected [axiom audit](https://lean-lang.org/doc/reference/latest/Interacting-with-Lean/#Lean___Parser___Command___printAxioms). A timeout, warning, failed proof, unexpected output or missing executable defers the verdict. The local executable and its environment are trusted. See the [Lean guide to proof validation](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

| JSON verdict | checked | Exit | Interpretation |
|---|---|---:|---|
| proved | true | 0 | Lean accepted the stated relation. |
| refuted | true | 0 | Lean accepted its negation. |
| deferred | false | 2 | Inspect reason. A generated source or candidate witness alone is unverified. |

Usage errors return 1. Exit 0 means a checked result, including refutation. Read the verdict before acting. The JSON includes the exact generated source for supported inputs. To inspect both example theorems independently, run `lean docs/ObservedRates.lean`.

## Evaluation and limits

The [initial Linux run](https://github.com/263311487-ux/falsify/actions/runs/50822642904/job/156848938286) used the official Lean 4.24.0 binary. It checked 13 supported examples, exercised 13 deferrals and required an intentionally false proof to fail. The updated universal proof also checks strict reversal and the current workflow exercises both operating systems. The ordinary `npm test` uses a simulated process for deterministic failure tests.

The [12-item development set](../evals/rate-cases.json) includes close ratios whose cross products differ by one, ties, malformed inputs and an ambiguous recommendation. The expected labels were checked using Python Fraction arithmetic and review of the input domain. One separate Codex context received the instructions and numbered inputs in a single batch without tools. Its recorded labels were all correct. The benchmark compares this saved baseline with the local checker. A supported label is scored only after a successful proof. A valid deferral on an out-of-domain item counts as U. Execution errors stay separate and fail the benchmark. Timing covers the whole batch, including Lean process startup.

This is a small, authored smoke test. It has no independent sampling, frozen unaided model snapshot, matched time budget or evidence of general accuracy gains. The added value to test is the availability of a replayable proof.

The [Beyond Compilation study](https://arxiv.org/abs/2606.31002) and [its repository](https://github.com/grenadeComing/beyond-compilation) illustrate why translated mathematical statements also require semantic review. We deliberately expose a small grammar and its normalized output. This checker does not translate arbitrary natural language or measure general autoformalization quality.

## 中文说明

要在自动检查中拦下错误的比例判断，请看[周报检查](report.md#中文)。本页的退出码适用于单独运行的 Lean 模式。

如要合并多个渠道的转化数据，请查看[辛普森悖论和固定占比定理](cohorts.md#中文示例)。

在独立分支的源码目录运行以下命令。使用官方 Lean 4.24.0，可通过环境变量 `FALSIFY_LEAN` 指向可信的本地可执行文件。普通教练无需安装 Lean。

```sh
node bin/falsify-skill.mjs --lean "8/800 低于 10/1000"
node bin/falsify-skill.mjs --lean --json "8/800 等于 10/1000"
node bin/falsify-skill.mjs --lean "次数更少就意味着发生率更低"
```

第一句会被反驳，第二句会被证明，第三句可用 1/1 和 2/3 构造反例。分母必须为正，分子不能超过分母。中文支持上表所列短语。输入“哪个方案更好”、缺少分母或本机无法启动 Lean 时，程序会暂缓判断。

请先核对原始数据、比较方向、事件定义和时间范围。证明只覆盖转换后的算术命题。它无法证明数据真实，也不能从两组比例推出因果关系。命令退出码 0 表示已经完成核验，具体结论以 `verdict` 为准。若只想复查示例，打开 [ObservedRates.lean](ObservedRates.lean) 即可看到完整证明。
