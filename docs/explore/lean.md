# What can the record tell us? · 记录能说明什么？

From the repository root with Lean 4.24.0, run the following command. The [proof](Boundary.lean) uses Lean core alone. All five printed theorems should report `does not depend on any axioms`.

```sh
lean docs/explore/Boundary.lean
```

- **Identical records.** If two worlds produce the same record and disagree on a yes/no fact, a deterministic answer using only that record must be wrong in at least one. The [alarm](alarm.json) is silent at a displayed 79°C in both worlds. The actual temperatures are 79°C and 81°C. Whether the 80°C threshold was reached differs.
- **Retention.** Filtering once per accepted observation keeps exactly the listed rivals that fit every accepted observation. In particular, a listed rival satisfying those conditions survives.
- **Withdrawal.** Removing every accepted observation from one source keeps all previous survivors. Other rivals may return.

The proof starts with a given record, fit rule and accepted observations. For a shared quantity, interpret a candidate here as a pair of hypothesis and possible value. Keep a hypothesis if any such pair survives. It leaves the independence of sources, calibration, coverage of rivals, test ranking and the JavaScript implementation to separate checks.

## 中文

在仓库根目录用 Lean 4.24.0 运行上面的命令，无需外部库。五条定理都应显示不依赖任何公理。

- **记录相同。** 两个世界里，仪表同样显示 79°C，报警器也都沉默。实际温度分别为 79°C 和 81°C。只看这份记录，任何确定的“是否达到 80°C”二选一判断，至少在一个世界里会错。
- **保留解释。** 逐条检验后，留下的恰好是原候选中与每条已采纳观测都相容的解释。
- **撤回来源。** 移除某一来源的全部已采纳观测，原先保留的解释仍会保留，之前排除的解释可能重新出现。

证明以给定的记录、相容规则和已采纳观测为前提。对于同一个被测量，应把候选理解为“假设与可能数值”的组合。只要还有相容的组合，就保留相应假设。来源独立性、仪器校准、候选是否齐全、检验排序和 JavaScript 实现都需要另行检查。
