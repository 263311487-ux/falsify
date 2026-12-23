# Would a faulty checker pass?

[中文](#中文) · [Offline experiment](../audit.html) · [Plan format](README.md#supply-a-plan) · [Implementation](../../bin/mutate.mjs)

All 48 original controls passed. We changed one rule at a time in memory and reran the same controls. They caught one of five deliberate faults. One faulty rule ran without a visible error. The other three never ran. A test suite can be green and still leave important decisions untested.

## Try it

Open `docs/audit.html` locally, choose **English → Find blind spots**, and move the slider from 0 to 32. Select a fault to inspect its first counterexample. Export the plan at 32 to save all 56 controls. The page works offline.

Or run with Node.js 16+ from the preview directory. The first command intentionally exits 2. The second searches for new examples and exits 0.

```sh
node bin/falsify-skill.mjs --mutate --steps 0
node bin/falsify-skill.mjs --mutate
node bin/falsify-skill.mjs --mutate --json
```

| Deliberate fault | First exposed | What separates the two rules |
|---|---:|---|
| Ignore independent counts | Original tests | The same rate can hide a doubled sample. |
| Round exact ties down | Step 4 | 1/8 is 12.5%. At whole-percent precision the specified rule gives 13%. |
| Accept a rounded 20% as an exact fifth | Step 8 | From 41 to 33, the drop is 8/41. Its rounded display is 20%, but 8 × 5 ≠ 41. |
| Treat percentage points as percent | Step 18 | From 66% to 65%, the drop is 1 percentage point. The relative drop rounds to 2%. |
| Compare fractions by floating-point division | Step 27 | 134217727/134217728 < 134217728/134217729. The cross products differ by one. Both quotients round to the same binary64 value. |

A step tries a valid and an invalid claim for one fault. Each search stops at the first distinguishing pair or its limit. The original checker must meet the independent expectations first. An incorrect answer, including a decision where the label requires deferral, can expose a fault. A crash or a refusal cannot. The final replay uses all accepted pairs together. The original checkers then catch 25 errors, accept 25 valid claims and defer 6 as expected.

The search itself has a blind spot. An early generator tried drops of one point from 100%, 99%, …, 69%. All round to a 1% relative drop. It missed the unit error in 32 steps. Trying 100%, 98%, … reaches 66% within the same budget. **The number of steps depends on the generator.**

## Replay a saved plan

Use the downloaded JSON in the project directory. The first command checks the original methods. The second tests whether the saved cases alone expose the faults, with search disabled.

```sh
node bin/falsify-skill.mjs --audit --file falsify-audit.json
node bin/falsify-skill.mjs --mutate --steps 0 --file falsify-audit.json
```

- Supply a [UTF-8 audit plan](README.md#supply-a-plan) with at least one valid and one invalid case per checker. Limit each case to one decision. The input and any additions must fit 100 cases and 65,536 bytes.
- Only the local checkers present in the plan are challenged. `check` tests floating-point comparison. `scan` tests rounding and source counts. `review` tests point units and exact fifths. The search adds examples from fixed templates. It cannot alter an external method. Score `recorded` observations with `--audit`.
- `--steps N` sets a limit per fault, from 0 to 32 (default 32). With a custom plan, use 0 first. A successful search can add unrelated examples from the same checker.
- `--json` includes the inputs, evidence, observations, and exercise counts. Keep it private when necessary. Compare `before` with `replay` in each variant. `untested` means the faulty rule never ran. `survived` means it ran without a decisive error. `inconclusive` signals an unresolved outcome. A pair marked `capacity` could not be added and earns no credit for that search.
- `--plan` emits only the combined inputs and expectations. A partial search can emit a partial plan with a warning and exit 2. A problem with an original checker suppresses export. Check both exit codes in a pipeline. An explicit file takes priority. Empty stdin otherwise selects the built-in test. Use `--file -` to reject empty input.

```sh
node bin/falsify-skill.mjs --mutate --plan | node bin/falsify-skill.mjs --mutate --steps 0 --file -
```

Exit 0 requires a successful original run and exposure of all applicable faults on replay. Exit 1 indicates a wrong original verdict or invalid input. Exit 2 indicates incomplete coverage, a missing observation or a fault still undetected. A passing run says nothing about untested faults or the probability of a theory being true.

## A real omission and a separate retest

The earlier [wording probe](README.md#test-the-controls-themselves) caught a gap in the reviewer. It could reject a false rate change written as “20%” but deferred “a fifth”. The [current reviewer](../review/README.md#fractions-in-words) treats selected word fractions as exact. This is a stated interpretation. Approximate phrasing and changes *to* a level still require review.

Two agents wrote separate sets from topic instructions without reading the implementation. The labels were frozen before scoring. The cases are public regression tests now.

- [18 phrases](words.json) are nine scenarios in two languages. The reviewer at [6f5c922](https://github.com/263311487-ux/falsify/commit/6f5c922c2123f7aea5bb5dccf928ee01faa5a916) deferred all 18. Twelve were answerable. The revised reviewer accepted six, rejected six and deferred six on its first run. The two zero baselines now defer for a zero base. The old reviewer simply did not recognize the wording.
- [10 additional cases](holdout.json) exposed all five faults without search. Their author knew the fault types. This is a targeted retest. Neither set estimates real-world accuracy or measures general AI reasoning.

```sh
node bin/falsify-skill.mjs --audit --file docs/audit/words.json
node bin/falsify-skill.mjs --mutate --steps 0 --file docs/audit/holdout.json
node tests/mutate.mjs
python -B tests/mutation-oracle.py
```

The Python check derives labels separately for all 320 candidate inputs and 28 additional cases using exact fractions and explicit scope rules. With `affe8f3`, `6f5c922` and `8bb96d8` available in Git, `node tests/replay-audit.mjs` also compares the previous reviewer to the current one.

## 中文

48 条对照全部通过。把检查器的一条规则故意改错，再跑同一批题。5 个错误版本里，原题只识别出 1 个。另有 1 个执行了错误规则却没露出破绽，3 个根本没触发错误规则。

在本机打开 [audit.html](../audit.html) 的“寻找盲区”，把滑块从 0 拖到 32，点选每个错误，查看第一次暴露它的样本。也可在预览版目录用 Node.js 16+ 运行。

```sh
node bin/falsify-skill.mjs --mutate --steps 0
node bin/falsify-skill.mjs --mutate
node bin/falsify-skill.mjs --mutate --json
```

| 故意改错的规则 | 首次检出 | 怎样区分 |
|---|---:|---|
| 忽略独立计数 | 原题 | 分子分母同时翻倍，占比不变，样本量却变了。 |
| 遇到正好一半就舍去 | 第 4 步 | 1/8 是 12.5%，按约定取整应写 13%。 |
| 把近似的 20% 当成精确的五分之一 | 第 8 步 | 41 降到 33，降幅 8/41 四舍五入是 20%，但 8 × 5 不等于 41。 |
| 混淆百分点和百分比 | 第 18 步 | 从 66% 到 65% 下降 1 个百分点，相对降幅取整是 2%。 |
| 用浮点数比较分数 | 第 27 步 | 134217727/134217728 小于 134217728/134217729。交叉乘积只差 1，双精度除法得到相同的数。 |

每种错误单独搜索，每步各试一条正确和一条错误的说法。先确认原方法符合预期，再看错误版是否漏报、误报或在应暂缓时强行下结论。崩溃和拒答都不算检出。找到能区分的样本就保留这对题。加入 4 对题后，把 56 条一起重跑，原方法检出 25 条错误，放行 25 条正确说法，按预期暂缓 6 条。5 个错误版本都暴露了。

搜索方法也有盲区。第一版从 100%、99% 一直试到 69%，每次下降 1 个百分点，换算成相对降幅后取整全是 1%，32 步用尽也没发现单位混淆。改为从 100%、98% 依次试，才在第 18 步遇到 66%。**首次检出的步数取决于怎么出题。**

### 导出和复测

在 32 步时导出计划，放在预览版目录。第一条命令检查原方法是否答对。第二条关闭搜索，检查已有题目能否揭示故障。

```sh
node bin/falsify-skill.mjs --audit --file falsify-audit.json
node bin/falsify-skill.mjs --mutate --steps 0 --file falsify-audit.json
```

- 使用[自定义计划](README.md#中文)时，每个检查器都要有一正一反两条对照，每条尽量只含一个判断。含补充题在内最多 100 项、65,536 字节。先用 `--steps 0` 复核原题，再尝试补题。每个故障最多搜索 0 至 32 步，默认 32 步。
- 只改动计划涉及的本地检查器。`check` 测浮点比较，`scan` 测舍入和原始计数，`review` 测百分点和五分之一。补题来自固定模板，可能与用户输入的具体问题无关。外部程序不会被修改。外部记录 `recorded` 请用 `--audit` 计分。
- `--json` 含原文、依据、观测和触发次数，注意隐私。每个变体看 `before` 和 `replay`。`untested` 表示没触发，`survived` 表示触发后没抓到错误，`inconclusive` 表示结果未定。`capacity` 表示补题超限，这次发现不计入复测成绩。
- `--plan` 只输出题目和预期。搜索不完整时可能仍导出部分计划，同时警告并返回 2。原方法出问题时不导出。文件优先，未指定文件且输入为空时默认跑内置计划。管道中用 `--file -` 拒绝空输入，同时检查上下游退出码。

```sh
node bin/falsify-skill.mjs --mutate --plan | node bin/falsify-skill.mjs --mutate --steps 0 --file -
```

原方法符合预期且复测抓住所有适用故障时返回 0。原方法明确判错或输入无效返回 1。缺对照、缺观测或仍有故障未检出时返回 2。检出这 5 种故障无法推断其他错误的检出率，也无法估计一个理论为真的概率。

### 真实盲区和另组复测

旧版能检出“失败率下降 20%”这个错误结论，换成“下降五分之一”就不再判断。[新版](../review/README.md#中文)把明确的文字分数按精确值核对。约数和“降至”仍会暂缓。两名出题智能体按给定主题分别出题，没有查看实现。题目与预期先封存，再计分。现在两组都是公开的回归测试。

- [18 条表述](words.json)来自 9 组中英对照。旧版全部暂缓，其中 12 条本可判断。修订版首次复测放行 6 条、拒绝 6 条、暂缓 6 条。两条零基数样例在旧版因无法识别而暂缓，新版明确指出基期为零。
- [另外 10 道题](holdout.json)无需补题就能检出 5 种故障。出题者知道故障类型，属于定向复测。这两组题都无法估计真实环境中的准确率，也没有测量通用模型的推理能力。

```sh
node bin/falsify-skill.mjs --audit --file docs/audit/words.json
node bin/falsify-skill.mjs --mutate --steps 0 --file docs/audit/holdout.json
node tests/mutate.mjs
python -B tests/mutation-oracle.py
```

最后一条命令用精确分数和明确的适用范围独立核对 320 条候选和另外 28 条题的标签。拥有包含 `affe8f3`、`6f5c922` 和 `8bb96d8` 的 Git 历史时，可运行 `node tests/replay-audit.mjs` 重现修订前后的结果。
