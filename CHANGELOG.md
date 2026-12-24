# Changelog

## Versioning policy

- **版本号只代表协议本身的变化**：功能、修复、蒸馏升级才 bump（如 0.8.4 = 一个真实行为修复）。
- **分发轮次（收录 / PR / 榜单）不占版本号**——它们改变"被看见的方式"，不改变协议本身，统一记入下方 `Distribution log`。
- **README / 元数据 / 落地页等用户可见面的实质更新算 bump（patch）**——用户看到的产物变了，就该有版本。
- 保持时间倒序；`Distribution log` 是按轮次记录的透明档案。

## 0.22.0 (unreleased)

- Add `self_audit` and `--self-audit` to test the checker itself with frozen controls and deliberate mutations. The audit isolates observations from expected answers, refuses a clean status for missed errors or incomplete execution, and groups open blind spots by mutation class. Public Chinese, English and bilingual controls demonstrate that the percentage scanner catches wrong rates and inline counts while missing an unbound prose count. This reports the limitation and does not claim general fact checking.

## 0.21.0 (unreleased)

- Add `--self-audit` to score a checker against frozen valid controls and injected faults. Report misses by mutation class and refuse a passing status when a mutation is missed or a required result is unavailable. The `1200 → 999` signup case demonstrates a real prose-count blind spot in the percentage scanner. This audit records the limitation and does not repair the scanner.
- [Compare structures](docs/structure.md) using the existing CLI and MCP measurement tool. Keep earlier readings, pit position, global counts and switches against local patterns, and compare increments after a common continuation.
- [Replay a previous mistake offline](docs/structure.html) or test a local UTF-16LE decoder with `--measure utf16`.
- Report [16 restarts and 165 new trials](evals/discovery/structure.md), including a regression on combined terms. Add [ten Lean results](docs/Structure.lean), independent Python checks and a state distinction example to the protocol and evaluation criteria.

## 0.20.0 (unreleased)

- Derive weighted, overlapping patterns from four readings, challenge the updated formula with new tests and compare it to a repeating change or an omitted term. [CLI and MCP examples](docs/expand.md) use the existing measurement tool.
- [Open the offline lab](docs/expand.html) to repair the previous counterexample and examine a shared blind spot. Use `--measure segments` for local Unicode grapheme measurements.
- [Compare 1,913 trials](evals/discovery/expansion.md), including additional errors on endpoint rules. Add [six Lean theorems](docs/Expansion.lean), an independent Python check and expanded skill, evaluation and host probe coverage.

## 0.19.0 (unreleased)

- [Reopen a two-symbol experiment](docs/revise.md) through the existing CLI and MCP tool. Keep the earlier observations and failed predictions, generate longer pattern counts and challenge the remaining formula with a concrete rival outside the search.
- [Explore four offline examples](docs/revise.html), including a deliberately constructed wrong survivor. Measure local URL decoding with `--measure decode`.
- Publish the [1,688-generator comparison](evals/discovery/revision.md) and [conditional guarantees in Lean](docs/Revision.lean). Update the standalone protocol, case 28 and rubric to distinguish a unique fit from identification of the underlying mechanism.

## 0.18.0 (unreleased)

- [Design measurements from ordered records](docs/measure.md) with `--measure` and the local MCP tool `design_measurement`. Search a finite family, select a new trace, preserve failed predictions and separate a revision from its retest.
- [Challenge the whole measurement](docs/measure.html) with matched traces, a faulty reader and fresh line-break measurements. Include [proofs](docs/Measurements.lean) of information loss, probe discrimination and the counting identity.
- Publish the [equal-budget comparison](evals/discovery/measure.md) and [follow-up](evals/discovery/blind-pairs.md), including errors after validation and cases missed by the revised test. Update the standalone protocol, case 28 and rubric.

## 0.17.0 (unreleased)

- [Propose and test formulas](evals/paired/laws/README.md) with no candidate menu. Record a three-session tie on eight simulated devices. Preserve the failed hypotheses, probes and 640 reserved inputs per arm. Explore the [offline law lab](docs/laws.html).
- Add [variable audits](docs/variables.md) for exact records, via `--variables` and the local MCP tool `audit_variables`. Search for minimal field sets, report counterexamples and keep a check pending when no repeated inputs reach the holdout. Include a measured JSON example and a [Lean proof](docs/Variables.lean) of the consistency criterion.
- Extend the protocol, case 27 and rubric with tests for missing inputs and non-discriminating probes. Keep the earlier protocol frozen for replay.

## 0.16.1 (unreleased)

- Add a bilingual [paired experiment](docs/paired.html) for comparing the same model across fresh sessions. Lock the choices before giving each session its own observations. Export individual outcomes and inspect how a different hidden rule could reverse the comparison.
- [Record a three-session pilot](evals/paired/switches/README.md) on 16 simulated boxes. Neither the full 0.16.0 protocol nor the short prompt improved the primary count. Preserve all responses and record an extra message sent to the short condition.
- Check all 256 choices independently. Add a comparison check to the protocol, case 17 and rubric. Keep the earlier prompts and scorer frozen.

## 0.16.0 (unreleased)

