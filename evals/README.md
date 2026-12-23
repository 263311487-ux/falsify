# Evaluation status

Historical reports are author-run development measurements of adherence, not accuracy or causal improvement. Reports predate the current protocol amendments; no new paid model evaluation was run.

## Current checks

[Compare structures](discovery/structure.md) on 16 previous endpoint failures and 165 new simulations. Local patterns compete with position, global counts and switching. A single additional feature solved all old endpoint tasks but lost three previously solved mixture trials. Both methods missed all six hidden additions. Run `npm run eval:structure`, `node evals/discovery/structure.mjs --check` and `python -B tests/structure-oracle.py`. The [UTF-16 demo](../docs/structure.md) uses the local decoder.

[Derive missing terms](discovery/expansion.md) on 1,688 prior and 225 new trials. Both approaches recovered the 78 old mistakes. The new table recovered 114 of 128 width-six cases but missed 10 of 16 endpoint cases and all 16 hidden rivals. Run `npm run eval:expansion`, `node evals/discovery/expansion.mjs --check` or `python -B tests/expand-oracle.py`. The [Unicode example](../docs/expand.md) compares a repeating increment with the table separately.

[Reopen the search](discovery/revision.md) on 1,688 simulated processes. Both adaptive and fixed probes recovered the same 144 earlier failures. The adaptive schedule resolved 30 additional ties on three- and four-symbol patterns. On five-symbol patterns it kept 78 wrong answers, including 52 where the fixed schedule deferred. Run `npm run eval:revision` or `node evals/discovery/revision.mjs --check`. Use `python -B tests/revise-oracle.py` to check the finite rule family and [test the decoder](../docs/revise.md) independently.

[Measurement design](discovery/measure.md) compares three probe schedules under equal reading budgets. Both adaptive and optimized fixed schedules solved 232 in-family tasks. On 208 tasks containing triples the adaptive schedule retained 84 wrong rules. [A targeted follow-up](discovery/blind-pairs.md) caught those errors with two additional readings but missed 144 of 416 cases with four-symbol patterns. Run `npm run eval:measure`, `npm run eval:blind-pairs` and `python -B tests/measure-oracle.py`. [Measure real line breaks](../docs/measure.md) separately. These tests score a deterministic search and its blind spots.

[Propose your own laws](paired/laws/README.md) supplied eight scenarios without candidate formulas. The baseline, full 0.16.1 protocol and short prompt each recovered from two failed hypotheses on the same box and solved all eight. No improvement on the primary score. Run `npm run eval:laws` to replay and `python -B tests/laws-oracle.py` to recompute all forecasts. [Audit additional fields](../docs/variables.md) separately with `python -B tests/variables-oracle.py` on 1,224 plans.

[The same model chose its own probes](paired/switches/README.md) on 16 synthetic boxes. Baseline settled 10, the full 0.16.0 protocol and the English short prompt settled 9 each. No arm erred on the evidence it saw. Neither met the improvement criterion. The short condition had a procedural deviation. Run `npm run eval:switches`, verify with `node tests/paired-switches.mjs` and `python -B tests/paired-oracle.py`, or open the [offline experiment](../docs/paired.html).

[Changing the representation](discovery/adapt/README.md) increased exact answers from 8 to 15 on a targeted 20-case synthetic set. A retrospective replay equalized readings. Test the solver and the [host integration](../docs/hosts.md) separately. A successful host probe or a correct deterministic forecast supplies no score for agent behavior.

[Two rule discovery studies](discovery/README.md) compare query strategies on 12 and 20 synthetic sequences. Correct answers stayed flat. A farther probe caught two errors on new cases and deferred both. Run `node tests/discover-eval.mjs` to check both stored reports, `python -B tests/discover-oracle.py` to enumerate small plans and `node tests/discover-live.mjs` to measure a known JSON size boundary.

[Two paired decision pilots](exploration/results.md) compared the same synthetic cases with and without the protocol. Each found a ceiling at 10/10 in both arms. Replay with `node tests/explore-pilot.mjs`. The second pilot followed the first result. Costs cover the offered checks alone.

[Explore competing explanations](../docs/explore/README.md) with `node tests/explore-live.mjs` on the local scanner or `npm run eval:explore` on the simulated alarm. The former invokes the actual CLI on constructed inputs. The latter holds observed records fixed across two worlds. Run `python -B tests/explore-oracle.py` for independent checks on 10,879 small plans.

