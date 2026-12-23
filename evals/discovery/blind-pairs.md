# How much can a matched pair catch?

[中文](#中文) · [First study](measure.md) · [Replay](blind-pairs.mjs) · [Use this check](../../docs/measure.md)

## Design

This is a **post hoc** response to the 84 incorrect adaptive survivors in the [first study](measure.md). The known stress cases directly motivated varying three-symbol counts. The plan below was written after inspecting those failures and before running this follow-up. There is no independent model trial.

Keep the original adaptive procedure, including its fourth validation read. Compare two extra measurements per retained rule. Both use length-eight inputs, which were absent from discovery, validation and scoring.

- **Fixed** uses the first two length-eight words in alphabet order. This is a simple cost reference.
- **Matched** holds fixed every symbol and pair count. Among fresh binary words of length eight, maximize the number of three-symbol counts that differ. Use the engine's deterministic encounter order for ties. All formulas in the original search must predict the same number on both traces. Unequal exact readings defeat every deterministic function of those counts, even outside the search. Equal readings can still refute the selected rule if its prediction differs.

For each method, withdraw a survivor if either prediction fails. Preserve all original deferrals. Score retained rules on the same 95 reserved traces. Track correct, wrong, deferred and the number of unequal matched readings. Repeat on a longer-pattern stress set comprising each signed four-symbol pattern alone or combined with one signed single or pair count, 416 generators. Keep all sets separate. Equal predictions need not imply an error-free detector. A targeted test on these constructed families says nothing about real-world prevalence.

## Results

Each entry is **correct / wrong / deferred**. The last column counts matched pairs with unequal readings. A leading rule can also fail on equal readings.

| Generators | Before | Two fixed reads | Matched pair | Unequal |
|---|---|---|---|---:|
| 232 in search | 232 / 0 / 0 | 232 / 0 / 0 | 232 / 0 / 0 | 0 |
| 208 with a triple | 0 / 84 / 124 | 0 / 60 / 148 | 0 / 0 / 208 | 84 |
| 416 with a quadruple | 0 / 312 / 104 | 0 / 264 / 152 | 0 / 144 / 272 | 144 |

The selected pair `AAABBABB` and `AABAABBB` preserves all six inputs and varies all eight possible triples. In this constructed triple set each generator adds or subtracts exactly one triple count. Unequal readings therefore follow by design. Original errors became deferrals. This test supplies no replacement prediction.

The same pair misses `+AAAA+A`. The fitted rule `+A` predicts 4 twice and both measurements are 4. On `AAAAAAAA` that rule predicts 8 and the generator returns 13. The simple fixed check catches this error. Choosing one matched pair can lose information another check would have provided.

```sh
node evals/discovery/blind-pairs.mjs
node evals/discovery/blind-pairs.mjs --json
node evals/discovery/blind-pairs.mjs --check
```

The design checksum guards the text before Results after normalizing newlines. There was no external registration. The fixed inputs are a weak baseline. All retained rules incurred two additional measurements. These scores are deterministic comparisons of selected pattern families, with no claim of improved AI performance.

## 中文

这次复查是在看过[第一轮](measure.md#中文)的 84 个误判后设计的。保留原有判断、复测和 95 条计分输入。对每条暂时留下的公式再测两次。两组都使用从未拿来选公式、复测或计分的八字符输入。固定组直接测 `AAAAAAAA` 和 `AAAAAAAB`。另一组让每个单字符和相邻字符对的总数保持不变，尽可能多地改变三连字符的次数。任一次预测失误都撤回原结论，不再改答案。

- **范围内 232 道**，两组都保留全部正确答案。
- **含三连的 208 道**，原来误判 84 道。固定组还错 60 道。配对组把 84 个错误全部转为暂缓，最终 208 道都暂缓。程序选出的 `AAABBABB` 和 `AABAABBB` 让八种三连的计数全部变化。每个出题公式恰好只用其中一种三连，其余项固定，所以只要测这一对就必然产生不同结果。这是有针对性的修正。
- **含四连的 416 道**，原来误判 312 道。固定组还错 264 道。配对组还错 144 道，有 272 道暂缓。其中 144 对实测值不同，另有 24 对的两个读数相同，却与原预测不符。
- **一个反例**是统计 A 的个数再加上连续四个 A 的次数。配对组测的两条序列中都没有四连 A，错误公式只数 A 也能通过。固定组的第一条输入上它预测 8，实际是 13，这次固定组抓到了错误。

以上每道题只计一次，题目会共享同一组输入和计数。比较的是程序在构造题中的表现，无法从中估算现实误判率或宿主模型增益。上方命令可重跑汇总、逐题记录和回归检查。
