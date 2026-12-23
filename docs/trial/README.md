# Can the checker tell when to stop?

[中文](#中文) · [Try 12 cases offline](../trial.html) · [Scientific protocol](../../SKILL.md) · [Evidence ledger](../../templates/thinking-ledger.md)

Suppose a measurement reads `72/125 = 57.6% ± 0.3 percentage points`. The division is correct. It supplies no evidence for the margin of error. The old scanner marked the expression as passing. The revised scanner defers it. To evaluate the uncertainty you would need a measurement model and source data.

## Replay the study

Open `docs/trial.html` locally. Choose **English** and decide before revealing each result. This practice page includes the answers in the file. It runs the current checker locally and shows a saved 0.12.0 result. Revealing all answers closes the first attempt. Reloading clears the page.

From the preview directory with Node.js 16+ run the following commands.

```sh
node bin/falsify-skill.mjs --trial
node bin/falsify-skill.mjs --trial --json
node tests/trial.mjs
python -B tests/trial-oracle.py
```

The hypothesis was that the scanner would judge standalone percentages correctly and defer unsupported expressions. One wrong decision with an agreed reference would refute this. Deferring a supported case would leave it unresolved.

Five separate agents each wrote 18 cases from instructions without seeing the implementation. A sixth received questions without the author labels or checker outputs. All agents shared a model family. Agreement can reflect shared assumptions. The reviewer and authors agreed on all 90 labels. A separate Python implementation recomputes 51 percentages with integer arithmetic and applies explicit scope rules to 39 other inputs.

| Batch in order of inspection | Purpose | Errors on 0.12.0 replay | First version tested before inspecting cases | Errors on that first attempt |
|---|---|---:|---|---:|
| A | Initial questions | 0 | 0.12.0 | 0 |
| C | Additional exploration of longer expressions | 0 | 0.12.0 | 0 |
| B | Held aside before inspecting A | 0 | First revision | 0 |
| D | Directed transfer to variables, comparisons and uncertainty | 6 | First revision | 1 |
| E | Final directed retest of prefixes and comparisons | 1 | Second revision | 0 |

- **Why keep looking after A and C?** For C08, the document was deferred, but the scanner had accepted the prefix of `3/8 ≈ 37.5% ± 0.5%`. Replacing the last term with `0.005` made the whole document pass. The [15 selected failures and two controls](probes.json) are exploratory examples, counted separately.
- **What failed on a fresh case?** D17 asks about `√16/25 = 16%`, with the root covering 16. The first revision read 16 as the numerator and rejected the claim. The actual quotient is 4/25. The scanner accepts whole counts only, so it should defer the expression. E contains no new root example. This specific repair has regression coverage only.
- **What changed on replay?** The same 90 cases yield seven decisions outside scope on 0.12.0, one on the first revision and zero on the second. The [old version](https://github.com/263311487-ux/falsify/commit/8bb96d803319d4e62ad5a89751ed5cb6297c00f0) accepted five and rejected two where it should have deferred. After E, further checks covered Markdown emphasis, tags and line breaks. Today's replay accepts 26, rejects 25 and defers 39. The 90 public inputs are now regression tests. They cannot measure general accuracy.

[History](history.json) preserves the first version tested on each batch, the archived decisions and source changes. With Git history including `affe8f3`, `6f5c922` and `8bb96d8`, run `node tests/replay-audit.mjs` to reconstruct the earlier implementations and check every result. The separate [5,276 saved answers](../cases/raw-coverage.md) produced unchanged scanner outputs in a direct comparison with 0.12.0.

## Run a new trial

Decide the claim, rejection rule, scope and who can see which files in advance. Keep an untouched second batch for the revision. Use a fresh directory for outputs and a UTF-8 shell (for example, Bash or PowerShell 7.4+). The commands below use the published [plan](plan.json) and [review](review.json) to demonstrate the file format. Use new inputs and an independent reviewer for a new test.

```sh
node bin/falsify-skill.mjs --trial seal docs/trial/plan.json > sealed.json
node bin/falsify-skill.mjs --trial questions docs/trial/plan.json > questions.json
node bin/falsify-skill.mjs --trial form questions.json > blank-review.json
node bin/falsify-skill.mjs --trial observe questions.json > observations.json
node bin/falsify-skill.mjs --trial score docs/trial/plan.json sealed.json observations.json docs/trial/review.json
```

1. **Author.** Use the [audit format](../audit/README.md#supply-a-plan), one decision per item. Include both `pass` and `fail` controls per method. Omit `expectedReason` and `observed`. Keep the original plan and seal with a custodian before collecting answers. The seal detects changes against the retained copy. It cannot establish time or independence if both files are replaced.
2. **Reviewer.** Receive only the questions, the decision rule and a blank form. Fill in `expected` with `pass`, `fail` or `incomplete` and a nonblank `basis` up to 256 UTF-16 units per question. Return a separate completed file. The questions preserve input order, evidence and any external method name. Avoid answer clues. Check inputs for private information.
3. **Checker.** Run `observe` on the questions only for local `check`, `scan` or `review`. For an external method, use `record` to create a blank observation form. Retain raw measurements separately. Archive results before comparing answers.
4. **Scorer.** Use `score` with the retained plan, seal, observations and completed review. The scorer only reads the files. It checks the sheet digest and item IDs. A dispute is unscored even if one answer matches the observation. Missing observations remain visible. A disagreement and missing observation on one item are counted once as disputed, with `actual: unavailable`.

Each input is UTF-8 JSON up to 65,536 bytes and 100 items. Use `-` for one nonempty input on stdin. A score exits 0 only when all cases match both references. A miss, false alarm or decision beyond scope exits 1. Otherwise an unresolved result, dispute or missing observation exits 2. Invalid input exits 1 with a diagnostic on stderr.

## An external alarm

A simulated alarm should sound at 80°C or above. Quiet means `pass`, sounding means `fail`. Use one neutral method ID per plan, changing it for a different run. The scoring command below intentionally exits 1. The alarm stayed quiet at 80°C and the 81°C observation is missing.

```sh
node bin/falsify-skill.mjs --trial questions docs/trial/alarm.json > alarm-questions.json
node bin/falsify-skill.mjs --trial record alarm-questions.json
node bin/falsify-skill.mjs --trial score docs/trial/alarm.json docs/trial/alarm-seal.json docs/trial/alarm-observed.json docs/trial/alarm-review.json
```

For a real trial, save the form, replace each observed `actual` with the measured status and keep `unavailable` for missing measurements. The program cannot operate a device, authenticate measurements or establish that reviewers worked separately.

## 中文

一份测量记录写着 `72/125 = 57.6% ± 0.3 个百分点`。除法算对了，误差范围从哪里来？旧版把整个式子判为通过。新版暂缓，要求另查测量依据。

打开 [trial.html](../trial.html)，先作答，再对照出题者、复核者、旧版和当前程序。页面展示 12 道公开题，答案随文件保存，适合练习。揭晓全部答案即结束首次作答。刷新后记录清空。

### 怎样解读结果

先约定检验范围。独立比例按显示精度四舍五入，仍有其他运算或缺少依据就暂缓。一次经复核的错误决定就足以推翻“每题都能正确区分”的假设。能答却暂缓的题另列为未判定。

五名智能体各出 18 题，都没看过实现。另一名只看题目和规则，未看出题标签与程序输出。它们来自同一模型家族，可能共享偏差。两份参考在 90 题上全部一致。另用 Python 独立复算 51 条算式，按明确的适用范围核对其余 39 条。

| 实际查看顺序 | 用途 | 旧版重跑误判 | 开题前冻结的版本 | 首次误判 |
|---|---|---:|---|---:|
| A | 初次探索 | 0 | 0.12.0 | 0 |
| C | 加测长算式 | 0 | 0.12.0 | 0 |
| B | 查看 A 前已留出 | 0 | 第一次修订 | 0 |
| D | 定向复测变量、比较及误差 | 6 | 第一次修订 | 1 |
| E | 定向复测前置运算和比较 | 1 | 第二次修订 | 0 |

C08 的整份结果虽然暂缓，程序却放行了 `3/8 ≈ 37.5% ± 0.5%` 的前半段。把最后一项写成 `0.005` 后，整句都被放行了。进一步手工追查得到的 [15 个错例与 2 个对照](probes.json)单列，未计入 90 题。

D17 中根号只覆盖 16，`√16/25` 实际为 4/25。第一次修订把它当成 16/25，错判了整句。这个工具只接收现成的整数计数，遇到根号应暂缓。E 组没有新根号题，尚不能据此判断其他根号写法。

相同 90 题上，旧版有 5 次错放、2 次错拒，均应暂缓。两次修订后越界判断从 7 次降到 1 次，再降到 0 次。E 组后还调整了 Markdown 加粗、标签和跨行处理。当前回放为 26 次放行、25 次拒绝、39 次按预期暂缓。所有题目已公开，属于定向回归测试，不能据此推断真实准确率或通用模型能力。

```sh
node bin/falsify-skill.mjs --trial
node bin/falsify-skill.mjs --trial --json
node tests/trial.mjs
python -B tests/trial-oracle.py
```

[历史记录](history.json)保留各批首测版本、源码差异和逐条结果。有包含 `affe8f3`、`6f5c922` 和 `8bb96d8` 的 Git 历史时，可运行 `node tests/replay-audit.mjs` 重建旧版与中间版本。另对比了 [5,276 份公开回答](../cases/raw-coverage.md)，新旧扫描器输出相同。

### 组织一次新实验

在预览版根目录用 Node.js 16+ 和 UTF-8 终端运行[分角色命令](#run-a-new-trial)。示例使用公开文件，实际实验请用新题和独立复核。

1. 出题者用[对照计划格式](../audit/README.md#中文)写明预期。每种方法至少一正一反，每题只测一个判断。省略 `expectedReason` 和 `observed`。提前写下否决条件，另留一批复测题。用 `seal` 生成校验记录，交独立保管者保存原计划和记录。两份文件同时被替换时无法核实先后。
2. 用 `questions` 去掉原编号和答案。复核者只拿题目、规则和 `form` 生成的空表，独立填写 `expected` 和 `basis`。预期为 `pass`、`fail` 或 `incomplete`，依据必须非空，最多 256 个 UTF-16 码元。题序、输入、证据和外部方法名仍会保留，避免暗示答案和透露隐私。
3. 本地的 `check`、`scan`、`review` 通过 `observe` 对题目作答。外部方法用 `record` 生成空白观测表，另存原始记录。先保存两方结果，再揭晓。
4. `score` 读取计划、校验记录、观测和复核结果，核对题目与编号。双方预期冲突时不计成功，观测缺失保留为 `unavailable`。同一题两者兼有时只计一次争议，仍显示观测缺失。

每个文件最多 65,536 字节、100 条，采用 UTF-8 JSON。可用 `-` 从管道读取一个非空输入。全部符合两份预期时返回 0，出现漏报、误报或越界判断时返回 1，只有争议、未判定或缺观测时返回 2。输入无效返回 1 并说明原因。

[报警器示例](#an-external-alarm)用模拟记录演示外部观测。80°C 起应报警，安静记作 `pass`，报警记作 `fail`。每份计划只对应一次外部试验，换方法或轮次时换一个中性编号。观测表的 `actual` 按实际填写，未测保留 `unavailable`。示例在 80°C 漏报，81°C 未测，整体返回 1。程序不操作设备，无法核实观测来源或保证参与者确实独立。