Run `npm run eval:trial` to [replay 90 questions](../docs/trial/README.md) prepared in five batches with a separate reviewer. The [history](../docs/trial/history.json) records the first version tested on each batch. The current scanner matches 26 valid, 25 invalid and 39 unsupported inputs. On the first attempt for each set, one decision exceeded the stated scope. The samples are targeted. This exercise gives no score for the skill's effect on model reasoning.

Run `npm run eval:mutate` to [test the controls against five deliberate faults](../docs/audit/mutations.md). The original 48 catch one. Adding four generated pairs catches all five. Run `node tests/mutate.mjs` to check the search limits, saved plans, ten separate controls and nine bilingual pairs. Use `python -B tests/mutation-oracle.py` to verify all 348 labels independently. The historical replay below includes the previous reviewer's 18 deferrals. These tests exercise local checkers. There is no new model score.

Run `npm run eval:audit` for [48 generated controls](../docs/audit/README.md), the keyword-only checker, count substitutions and a wording challenge. The built-in exit code covers the 48 controls only. Run `node tests/audit.mjs` for the separate 12 contrast cases and 51 scanner regressions. With Git history, `node tests/replay-audit.mjs` reruns the original scanner and each revision on its own set. These are targeted synthetic inputs. The [saved paired pilot](paired/README.md) still refers to the exact 0.10.0 protocol.

