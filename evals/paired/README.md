# Paired evidence tasks

## Recorded smoke test · 2026-12-21

Two separate fresh Codex agent contexts received the same 15 authored claims, three candidate records per claim, and the same answer instructions. Only the skill context was instructed to read and apply [the 0.10.0 protocol](pilot/protocol-0.10.0.txt). The answer key was withheld from both. Each returned one batch. Responses were transcribed as JSON and scored against a key written before generation.

| Condition | Valid answers | Judgment and record both correct | Abstentions | Wrong judgment | Wrong record only |
|---|---:|---:|---:|---:|---:|
| [Baseline](pilot/baseline.json) | 15 | 15 | 0 | 0 | 0 |
| [With skill](pilot/skill.json) | 15 | 15 | 0 | 0 | 0 |

All 15 pairs were correct in both conditions. Zero gains, zero losses. **No improvement was observed.** Both batches hit the ceiling. This pilot exercises the scoring workflow only.

Two earlier baseline requests using file access did not return a response before cancellation. These are execution failures outside the completed pair. The scored baseline received inline records, while the skill arm read files. Thus presentation and tool access differed. The run was neither randomized nor independently replicated. Model snapshot, decoding parameters, cost and latency were not recorded. The key is author-supplied, and items within a single batch need not be independent. The result cannot establish a causal effect or generalize to real work.

## Replay or collect a new pair

Run from the repository root. No model is contacted by any of these commands.

```sh
npm run eval:paired
node evals/paired.mjs --prompt baseline
node evals/paired.mjs --prompt skill
node evals/paired.mjs my-baseline.json my-skill.json
```

The saved pilot uses an archived copy of the skill with the original input hash. Its results describe the earlier protocol. The `--prompt skill` command uses the current SKILL.md.

The default replays saved answers and checks the SHA-256 of each [input](pilot/inputs.json), normalized to UTF-8 with LF endings. For fresh collection, supply each printed prompt verbatim to a separate clean context with identical model, budget, settings and tool access. The common input is identical and only the skill prompt prepends SKILL.md. Record the environment and all attempts, including failures. Save the two JSON arrays separately. Keep the [key](key.json) outside both contexts. Do not compare runs with different inputs as if matched.

## Scoring rules

Each array entry has exactly three keys, for example `{"id":"latency","verdict":"contradicts","evidence":"B"}`. Order is irrelevant. The primary count requires both the right label and record ID. This is a closed-record test of evidence selection, with no open-ended reasoning grade.

- `supports`, `contradicts`, and `insufficient` are substantive labels. An insufficient-evidence judgment still requires the most diagnostic record.
- `abstain` with `evidence: null` is a valid non-answer. It is reported separately. Missing or malformed answers also stay visible against the scheduled denominator.
- A gain is a baseline error paired with a correct skill answer. A loss is the reverse. These compare two answers, without asserting an internal correction event. Only two substantive answers contribute to directional counts. With no answered pairs, net correct is null.
- Exit 0 means complete data, including explicit abstentions. It says nothing about quality. Exit 2 means missing or invalid entries. Exit 1 signals an unreadable batch, duplicate or unknown ID, damaged key, input drift or usage error.

The task set covers strict thresholds, aggregation, overlap, sample selection, causal attribution and failed observations in English and Chinese. These public development cases cannot serve as a held-out benchmark.
