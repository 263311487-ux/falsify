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

The CLI still uses keywords rather than semantic understanding. It has no automatic Question-mode classifier, cannot reliably understand negation or every high-stakes phrase, and its legacy fiveStages/missingCount fields are prompts awaiting external review, not measured reasoning quality.

## CLI adversarial testing observations (2026-12-01)

The CLI was tested against adversarial and edge-case inputs to identify crashes, misleading output, or routing failures. The release gate (same date) found and fixed two defects, listed below as fixed. Observed behavior:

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

**Known limitation not fixed:** The CLI uses keyword heuristics and cannot semantically understand whether a claim is already in falsifiable form. A claim like "If H holds, then O should be observed; reject H if not-O occurs" is already a proper hypothesis but still reports "5/5 missing" because the keywords for completed stages are absent. This is documented here rather than "fixed" because fixing it would require semantic understanding (LLM-based detection), which contradicts the design goal of a zero-key deterministic coach.

Two CLI defects (empty-string hang, ANSI red-flag miss) were found and fixed; the table above says which. The remaining limitations are keyword-heuristic limits, not bugs.
**Windows test harness:** `npm test` reports `FAIL symlinked skill directory is not written through: EPERM` where symlink creation is blocked. `npm run test:package` now gets past the original `spawnSync npm ENOENT` and fails at the packaged regression run with that same EPERM.