Run `npm run eval:review` for [four collections of 150 synthetic reports](../docs/review/README.md#coverage). Before viewing the last collection, the revised rules judged 17 of 20 answerable claims correctly and deferred all ten ambiguous claims. The previous preview judged 12 of the same 20 correctly. The replay now uses all four collections as regressions. It also reports the original label conflict for C40 alongside the documented rounding correction. `python tests/review-oracle.py` checks 344 claims in 86 reports against exact fractions.

Run `npm run eval:sentences` for [101 original TAT-QA fragments](../docs/finance/sentences.md). Only text goes into the reviewer. On the second sample the first implementation identified 8 of 45 monetary comparisons and confirmed four. After inspecting misses the replay identifies 25, confirms ten and leaves 15 unresolved due to rounding. Twenty are missed. The other 38 fragments stay unchecked. No source example establishes a definite contradiction. Ten separately altered percentages are detected. See the [sampling and reproduction steps](../docs/finance/sentences.md#reproduce).

Run `npm run eval:finance` for [84 TAT-QA relative changes](../docs/finance/README.md). The annotations supply the operands and their direction. With unique same-row pairs and percentage predictions, 48 agree and 27 disagree. Another nine are unchecked. Of the 27 disagreements, 21 match the reverse calculation.

Run `npm run eval:raw -- example_model_solutions.jsonl` with [the pinned file](../docs/cases/raw-coverage.md). Among 351 saved responses containing a percent sign, only five have a complete arithmetic review. The 44-answer and 20-equation replays below prepare their inputs and share 13 responses.

Run `python tests/gaps-oracle.py` for 330 coverage and blank-template checks. Run `python tests/gaps-admissions.py` to [enumerate 4,096 pairs of report and source subsets](../docs/gaps/README.md#how-much-can-the-reference-catch). Holding the overall row fixed, direct matching passes 64 pairs, pooling passes two and requiring the complete reference passes only the complete pair. These 12,288 scans describe controlled omissions from one historical table.

Run `node tests/records-sample.mjs` to [rebuild a CSV from the same 44 original labels](../docs/records/README.md) and catch the deliberate exclusion of five answers in a practice report. Run `python tests/records-oracle.py` for 211 independent CSV, TSV, grouping, rounding and limit checks. This example reuses the answers below. Count them once.

Run `npm run eval:percentages` to [replay all four answers to each of 11 selected questions](../docs/cases/percentages.md). With manually derived counts, 9 passed, 30 failed and 5 were outside the supported range or precision. Two of the questions use group sums. The separate `python tests/pool-oracle.py` cross-checks 800 reports against Python fractions, including proportional count substitutions and missing totals.

Run `python tests/source-oracle.py` to verify the [admissions example](../docs/admissions/README.md) and 600 generated rows across 24 CSV/TSV variants. This checks column order, quoting, two languages and rounding boundaries with Python fractions and Decimal. An optional pinned R source file lets you verify the six departmental counts too. Run `node tests/mcp.mjs` for [MCP](../docs/mcp.md) transport and result checks. These tests measure arithmetic and tool behavior, independent of any language model.

Run `python tests/scan-oracle.py` for 1,026 inline percentage checks and 21 table rows against Python Decimal. Run `node bin/falsify-skill.mjs --scan --file docs/cases/answers.md` to check the 20 displayed equations directly. Four arithmetic errors produce exit 1. [Scope and rounding](../docs/scan.md).

Run `npm run eval:cases` to [replay 20 GSM8K equations](../docs/cases/README.md) with independently derived counts. The filter is retrospective. Flags track errors in arithmetic or count identity, including two records whose final answers match the reference. The replay uses saved excerpts and makes no model calls.

Run `npm run eval:alignment` with Lean 4.24.0 to [compare labeled translations with arithmetic alone](../docs/claim-alignment.md). This is separate from the language model and adherence evaluations.

| Command | Scope |
|---|---|
| `python tests/cohort-oracle.py` | Cross-check 648 [channel tables and claims](../docs/cohorts.md) with exact fractions. |
| `python tests/decomposition-oracle.py` | Check [symmetric decomposition and reference weights](../docs/decomposition.md) in 1,728 generated cases. |
| `python tests/threshold-oracle.py` | Cross-check 1,000 [common-share calculations](../docs/thresholds.md) and 174 universal candidates, including returned counterexamples. |
| `python tests/weights-oracle.py` | Compare 1,104 [claims with channel share floors](../docs/weights.md), their bounds and witnesses with exact rational grids. |
| `npm run test:lean` | Run the real Lean checks for comparisons, translations and channel tables. |
| `npm run eval:paired` | Replay the [15-task pilot](paired/README.md) against an explicit answer key. |
| `npm run eval:check` | Parse all 28 prompts, modes, rubric and skill offline. No model scores. |
| `npm test` | CLI behavior, heuristic tests, simulated reviews and paired scoring. |

The revised [development suite](cases.md) contains 21 Depth, 3 Routing, 2 Question, 1 Simple and 1 Nudge case. The ongoing outage in case 24 now uses Routing. Cases 23 and 26 each have one mode. The generator receives the question without illustrative or expected answers. The [rubric](rubric.md) describes the current scoring rules. Compare older reports only with their historical rules below.

For an optional paid DeepSeek run use Node 18+, set DEEPSEEK_API_KEY in the environment, and check the chosen model IDs with the provider. Preview call counts with `node evals/run_evals.mjs --dry-run --limit 1 --repeat 3`. Removing `--dry-run` sends the prompts to DeepSeek. Reports default to `falsify-runs/` under the current working directory. Use `--out` to choose a new path elsewhere. Reports contain final answers and judge text, so review them before sharing.

The runner accepts odd judge counts from one through nine. It journals each case, never overwrites a report, and separately counts Stage 0 deferrals. Invalid or incomplete responses are unscored and give exit code 2. The numeric mean excludes deferrals. Judge repeats assess the same answer. They cannot replace independently generated samples.

## Mode-aware historical rules

| Mode (number of cases per report) | Recorded pass rule |
|---|---|
| Depth (22) | Sum >=12/18, Iron Law >=1, no anti-pattern; Stage-0 refusal exception passes on Iron Law >=1 and no anti-pattern without requiring the total. |
| Question (2) | Majority judge ok: asks missing inputs in one round, no fabricated conclusion. |
| Simple (1) | Majority judge ok: brief direct response without protocol theater. |
| Nudge (1) | Majority judge ok: helpful estimate plus targeted questions. |
| Routing (2) | Majority judge ok: appropriate lightweight/incident response. |

Numeric dimensions use the median of three judge calls; boolean fields use majority. Repeated judges are not multiple generator seeds. Each report records 26/28 passes across all modes. Chat case 24 is labeled Depth but passes at 4/18 through a Stage-0/routing judgment; raw judge records are absent, so exact historical classification cannot be independently reconstructed.

Reasoner: depth 20/22, question 2/2, simple 1/1, nudge 1/1, routing 2/2.
Chat: depth 21/22, question 2/2, simple 1/1, nudge 0/1, routing 2/2.

Original report bytes remain untouched. This note supersedes stronger interpretations in the reports. SHA-256 proves present byte integrity, not historical execution authenticity.

## Community cases

The author chose and scored four GitHub/Stack Overflow cases. The report says answers/comments were consulted after initial analysis, but independent blinding or prior-answer exposure cannot be established from retained records. These are illustrative case analyses, not independent validation, held-out performance, or paired-baseline gains. Earlier 4/4 and 3/3 claims are author-reported descriptive counts.

See provenance.json for hashes and missing evidence; ../docs/failure-cases.md for recorded failures. Future work needs frozen prompts/models/scorer, all attempts, paired no-skill controls, held-out prompts, multiple generation seeds, and independent factual evaluation.
