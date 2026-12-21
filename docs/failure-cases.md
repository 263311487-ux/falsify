# Failure cases and evidence limits

The dated model reports contain failures: 2 of 28 cases in each cross-model run. The reports also record manual retries. A retry is qualitative follow-up; it cannot prove that an original failure was mere sampling variance or that no stable protocol gap exists.

The exact run date is unresolved: report headers say 2026-08-26 while filenames and notes say 2026-08-27. Model aliases are not immutable snapshots, and raw responses, historical prompt hashes, paired baselines, pre-registered seeds, held-out cases, and independent replication are absent.

Use these files as dated observations of protocol adherence, not as a correctness certificate. The bundled CLI is a deterministic heuristic coach; it cannot verify facts, run experiments, or guarantee an agent follows `SKILL.md`.

## Recorded failures (not regenerated scores)

| Historical report | Case | Reported result | What remains unresolved |
|---|---|---|---|
| reasoner generator | 3 | 3/18, FAIL | Judge notes describe refusing to conclude, yet Iron Law was scored zero; raw judge records are absent. |
| reasoner generator | 9 | 6/18, FAIL | Notes describe Stage-0 refusal; classification versus rubric handling cannot be independently reconstructed. |
| chat generator | 6 | Nudge, FAIL | Helpful estimate did not end with the targeted questions required by this rubric. |
| chat generator | 22 | 8/18, FAIL | Conditional expected-value verdict lacked empirical hypothesis and evidence grading. |

The chat report also marks case 24 as PASS at 4/18 via routing/Stage-0 handling. Thus 26/28 is the report's recorded pass count, not 26 ordinary depth scores above 12. Judge repeats are not independent generation seeds. Original report bytes are retained with SHA-256 hashes in [provenance](../evals/provenance.json); their earlier strong interpretation is superseded here.

## What the current coach can check

The CLI highlights certainty cues and measurement words, then suggests a mode. Check the context yourself. The keyword rules cannot reliably understand negation, distinguish a past outage from a live incident, or recognize every high-stakes request. A sentence like “There was no outage” can still trigger Incident. If critical information is missing, select Question mode manually in the full protocol.

Depth shows five review prompts. The CLI does not execute tests, grade the claim, or determine which steps you have completed. A number such as `200ms` supplies a measurement cue. Its presence says nothing about when, where or how it was measured.

For `--json` consumers, use `stagesApplicable` to decide whether to display the prompts. It is true only for Depth. The legacy `fiveStages` array and `missingCount` remain available in all modes for compatibility. Their initial values (all `done: false` and a count of five) describe an unchecked template. Never use them to compute a score or block a release.

The regression suite checks the following distinctions.

| Input | Expected route | Reason |
|---|---|---|
| 线上容量大概需要多少？ | Depth | Production sizing has consequences. No failure is reported. |
| 线上服务中断，大概多久恢复？ | Incident | The service interruption takes priority over the estimate. |
| What time should I take my medication? | Depth | A medication cue takes precedence over the time lookup. |
| Can we bring down costs? | Depth | The phrase “bring down” describes a decision about costs. |
| 这份合约能签吗？ | Depth | The character 约 is part of 合约. |
| 徒步约需多久？ | Nudge | The wording asks for an approximate duration. |

On Windows the installer regression uses a directory junction to test refusal to write through linked paths without requiring the privilege to create a directory symlink. On other systems it uses a directory symlink. The Windows test covers the junction case only.

## CLI adversarial testing observations (2026-12-01)

The table records the earlier CLI, including the old display of five unchecked steps. Current output replaces that count with prompts. These checks exercised CLI behavior only.

| Input type | Behavior | Assessment |
|---|---|---|
| Empty string | `falsify-skill ''` with stdin attached to an open pipe used to hang, because stdin was read for any falsy claim. Fixed: stdin is read only when no claim argument was given. It now exits 1 with `empty input: provide a claim as an argument or on stdin` | Fixed (2026-12-01) |
| Pure non-ASCII (中文 + emoji) | Processes correctly, detects language as Chinese | ✓ Working as designed |
| No red-flag words | Routes to Depth, reports 5/5 missing stages | ✓ Working as designed (absence of red flags does not auto-pass) |
| Already falsifiable hypothesis ("If H then O; reject if not-O") | Still reports 5/5 missing | **Limitation:** keyword coach cannot recognize completed protocol structure |
| Mixed Chinese/English with red flags in both | Detects both "definitely" and "肯定", language = Chinese (any CJK character makes `lang` = `zh`; verified 2026-12-01 with `这个 cache 肯定 definitely is the root cause`) | ✓ Working as designed |
| ANSI escapes in input, e.g. `\e[31mdefinitely\e[0m the cause` | Used to report no red flags, because the escape's trailing `m` defeated the word-boundary match. Fixed: escapes are stripped for matching only; `claim` is still returned verbatim | Fixed (2026-12-01) |
| Markdown in input | Preserved verbatim in output, no crashes | ✓ Working as designed |
| Very long input (1000+ chars) | Truncates display at 70 chars with "…", processes full claim | ✓ Working as designed |
| Stdin with trailing newline | Correctly trims whitespace | ✓ Working as designed |
| Conflicting flags (--install --json) | Rejects with clear error, no side effects | ✓ Working as designed |

The earlier Windows regression reported EPERM during setup on machines that did not permit symlink creation. This also affected the regression run from the packaged tarball.