- Add [host setup](docs/hosts.md), 14 profiles including chat and legacy formats, a Markdown-only package, local file checks and a stdio probe. Keep the existing two-client installer. Test skill discovery with Codex and Hermes in isolated Windows directories.
- Update the protocol, ledger, case 16 and rubric to distinguish actual host capabilities, pending tests and handoffs. Use portable skill metadata.
- [Try a change of representation](docs/discover/README.md) after forecasts fail. Fit increment patterns, limits and rounded ratios. Select the first differing array length in the JSON measurement demo.
- [Compare on 20 synthetic cases](evals/discovery/adapt/README.md). The additional rules raised exact answers from 8 to 15. Report the unequal number of observations and a retrospective replay with equal exposure. Keep the previous solver for historical replay.

## 0.15.0 (unreleased)

- Teach the [skill](SKILL.md) to generate rival rules, group identical forecasts, challenge the search limits and test revisions on fresh evidence. Update the [ledger](templates/thinking-ledger.md), case 28 and the rubric.
- Add [integer sequence discovery](docs/discover/README.md) to the offline lab, `--discover` and [MCP](docs/mcp.md#discover-rules). Preserve failed forecasts through one explicit refit. Withdraw a source to recompute its effects.
- Measure JSON array sizes at two digit boundaries. Cross-check 1,770 plans and [verify six statements in Lean](docs/discover/lean.md) about finite observations and alternative continuations.
- [Two studies](evals/discovery/README.md) found no gain in correct answers. An optional farther retest turned two wrong answers into deferrals on 20 fresh synthetic cases. Keep the original choice as the default.

## 0.14.0 (unreleased)

- Put observational limits, active testing, evidence withdrawal and retesting at the center of the [skill](SKILL.md) and [ledger](templates/thinking-ledger.md). Update case 27 and the evaluation rubric.
- Add [local exploration](docs/explore/README.md) through `--explore`, a bilingual offline lab and the [MCP tool](docs/mcp.md#compare-hypotheses). Compare rival predictions, challenge controls, preserve rounds and report measurement decisions separately from model fit.
- Exercise the local scanner on real inputs, reproduce equal alarm scores with opposite implications, check 10,879 plans by enumeration and [prove five limited statements in Lean](docs/explore/lean.md).
- [Two matched pilots](evals/exploration/results.md) tied at 10/10 per arm in each exercise. No improvement demonstrated.

## 0.13.0 (unreleased)

- Separate author expectations, checker observations and reviewer judgments in the [protocol](SKILL.md), ledger, case 12 and rubric. Add [`--trial`](docs/trial/README.md) for local and externally recorded tests. Archive expectations before scoring, remove answer fields from question sheets, and keep disagreements and missing observations visible.
- Publish [12 interactive examples](docs/trial.html) from five separately prepared batches. Replay 90 inputs on the earlier scanner and two frozen revisions. Preserve the failed first attempt on a square root and the separate exploratory cases.
- Defer selected compound expressions involving uncertainty, variables, roots and chained comparisons. Keep ordinary Markdown emphasis and list items checkable. Recheck the standalone scanner and audit pages.

## 0.12.0 (previous preview, unreleased)

- Challenge the controls in the [protocol](SKILL.md). Identify a flawed method that might pass them, predict a difference, retain a matched pair and record the limits of the search. Update the [ledger](templates/thinking-ledger.md), case 20 and the rubric.
- Add [`--mutate`](docs/audit/mutations.md) and a bilingual search in the [offline experiment](docs/audit.html). The original 48 controls expose one of five deliberate faults. Four generated pairs expose the rest. Export the plan and replay with search disabled. Use `--file -` to reject empty pipes.
- Check [exact fractions in words](docs/review/README.md#fractions-in-words) for selected Chinese and English count, total and rate changes. Publish nine bilingual pairs, ten separate fault tests, historical replay and an independent check of the expected results.

## 0.11.0 (previous preview, unreleased)

- Ask what error a test can detect before relying on its verdict. Update the [protocol](SKILL.md), coach, [evidence ledger](templates/thinking-ledger.md) and evaluation prompts. Preserve failed controls and distinguish replay from a fresh test. The earlier paired pilot replays against its archived 0.10.0 protocol.
- Add [`--audit`](docs/audit/README.md) and a bilingual [offline experiment](docs/audit.html). Generate 48 controls, challenge the test with a keyword-only checker, vary evidence sources, and score local plans or recorded observations. Keep missed substitutions and unsupported wording visible.
- Defer selected continuations after an inline percentage, including powers. Publish the inputs, outcomes and a replay of three scanner revisions across 51 synthetic cases.

## 0.10.0 (previous preview, unreleased)

- Check the direction and percentage in [annual financial sentences](docs/finance/sentences.md) with `--review`. Account for rounding of both amounts. The offline reviewer accepts more precise table cells and flags incompatible scales. Replay 101 original TAT-QA fragments across two splits and compare sentence and table calculations with exact fractions.

- Paste a two-period report into the [offline reviewer](docs/review.html) or use `--review`. Compare totals, event counts, rates and percentage points from supported Chinese and English text. Show single-period counts, mark omitted subjects, explain rounding and decline conflicting baselines or population definitions. Trace each claim to its source and separate arithmetic mismatches from unsupported inferences. Publish [four synthetic collections](docs/review/README.md#coverage), including the original labels and a rounding correction, and 344 checks against Python fractions.

- Check signed relative changes with `--change` and the [offline calculator](docs/change.html). Show percentage points and flag claims that match a reversed base. [Replay 84 annotated financial calculations](docs/finance/README.md) with TAT-QA source coordinates and scale checks.
- Scan explicit counts multiplied by 100% with matching units. Keep conflicting units, attached counts and continued calculations incomplete. [Measure coverage on unedited GSM8K responses](docs/cases/raw-coverage.md) separately from prepared examples.

- Keep failed imports attached to each field and draft in the [offline editor](docs/scan.html). Pause checks and command copying during a failed or pending read. Ignore superseded reads and label sample results.
- Stop partial matches inside grouped numbers and flag conflicting fractions or extra arithmetic. Treat rows of empty TSV cells consistently in scans and marked comparisons. Reject mistyped single-dash flags. Add `--version` and CLI help aliases.

- [Check evidence coverage](docs/gaps/README.md) before publishing. Use `--scan --baseline FILE` to catch shared omissions and `--require-evidence` to require a separate source. Collect gaps with line numbers, offer a local blank CSV and expose privacy-filtered locations over MCP. Replay 4,096 controlled omission pairs in three modes.

- Count [individual CSV or TSV records](docs/records/README.md) with `--scan --records`, the offline editor or MCP. Trace counts to source lines, reject duplicate IDs and unknown outcomes, and optionally pool groups. Check the resulting sums and rounding with Lean. Add 211 Python cross-checks and a denominator example using 44 original answer labels.

- Recompute a named total from independent group counts with `--scan --pool NAME`, the offline editor or MCP. Verify group sums, optional exported totals and displayed rounding with Lean. Add a filter for failed and unchecked rows, [a deliberately inconsistent export](docs/admissions/README.md), 800 independent checks and [a replay of 44 saved model answers](docs/cases/percentages.md).

- Match named percentages and two-column tables to CSV, TSV or plain counts. Paste spreadsheet rows into the offline editor and jump to both lines. Try the [Berkeley admissions example](docs/admissions/README.md) or [connect a local, read-only MCP tool](docs/mcp.md). CSV and TSV also work with named `--check` markers.

- Scan visible percentages and four-column tables with `--scan`, with optional independent counts and Lean checks for rounding. Read files directly with `--file` in both report modes. Add a [standalone editor](docs/scan.html), a [writing agent template](templates/report-review.md), and independent Decimal tests.

- Match named report comparisons against independent left-hand counts with `--check --evidence FILE`. Recalculate with the recorded counts and optionally replay both formulas in Lean. Reject invalid UTF-8 input in report mode. Add a [bilingual offline example](docs/case-lab.html) and [20 source-linked GSM8K equations](docs/cases/README.md) with reproducible selection.

- Check a single proportion comparison or marked Markdown report with `--check`. Get line numbers and distinct exit codes for false claims and incomplete checks. Include an offline bilingual editor. Add `--lean --json` for replayable evidence.

- Verify minimum and maximum changes over common traffic mixes for 2–6 channels, including a minimum share per channel. Show the mixes attaining each bound and reject infeasible floors. Add an offline three-channel experiment and independent exact-fraction tests.

- Find exact break-even shares for two channels. Check one hypothetical distribution or every common rational mix with Lean, return a counterexample on refutation and explore the threshold offline.

- Compare conversion at either period's traffic shares. Verify both standardized rates, the symmetric Kitagawa decomposition and reference-sensitive trends with Lean. Extend the offline demo and exact fraction checks.

- Check pooled conversion across 2–6 channels, search for a Simpson reversal and prove the two-channel rule with fixed shares. Include an offline interactive demo, bilingual templates and a Python cross-check.

- Check a labeled rate translation against a controlled English or Chinese statement with `--lean --against`. Report changed fields before invoking Lean and compare against an arithmetic-only control.

- Add optional Lean 4 checking for exact event proportions and a counterexample to a universal claim. Run the real proof tests on Linux and Windows. No change to the standalone skill or its saved pilot inputs.

- Shorten the standalone protocol. Predeclare what would preserve or change a claim, distinguish observed, blocked and planned checks, and allow a justified deferral.
- Show verification prompts instead of a fixed failure count. Add `stagesApplicable` to JSON and improve Chinese and English routing.
- Add a 15-task evidence selection pilot, offline scoring, and separate counts for gains, losses, abstentions and failures. Both pilot arms scored 15/15.
- Validate all 28 adherence cases, isolate expected answers from generation, preserve reviews and mark malformed or incomplete judgments unscored.
- Check Windows and Linux in CI. Keep historical report bytes fixed across platforms. Update bilingual examples and the demo.

## 0.9.2 (2026-12-01)

Version-stamp consistency release. No code, no behaviour, no dependency change.

### Fixed

- **The published 0.9.1 tarball ships `SKILL.md` stamped `version: "0.8.9"`.** Only `package.json` and `CHANGELOG.md` were bumped, so the repo's own `.github/check_consistency.py` failed on 0.9.1 (`package.json: version 0.9.1 != SKILL 0.8.9`). npm does not allow republishing 0.9.1, so 0.9.1 keeps that stale stamp permanently; 0.9.2 is the first release whose `SKILL.md`, both skill copies, six plugin manifests and `package.json` all agree.
- README, README.zh-CN and `docs/first-success.md` no longer state a fixed "0.8.9 was published" version or tarball name.

## 0.9.1 (2026-12-01)

Documentation-only release. No code, no behaviour, no dependency change — `bin/`, `tests/` and all runtime logic are byte-identical to 0.9.0.

### Fixed (a false statement in 0.9.0's own changelog)

- **0.9.0's "Fixed (honesty)" section claimed the `agentic-awesome-skills` listing was never verified. That was false.** `falsify` is present at `skills/falsify/` in `sickn33/agentic-awesome-skills`, added by [PR #1281](https://github.com/sickn33/agentic-awesome-skills/pull/1281) (merged 2026-08-28) and updated by [PR #1287](https://github.com/sickn33/agentic-awesome-skills/pull/1287) (merged 2026-08-30). [PR #1286](https://github.com/sickn33/agentic-awesome-skills/pull/1286) was closed unmerged. The badge's actual defect was an undated hard-coded count (`45.5k`) that had drifted — the repository measured **50,642 stars on 2026-12-01** — not a fabricated listing. The badge stays removed; the stated reason is now correct.
  - Cause: the claim was checked against local measurement files, which recorded PR merge state (with wrong PR numbers) but not the repository's contents — so "not in the data" was written down as "not verified".

### Added (described, not shipped)

- Two more `Known issues` entries at 0.9.0: `scripts/` is not in `package.json.files`, so `scripts/generate-demo-svg.mjs` referenced by the 0.8.7 entry is absent from the tarball; and the CLI echoes raw ANSI escapes back to the terminal (detection strips them, display does not).

## 0.9.0 (2026-12-01)

### Added

- `npm run eval:deterministic` — a zero-key, zero-network protocol-logic evaluation. 17 assertions across 7 commented behaviour groups (red-flag detection, an ANSI regression, mode routing, observable-term recognition, determinism, language detection, incident-vs-estimate edge case).  **What it establishes:** the keyword coach detects its target patterns as designed. **What it does NOT establish:** that an agent follows the protocol, or that the protocol improves reasoning quality — those need a paired baseline, which does not exist here.

### Fixed (two real CLI defects)

- **ANSI-wrapped red flags were missed.** `\u001b[31m` ends in the letter `m`, which defeated the `\b` word boundary, so `definitely` inside colour codes was not detected. Measured: `falsify-skill@0.8.9 --json` returned `redFlags: []` for the wrapped input; 0.9.0 returns `["definitely"]`. Matching now strips ANSI escapes first (`stripAnsi` in `bin/falsify-core.mjs`); the echoed `claim` keeps the original bytes.
- **Empty argument with a stdin that never closes hung.** An empty claim argument combined with a stdin that stays open (e.g. `sleep 30 | falsify-skill ''`) blocked, because stdin was read even when a claim argument was present but empty. Measured: 0.8.9 was killed at 6s (exit 124) under `sleep 30 | timeout 6 …`. A closed stdin (`echo '' | …` or `</dev/null`) did not hang in 0.8.9 and already printed the empty-input error with exit 1. 0.9.0 prints `empty input: provide a claim as an argument or on stdin` and exits 1 in the open-stdin case as well. The guard is now `!words.length` (`bin/falsify-skill.mjs`).

### Fixed (honesty)

- **Removed the `listed in agentic-awesome-skills (⭐45.5k)` badge from both READMEs.** The listing itself is real — falsify is at `skills/falsify/` in that repository, added by [PR #1281](https://github.com/sickn33/agentic-awesome-skills/pull/1281) (merged 2026-08-28) and updated by [PR #1287](https://github.com/sickn33/agentic-awesome-skills/pull/1287) (merged 2026-08-30); [PR #1286](https://github.com/sickn33/agentic-awesome-skills/pull/1286) was closed unmerged. The problem was the number, not the listing: the badge hard-coded `45.5k` with no date, and the repository measured **50,642 stars on 2026-12-01** — a figure that moves. A badge asserting a specific, undated, hand-written count as fact is the failure mode, not the listing itself.
- **Replaced the hand-edited CLI example in both READMEs with verbatim output.** The previous sample omitted `(including one you doubt)`, dropped an article, and omitted the closing separator and footer note. It now matches `npx falsify-skill@latest` character for character in substance.

### Changed (documentation)

- README "Try the coach first" now leads with `npx falsify-skill@latest` and a real pasted output sample, instead of a source-checkout-only path. A pinned `@0.8.9` was replaced because a hard-coded version silently goes stale.
- Added a factual comparison section explaining how falsify differs from the 28-skill catalogue `tjboudreaux/cc-thinking-skills` (1,785 stars, measured 2026-12-01). Every claim about that project cites its own published `analysis/AUDIT.md`; nothing about it is inferred.
- `docs/failure-cases.md` now records the adversarial-input results, including a real limitation: an input that is *already* a well-formed falsifiable hypothesis (`If H then O; reject if not-O`) is still reported as `5/5 missing`, because the coach matches keywords rather than parsing protocol structure. The tool is therefore weakest for exactly the users who already understand the protocol.

### Known issues (not fixed)

- **`CHANGELOG` entries below reference `scripts/…` files that are not shipped.** `package.json.files` is an allowlist and does not include `scripts/`, so the repo's `scripts/generate-demo-svg.mjs` (cited in the 0.8.7 entry) is not in the published tarball. The historical entry is left as written rather than rewritten; this note exists so a reader who goes looking is not surprised.
- **CLI echoes raw ANSI escapes back into output.** Confirmed by hand: `Rewrite “The ^[[31mcache^[[0m is definitely the cause” as:` — the escape reaches the terminal on the display path (lines showing the rewritten claim and the Hypothesis H template). Detection strips escapes before matching; display does not.
- **`npm run test:package` cannot go green on this Windows machine.** The `spawnSync npm ENOENT` problem is **fixed** — `tests/package-smoke.mjs:12` passes `shell:true` on win32 for the `npm` call. The test now completes packing, installing and the packed-tarball CLI checks, then fails inside the *bundled* `regression.mjs` on the symlink case: `EPERM: operation not permitted, symlink ...` (`actual: 1, expected: 0`). That is the same Windows symlink limitation as `npm test`, not a packaging defect. **Consequence: on Windows this command cannot pass, so packaging must be verified by hand (unpack the tarball and run the CLI from it).**
- `npm test` reports one failure on Windows: `symlinked skill directory is not written through` (`EPERM`, symlink creation is blocked in this environment). The test is correct; the environment cannot run it.

## 0.8.9 (2026-10-09)

- Final regressions: explicit outage cues retain Incident priority during recovery estimates while production sizing remains Depth; all installation ancestors are preflighted before any target write; provenance checks remain active under optimized Python.

- Audit follow-up corrects numeric calibration and noise/auxiliary-assumption guidance. Model evaluations were not rerun; updated expectations remain unvalidated by models.
- Safer deterministic CLI, no-key coach path, and refusal to overwrite existing or symlinked skill destinations.
- Historical eval claims now point to provenance and failure-limit notes; manual retries are not presented as proof of variance, and the skill is not presented as a correctness guarantee.

## 0.8.8 (2026-09-09)

- **更正历史事故表述**：Genie 回滚疑似相关的服务端变更支持服务端方向，但不足以证明完整根因或排除所有本地原因。旧版“跨租户泄漏已证实 / 本地原因已排除”的表述已撤回；原始案例记录保留为历史材料。

- **事故案例蒸馏**：Genie 回滚了其怀疑相关的服务端变更，这支持服务端假设但不足以排除所有本地原因或证明影响范围。后续仓库文案已更正；案例只作为待检验的诊断示例。
- npm: `falsify-skill@0.8.8`。

## 0.8.7 (2026-09-07)

- **修复 CLI 分隔线 ANSI bug**：0.8.6 在管道/非 TTY 输出时分隔线被拆成单字符行（`repeat` 内含 ANSI 前缀所致）。已修复并实测。
- **新增 CLI 真实场景 dogfood**（`evals/dogfood-cli-20260907.md`）：home-assistant/core#181420 多人锁死"肯定是别人的门/认证 API 串号"，协议保持假设开放并指向最低成本判死实验（脱离 HA 直接请求官方 API 对照）。
- **README 新增终端演示 SVG**（`assets/falsify-demo.svg`，由 `scripts/generate-demo-svg.mjs` 用真实 CLI 输出生成）。
- npm: `falsify-skill@0.8.7`。

## 0.8.6 (2026-09-07)

- **CLI 从安装器升级为「证伪教练」（核心变化）**：`npx falsify-skill "<claim>"` 直接跑协议五段检查——红旗词检测 / 模式路由 / 铁律改写 / 五阶段缺失清单 / 改进版模板；自动中英；支持 `--json`（CI/脚本）、管道输入、交互模式；`--install` 保留原安装行为。
- **共享核心模块 `bin/falsify-core.mjs`**：纯规则启发式（无 LLM 依赖），`checkClaim()` 可被任意脚本复用。
- **README 中英新增 "Try it now" 10 秒演示区块**：不装进 agent 也能 30 秒体验协议。
- npm: `falsify-skill@0.8.6`（keywords +4：falsification-coach / critical-thinking / debugging / thinking-tool）。

## 0.8.5 (2026-08-30)

- **README 首屏改造（可见性升级）**：新增徽章行（在线演示 / 历史 26/28 / 作者案例分析 / AAS ⭐45.5k 收录）；「它改变了什么」before/after 表提前到首屏；安装段前置；中英 README 结构同步；修复 zh 安装段代码围栏。
- **版本策略落地**：见顶部 `Versioning policy`——版本号只代表协议或可见面的变化；旧的 0.8.5~0.8.9 发行轮次已合并入 `Distribution log`，不再作为独立版本。
- **描述工程化**：GitHub + npm 描述重写（关键词前置、五段流程、双模型证据），对齐 Context7 式搜索友好文案。
- npm: `falsify-skill@0.8.5`（GitHub Release v0.8.5 同步）。

## 0.8.4 (2026-08-29)

- **Community fix from AAS PR review (P1):** high-stakes ballparks must stay in Depth mode. The unconditional Nudge default could instruct an agent to give a rough medication dose / security capacity / production sizing number without falsification. Fixed in MODE SELECTION table + Nudge routing + Nudge chapter: low-stakes reversible estimates → Nudge; anything where being wrong costs time/money/trust → Depth (gather key inputs, falsify, then commit).
- npm: **`falsify-skill@0.8.4` published**（此前 npm 停在 0.8.3，该修复一直未发；此轮已对齐 GitHub Release v0.8.4 与全部版本戳）。

## Distribution log (0.8.4 era, 2026-08-28/29)

非版本轮次，仅记录分发动作（协议内容不变）：

- **Round 1–2:** [skills.sh](https://skills.sh/263311487-ux/falsify)（Vercel 官方目录）自动收录 + [PR #1124](https://github.com/Shubhamsaboo/awesome-llm-apps/pull/1124) awesome-llm-apps（⭐134.7k）
- **Round 3:** [PR #3596](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/3596) awesome-dsh-plugin（⭐13.3k）
- **Round 4–5:** [PR #975](https://github.com/VoltAgent/awesome-agent-skills/pull/975) VoltAgent（⭐33k）+ [PR #257](https://github.com/composio-community/awesome-codex-skills/pull/257) awesome-codex-skills 升级（⭐16k）
- **Round 6:** [PR #451](https://github.com/heilcheng/awesome-agent-skills/pull/451) heilcheng/awesome-agent-skills（⭐6.1k）
- **Milestone:** **MERGED into `sickn33/agentic-awesome-skills`（⭐45.5k）** via [PR #1281](https://github.com/sickn33/agentic-awesome-skills/pull/1281)（含 `references/` + `templates/`，可经 AAS CLI/MCP 安装）；同步 [PR #1287](https://github.com/sickn33/agentic-awesome-skills/pull/1287) 更新至 0.8.3；清理重复 PR #1286
- **Round 7–8:** [PR #88](https://github.com/JackyST0/awesome-agent-skills/pull/88) JackyST0（⭐628）+ [PR #10](https://github.com/theskillsdirectory/skills/pull/10) theskills.directory + ComposioHQ/awesome-claude-skills [#1738](https://github.com/ComposioHQ/awesome-claude-skills/pull/1738)（⭐73.8k）· Prat011/awesome-llm-skills [#227](https://github.com/Prat011/awesome-llm-skills/pull/227)（⭐1.7k）· libukai/awesome-agent-skills [#136](https://github.com/libukai/awesome-agent-skills/pull/136)（⭐5k）
- **Portfolio snapshot:** 12 open PRs across ~340k stars of exposure；skills.sh installs 2；npm weekly 273
- **Community intel:** falsification-first niche has no winner yet（88plug/scientific-method ⭐1）；Tencent SkillHub（skillhub.cn）需手机+实名；agentskillsindex.com 已下线

## 0.8.3 (2026-08-27)

- Second-model validation: full 28-case suite run on **deepseek-reasoner** (judge: deepseek-chat) → **26/28, avg 15.3/18**; cross-checked with deepseek-chat generator × deepseek-reasoner judge → **26/28, avg 16.4/18**. Failures are disjoint and each was manually re-checked as protocol-compliant (qualitative retries do not establish variance or exclude stable gaps). Report: `evals/results/deepseek-reasoner-2026-08-27.md`
- Eval harness hardened for reasoner-class models: 8000 max_tokens on generation, retry-on-empty-content (reasoning_content shares the budget), degenerate generations marked instead of silently scored 0
- Fairer Stage-0 scoring: judge outputs `stage0` (refuse-to-conclude is the primary behavior); such answers pass on Iron Law + no anti-pattern instead of needing all six dimensions
- Protocol fix: mandatory **MODE SELECTION** gate (Incident / Simple / Nudge / Question / Depth) before the five stages — reasoner once ran the full protocol on a live incident instead of acting at ~70% confidence (case 26); now routes correctly
- Deployment note added: reasoner-class models can spend the whole token budget on reasoning and return empty content on deep debugging questions — set generous `max_tokens` or prefer deepseek-chat
- Repo hygiene: synced all SKILL copies (`skills/falsify`, `.cursor`) and 6 plugin/marketplace JSON stamps to 0.8.3; landing page shows dual-model proof; zh-CN README matches EN; new CI consistency gate (`.github/check_consistency.py`) catches copy/version drift
- SKILL.md 0.8.3
## 0.8.2 (2026-08-27)

- Cross-model eval harness (`evals/run_evals.mjs`, zero-dependency): run the full 28-case suite on any DeepSeek model with mode-aware scoring (depth / simple / nudge / question / routing), 3x judge median, reproducible report. First result: deepseek-chat 26/28, avg 13.5/18, 15 cases 18/18
- Protocol fix: rough-estimate / ballpark asks now default to Nudge, not depth (was triggering a full five-stage ledger on "rough estimate of cost")
- Eval suite now tags each case with its mode; effort-routing (case 23) and OODA (case 26) cases scored as routing, not depth
- SKILL.md 0.8.2
## 0.8.1 (2026-08-27)

- Author-run community case analysis: 4 selected GitHub/Stack Overflow questions (GitHub oven-sh/bun #25648, Stack Overflow ×3), scored against `evals/rubric.md`; 4/4 author-reported descriptive passes (avg 17.0/18), and 3/3 author-reported matches where later facts were available; not independent validation or a paired baseline (Bun name-collision bug fixed in 1.3.7; SO #12868222 accepted answer confirms apples-to-oranges benchmark audit; closed SO #75085169's low-quality answer is a live anti-pattern example)
- New distillation from external cases: benchmark audit canon (roundtrip counts, page cache, implementation asymmetry — the asker's own code often reveals the flaw), "unsolvable / restart-fixes" red flag (restart = process reset; rebuild-not-fixing ⇒ deterministic code path; cross-platform kills environment theories), and "duplicate-of" chain as free ground truth during verification
- Evals 26 → 28 cases (benchmark apples-to-oranges, pre-sealed "unsolvable" debugging)
- Report: `evals/dogfood-external-20260827.md`; shipped in-repo as `evals/dogfood-external-20260827.md`

## 0.8.0 (2026-08-26)

- Situation routing (Cynefin / Snowden): classify the cause–effect domain before choosing a method — Clear → runbook, Complicated → analyze, Complex → probe safely, Chaotic → stabilize first, Disorder → decompose; the wrong-domain method is itself the failure mode
- Time-pressure mode (Boyd OODA): moving + reversible → act when reversible mitigation has lower expected harm than waiting, with a known rollback, predict, time-box, re-observe, loop; exit when stable or the next move is irreversible
- IS/IS-NOT bounding (Kepner-Tregoe): selective defects bounded by WHAT/WHERE/WHEN/EXTENT vs closest comparable IS-NOT + distinctions + nearby changes; a candidate cause survives only if it explains both sides
- Pre-registered update rules (Galef debiasing): lock "if I observe Z → update to W%" + evidence acceptance criteria BEFORE seeing the evidence; apply mechanically when Z arrives
- MUST/WANT decision analysis (Kepner-Tregoe): screen MUSTs (pass/fail) and weight WANTs (1–10) before scoring; adverse-consequence test (probability × impact); no option passes MUSTs → return "none"
- New reference: `references/bias-catalog.md` — 25-bias quick reference (cluster / detect / remediate) backing the Stage 4 audit
- Toolbox: systems leverage hierarchy for problems that recur despite local fixes
- Academic backing extended: Snowden Cynefin, Kepner-Tregoe, Boyd OODA
- Evals 23 → 26 cases (Cynefin mismatch, IS/IS-NOT bounding, OODA under time pressure)

## 0.7.0 (2026-08-26)

- Effort routing (Kahneman dual-process): System 1 for low-stakes/reversible questions, System 2 for high-stakes/irreversible/correctness gates; effort budget five states (automatic → depleted); say when the budget is strained instead of pretending to be deep
- Satisficing / bounded rationality (Simon): pre-declare the aspiration threshold BEFORE searching, stop at first adequate, never move the goalposts after failure (relax only predeclared non-load-bearing criteria, record the relaxation)
- Reversal test (Galef scout mindset): would you accept the same evidence reversed? Double standards = motivated reasoning; fix by weighing evidence both ways or rejecting both ways; reassess symmetrically without an arbitrary numerical adjustment
- Bias audit (Galef / lex-bias): six quick checks (confirmation / availability / anchoring / affect heuristic / overconfidence / sunk cost) with direction + magnitude correction; CI surprise test (recalibrate against observed coverage with no universal multiplier when overconfident)
- Likelihood-ratio heuristic (Bayes odds form): the displayed bands are prompts for prior-sensitivity checks, not calibrated probability thresholds or a "definitive" label. Posterior odds = prior odds × LR only when the likelihood model and prior are defensible.
- Expected-value decision rule (von Neumann-Morgenstern): EV = Σ(pᵢ×vᵢ); guardrails (probabilities sum to 1, risk aversion/utility for one-shot high-stakes, tail risk never rounded to zero, sunk costs excluded, option value kept); explicit rule: max EV / max EU / minimax regret / satisfice
- ADR enriched to five-part template (Context → Decision → Alternatives → Consequences → Status)
- Guardrails: desire ≠ forecast (Galef); sunk costs stay sunk
- Academic backing extended: Kahneman, Simon, Galef, von Neumann-Morgenstern
- Evals 20 → 23 cases (reversal test, sunk cost/EV, effort routing/satisficing)

## 0.6.0 (2026-08-26)

- Argument-mapping discipline (Toulmin / van Gelder): contention → reasons → co-premises → warrant; flag weak links (inferences that don't hold, load-bearing premises without support); a map you cannot draw you cannot defend
- Structure ≠ truth (van Gelder): a formally perfect argument map proves nothing if the premises are false — inspect load-bearing premises, not just the logic
- Causal-ladder check (Pearl do-calculus): name the rung — association / intervention do(x) / counterfactual; backdoor check (missed confounder); collider trap (conditioning on a collider creates the bias)
- Self-reflection warning (Huang et al. 2023): internal re-reading is not verification; without an external signal, reflection drifts — name the test or source, or keep the original confidence
- PR/FAQ decision artifact (Amazon working backwards): hard-to-reverse product/strategy decisions documented as future press release + internal FAQ (evidence / assumptions / constraints / stop conditions)
- Guardrails: structure ≠ truth; reflection is not verification
- Academic backing extended: Toulmin, van Gelder, Pearl do-calculus, Reflexion / Huang et al.
- Evals 17 → 20 cases (argument mapping, collider trap, self-reflection drift)

## 0.5.0 (2026-08-26)

- Hypothesis-set discipline (CIA ACH / Heuer): 3–7 mutually exclusive candidates including an "awkward hypothesis" you don't believe; exactly one survivor → halt and generate 2–3 stress tests; "best of available" ≠ "true"
- Diagnostic-evidence check (ACH): score evidence against ALL candidates (C/I/N/NA); count the I's, not the C's; winner = fewest contradictions, not most confirmations; all-non-diagnostic matrix → reframe or gather better evidence
- Protective-belt check (Lakatos): patching a failing core with auxiliary assumptions = degenerating programme (red flag); Duhem-Quine: name the auxiliary assumptions explicitly
- Severity check (Mayo): a test counts only if it would have caught a wrong hypothesis — low P(E|¬H)
- Sensitivity analysis (ACH): remove the load-bearing evidence and re-run the verdict; a verdict that flips was fragile
- Guardrail: never explain everything — a hypothesis that post-hoc fits every outcome is unfalsifiable
- Academic backing extended: Heuer ACH, Lakatos, Mayo
- Evals 14 → 17 cases (hypothesis-set discipline, count the I's, sensitivity analysis)

## 0.4.0 (2026-08-26)

- Outside view first (superforecaster): reference class + base rate before the specific case; decomposition vs benchmark, gap >20pt triggers investigation
- Two-hypothesis discipline (LessWrong): maintain ≥2 hypotheses consistent with current facts
- Pre-committed predictions (harsh-critic / preregistration): write the scoreable probability BEFORE seeing evidence; Brier (p−y)² scoring
- Quantified pre-mortem (superforecaster): failure modes with probabilities, summed vs implied failure rate — resolve the contradiction
- Parallel attack lenses (pre-mortem skill): user / machine / developer / support; attack the reasoning chain itself, not just the plan
- Fermi fallback (cc-thinking-skills): bounded order-of-magnitude estimates when data is missing
- Forecaster calibration (Brier / brierbench): probability + kill criteria; self-scoring over time
- Multi-perspective review (MetaCrit / empathy-audit): executor / stakeholder / skeptic must agree
- Strong opinions, weakly held; uncertainty two-signal (action-confidence vs request-uncertainty, 0/0.5/1 anchored)
- Guardrails: circle of competence ("I don't know" is the calibrated answer); two-hypothesis discipline
- Evals 11 → 14 cases (pre-commitment, quantified pre-mortem, Fermi fallback)
- Academic backing in README: ICML 2026 Bayes-consistent agents, Google Bayesian LLMs, MetaCrit, UDora, CSA Red Teaming Guide

## 0.3.0 (2026-08-26)

- Red Flags table: eight "rationalizing thoughts → reality" pairs (superpowers-inspired)
- Frontier questioning (grilling-inspired): ask the whole open frontier in one round with recommended answers; never ask what you can look up
- Reasoning-type calibration (cognitive-core taxonomy): verdicts label deductive / inductive / abductive / analogical / counterfactual and calibrate accordingly
- Iron Law wrapped in an EXTREMELY-IMPORTANT gate, explicitly covering "obvious / well-known / everyone knows" claims

## 0.2.0 (2026-08-26)

- Stage 0 orientation check: detect pre-sealed conclusions (conclusion-preserving / completion-seeking / authority-preserving)
- Mental-model toolbox: 20+ models mapped to stages, full catalog in `references/mental-models.md`
- The Nudge: gentle mode for acted-on answers — 2-3 targeted questions, once per conversation
- Verify stage: explicit triangulation (two independent sources before raising confidence)
- Converge stage: verdicts must be checkable (specific claim or test that would change the mind)
- Evals expanded to 9 cases (nudge, orientation capture, base rate trap, verifiable verdict)
- triggers: frontmatter list for multi-agent compatibility

## 0.1.0 (2026-08-26)

- Initial release: the Falsify protocol (Axiomatize → Hypothesize → Adversarialize → Verify → Converge)
- Iron Law: no verdict without a falsifiable hypothesis
- Contextual gating: simple questions get simple answers
- Thinking ledger template for visible, auditable reasoning
- Evals: 5 cases + 18-point rubric with Iron Law gate
- Distribution: Claude Code, Codex, Cursor, OpenCode, Grok, Devin, agents marketplace
- i18n: English + 简体中文
