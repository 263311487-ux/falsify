# falsify

**Falsify before you believe.** Help a finite intelligence keep extending what it can know. Give your agent [one Markdown skill](SKILL.md) to find competing explanations, choose the next observation and withdraw conclusions when their evidence fails.

[简体中文](README.zh-CN.md) · [Install the skill](#install-the-skill) · [Report checks](docs/report.md) · [Research](docs/research.md) · [Evaluations](evals/README.md) · [Changelog](CHANGELOG.md)

**[Download the 0.22.0 preview](https://codeload.github.com/263311487-ux/falsify/zip/refs/heads/feature/evidence-gaps)** for the offline labs, paired experiment, audits, report checks and MCP. The default branch and npm 0.9.2 offer the coach.

## Choose your AI

[Save the offline setup guide](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/hosts.html) as `hosts.html` and open it. Choose **English**. Pick your client to copy a short prompt, preview where the full skill will go or generate an MCP entry.

- **ChatGPT, Claude, Gemini or DeepSeek** — choose **Chat only**. Paste the prompt and add a claim. No local tools are required.
- **Agents** — [download the Markdown-only skill ZIP](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/assets/falsify-skill.zip) for clients accepting a skill folder, or [choose one installation target](docs/hosts.md#profiles). Codex and Hermes passed local skill discovery on Windows. The guide distinguishes documentation-based, legacy and portable setups.
- **Local tools** — `node bin/falsify-skill.mjs --probe` exercises six tools with example data. It does not test a client's decision to invoke them.

## Can one short test rule out a convincing explanation?

[Save the structure lab](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/structure.html) as `structure.html`, open it offline and choose **English**. Two rules agree on all 26 earlier readings. On just four letters, **ABAA**, they predict **3** and **4**. Take the reading, inspect both models and check the survivor on 4,096 new inputs.

Run `node bin/falsify-skill.mjs --measure utf16` to see how a decoder handles the start of a byte stream and changes in alignment. [Use your own traces](docs/structure.md) with the CLI or MCP.

[The comparison](evals/discovery/structure.md) recovered all 16 earlier endpoint cases. On 165 new simulations the structure search solved 151, missed six and deferred eight. The tested vocabulary includes the target mechanisms. It lost three correct answers on mixtures.

## What if the right rule is missing?

[Save the new lab](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/expand.html) as `expand.html` and open it offline. Choose **English**. An old rule predicts 7 but the instrument reads 6. Trim the input to find the missing interaction. Try **Blind spot** to see why even 2,047 correct forecasts can leave a decisive counterexample.

Run `node bin/falsify-skill.mjs --measure segments` to [test a real Unicode segmenter](docs/expand.md). On eight regional indicators the learned window counts predict five clusters. A repeating change predicts four. Node returns four. Agents can [replay their own tests](docs/mcp.md#expand-a-model) via `design_measurement`.

[1,913 simulated trials](evals/discovery/expansion.md) include all 78 previous errors. Both methods repaired them. The new method solved 114 of 128 six-symbol tasks but made five extra mistakes on rules involving both ends of a trace.

## Can a wrong rule pass two more tests?

[Save the revision lab](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/revise.html) as `revise.html` and open it offline. Choose **English**. Watch the search reopen a settled question, test longer patterns and forecast 512 new inputs before revealing their results. In the deliberately constructed fourth case, a rule passes both retests and misses 111 forecasts.

[Replaying 1,688 simulated processes](evals/discovery/revision.md) recovered all 144 previous errors with both adaptive and fixed tests. On 832 tasks outside the wider search, adaptive testing was still wrong 78 times and deferred 754 times. No model was scored.

Try `node bin/falsify-skill.mjs --measure decode` for [live measurements](docs/revise.md) of Node's URL decoder. Agents can reopen a two-symbol experiment with [`design_measurement`](docs/mcp.md#revise-the-measurement).

## Can a test miss the very thing that matters?

[Save the measurement lab](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/measure.html) as `measure.html`, open it offline and choose **English**. The browser sees one carriage return and one line feed in each input. Why does one give a single break and the other two? Reveal the order, then watch the search propose a rule and find the input that breaks it. Try a reader that drops carriage returns.

Run `node bin/falsify-skill.mjs --measure breaks` or use [your own event traces](docs/measure.md) with `design_measurement`. The search builds sums of symbol and adjacent-pair counts. A matched test can challenge the whole representation.

In a [controlled comparison](evals/discovery/measure.md), adaptive and optimized fixed probes both solved 232 in-family cases. When the true rules counted triples, the adaptive search kept **84 wrong answers** after a successful retest. [Two extra measurements](evals/discovery/blind-pairs.md) turned all 84 into deferrals. This repair targeted a known failure and still missed 144 of 416 cases with four-symbol patterns.

## What if both forecasts fail?

[Save the law lab](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/laws.html) as `laws.html`, open it offline and choose **English**. In M03 both formulas match five print jobs. For one card with eight colors they predict **19 and 31 seconds**. The simulated machine takes **13**. Switch to C and check the revised rule on 80 previously unseen inputs.

[Three fresh sessions](evals/paired/laws/README.md) proposed their own formulas and probes. All three solved all eight simulations. Neither the 0.16.1 skill nor the short prompt improved the final result.

Two records with identical inputs and different exact outputs can rule out **every** deterministic formula using just those inputs. Run `node bin/falsify-skill.mjs --variables bytes` to measure real JSON strings. [Find missing fields](docs/variables.md) with the CLI or `audit_variables` over MCP.

## Does the same AI make better decisions?

[Save the paired experiment](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/paired.html) as `paired.html` and open it offline. Choose **English**. In B13, change the rule from CDe to AeF. Watch which test can settle the question. **Run your own** lets you compare prompts in separate conversations with the same model.

In [one recorded batch](evals/paired/switches/README.md), three Codex sessions each used 11 checks on 16 simulated devices. The baseline settled 10 targets, the full 0.16.0 protocol and short prompt settled 9 each. **Neither improved the score.** Every remaining deferral was justified. The probes differed, and changing a compatible hidden rule can reverse the difference. See the study for limits and a deviation in the short condition.

## 1, 2, 4, 8, 16. What would change your mind about 32?

Doubling gives **32**. The maximum number of regions cut by chords between points on a circle gives **31**. Both fit the first five terms.

[Save the sequence lab](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/discover.html) as `discover.html`, open it offline and choose **English**. Try **Outside 33**. Both predictions fail. Expand the search. A new rule predicts **69** next, with zero fresh tests. Try 69, then withdraw the source for 33.

![The offline lab compares two forecasts before revealing a simulated observation](assets/discover-en.png)

Open **Live experiment** below the log to measure JSON arrays in your browser. The first rule fits nine readings, then fails as the first two-digit ID appears. The solver fits two rules for the increment. They agree through 99. At 100, one predicts 292 bytes and the other 293. Measure which one survives.

[Try your own data](docs/discover/README.md) · [Connect an agent](docs/mcp.md#discover-rules) · [Why finite data leave alternatives](docs/discover/lean.md)

**Did better test selection help?** On the first 12 synthetic problems, ranking picked the same observations as taking the earliest. On [20 new problems](evals/discovery/README.md), an optional farther retest turned two wrong answers into deferrals. Both strategies solved the same six.

**What if no rule fits?** Try [changing the representation](evals/discovery/adapt/README.md). On a separate set of 20 synthetic sequences, looking at changes and rounded ratios increased exact answers from 8 to 15. Both strategies made zero wrong predictions and the new one deferred five. The cases targeted these patterns.

## Both alarms passed 3/3 checks. One missed an overheat.

The display reads 79°C. The alarm is silent. If the sensor is accurate, the equipment is below the 80°C threshold. If it reads two degrees low, the actual temperature is 81°C. Both worlds produce the same log.

[Save the exploration lab](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/explore.html) as `explore.html`, open it offline and choose **English**. Reread the sensor, then try an independent probe. Choose **Outside both**. The probe establishes that the threshold was crossed even though **both explanations failed**. Withdraw the probe and watch both judgments reopen.

![Two identical displays, rival predictions and a choice of tests in the offline lab](assets/explore-en.png)

[Design your own experiment](docs/explore/README.md) · [Use the agent tool](docs/mcp.md#compare-hypotheses) · [Inspect the Lean proof](docs/explore/lean.md)

### Can falsify choose a useful test of itself?

Run `node tests/explore-live.mjs` in the unzipped preview with Node.js 16+. The local checker limits input length. Plain ASCII cannot tell whether it counts bytes, UTF-16 units or Unicode code points. The planner selects an emoji and then a Han character. Real CLI runs leave only UTF-8 bytes. A different input passes at 65,536 bytes and exceeds the limit at 65,537. This demonstrates a known specification.

[Two earlier paired trials](evals/exploration/results.md) found no gain. Each arm scored 10/10 in each trial. The baseline had no room to improve.

### Can the percentage scanner catch an unbound fact in prose?

Run `node bin/falsify-skill.mjs --self-audit --file docs/audit/self-audit-1200-999.json`. The frozen control says 1,200 signups and reports 8%, with evidence of 1,200/15,000. The mutation changes the prose count to 999 while leaving the rate and source unchanged. The scanner still passes, so self-audit returns **fail**, records one missed mutation and opens the `unbound-body-count` blind spot. This is a specific regression case, not evidence of general coverage.

## Would you trust a check that saw the answers?

[Save the 12-question trial](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/trial.html) as `trial.html` and open it offline. Choose **English**, then **Accept**, **Reject** or **Defer**. Compare your call with the author, a separate reviewer and two versions of falsify. The original questions use both languages.

![Choose your verdict before seeing the reference or either checker result.](assets/trial-en.png)

**Seven times, the old checker gave an answer when it should have deferred.** On 90 targeted cases, the first revision still missed a square root. We kept that failure. The current replay matches all 90 references, including 39 deferrals. These are now public regression cases.

Run `node bin/falsify-skill.mjs --trial` from the unzipped preview. [Inspect first attempts, run your own questions or score simulated alarm readings](docs/trial/README.md).

## All 48 tests passed. Would they catch a broken checker?

**Only one of five deliberate faults showed up.** Falsify tried each faulty rule separately, then searched for pairs of claims where it would give a wrong answer. Eight new tests exposed the other four faults.

[Save the offline experiment](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/audit.html) as `audit.html`, open it and choose **English**. Move the slider to **0** to replay the original tests. At **8**, look at the drop from **41 to 33**. The decrease rounds to 20%, but it is short of an exact fifth. At **27**, two different fractions look identical to a floating-point comparison.

![The original tests expose one fault. Four new pairs expose the other four. Select any fault to inspect the example.](assets/mutate-en.png)

Run from the unzipped directory with Node.js 16+. No dependencies, uploads or API key.

```sh
node bin/falsify-skill.mjs --mutate
```

The five faults are synthetic. The exercise also led to a fix for a real blind spot. The previous reviewer could flag a false rate claim written as “fell by 20%” but deferred “fell by a fifth”. Both now fail on the same data. [Replay the bilingual examples and inspect the limits](docs/audit/mutations.md).

### Could a checker pass without doing any math?

**Yes. Our first 27 controls let it through.** A program that looked for clues like `=` and “failure rate” got every verdict right. We kept the program and changed the test. Across 48 controls the shortcut misses 9 errors and rejects 12 valid claims.

Try **Swap counts** on the same page. Change **8/100** to **16/200**. The rate stays at 8%. Only the check against the original log catches the substitution. A second file copied from the report repeats the error.

Run `node bin/falsify-skill.mjs --audit` to replay the false hypotheses, altered data and faulty inferences alongside valid and ambiguous controls. These tests cannot tell you the probability that a theory is true.

[Design a test or replay the failures](docs/audit/README.md) · [Record a hypothesis, prediction, counterexample, test, controls, revision and retest](templates/thinking-ledger.md)

## Did the refund rate really fall by 20%?

> Last week, we processed 1,000 orders and issued 10 refunds. This week, we processed 800 orders and issued 8 refunds. The refund rate fell by 20%. This proves product quality improved.

**Refunds fell by 20%. The rate stayed at 1%.** The two counts alone cannot establish why customers asked for refunds.

[Save the offline reviewer](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/review.html) as `review.html`, open it and select **English**. Select any line number to highlight the words used in the calculation. Choose **My report** to paste your own text. No installation, upload or API key.

![The reviewer traces the two refund rates to the text and separates the arithmetic error from the unsupported conclusion.](assets/review-en.png)

Try the same example with Node.js 16+ from this checkout. It exits 2 because the inference is unchecked. The arithmetic error remains visible.

```sh
node bin/falsify-skill.mjs --review --file docs/review/refunds-en.txt
```

Try **Failures** to see how requests can fall 50% and failures 25% while the failure rate rises from 2% to 3%. The reviewer supports selected Chinese and English wording for orders, requests and visitors.

In the [latest blind test](docs/review/README.md#coverage), it correctly judged 17 of 20 answerable claims, up from 12 on the same texts. It missed one error and two correct claims. All 10 ambiguous claims were deferred. The reports were synthetic. Check the highlighted text before using the result.

## Why does a report say 15.2% when you get 16.7%?

Choose **Financials** in the same offline reviewer. Net sales went from $1.2 billion to $1.4 billion. Those rounded figures give **16.7%**. The more precise figures from the table confirm **15.2%**. Try editing either amount or paste your own annual comparison. [See the original text, limits and first-run results](docs/finance/sentences.md).

## Were half the orders refunded?

The report says **50%**. The order export has five rows. Only two orders were refunded, so the rate is **40%**.

[Save the offline editor](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/scan.html) as `scan.html` and open it locally. Choose **English**. Select lines **3** and **5** to inspect the two refunds, then choose **Fix sample**. No installation, upload or API key.

![Five orders, two refunds. Select either highlighted source line to check the reported rate.](assets/scan-en.png)

To try the CLI, unzip the preview and run these commands in the project directory with Node.js 16+. The first prints `0.22.0`. The second checks the corrected rate against all five orders and exits 0. No package installation is needed.

```sh
node bin/falsify-skill.mjs --version
node bin/falsify-skill.mjs --scan "Refund rate: 40%" --evidence docs/records/orders.csv --records --id ID --outcome refunded
```

Now check the original report. The 50% claim fails and the command exits 1.

```sh
node bin/falsify-skill.mjs --scan --file docs/records/refunds.md --evidence docs/records/orders.csv --records --id ID --outcome refunded
```

```text
Line 1 · Refund rate · FAIL · 50% · 2/5 → 40%
  Source lines (5) 2, 3, 4, 5, 6 · Positive lines (2) 3, 5
```

Try `Refund rate: 4/10 (40%)`. The arithmetic checks out. The report still fails because it doubled the sample size. A duplicate order ID or an unknown outcome stops the check and identifies the affected lines. [Use your own CSV or TSV](docs/records/README.md).

### Did tax fees rise by 154.55%?

The table shows **28,000 in 2018** and **11,000 in 2019**. Fees fell **60.71%**. The example prediction matches only when you swap the years. [Open the offline calculator](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/change.html) by saving it as `change.html`. Choose **English → Swap periods** to see how the wrong base changes the result.

```sh
node bin/falsify-skill.mjs --change "28,000 -> 11,000 = 154.55%"
```

This exits 1. In a [replay of 84 annotated TAT-QA examples](docs/finance/README.md), 75 could be checked and 27 disagreed. **21 of those 27** matched the reverse calculation. The tool flags that pattern. A reviewer still needs to confirm the dates and units.

### What if the report and export both omit refunds?

Choose **English → Missing metric → Check current files only** in the offline editor. All three rates in the [draft](docs/gaps/draft.md) match the [export](docs/gaps/extract.csv). Choose **Compare with last week**. [Line 5 of the previous report](docs/gaps/previous.md) reveals that both files dropped refunds. Choose **Complete with sample data** to see this week's rate of **1/20 (5%)**. Last week's rate was 9%.

Run this from the repository root to see the omission and exit code 2. The `--require-evidence` flag requires a separate source even when the report includes counts.

```sh
node bin/falsify-skill.mjs --scan --require-evidence --file docs/gaps/draft.md --evidence docs/gaps/extract.csv --baseline docs/gaps/previous.md
```

[Try the revision, explore missing counts and check 4,096 report/export pairs](docs/gaps/README.md).

### Two reports you can reproduce

- **Which answers count?** An example draft drops five of 44 saved answers with known labels, inflating the rate from 20.5% to 23.1%. [Trace all 44 records to OpenAI’s source](docs/records/README.md#why-keep-all-44-answers).
- **Can a report and spreadsheet agree and both be wrong?** A simulated export agrees with a draft but misses 30 admissions. [Recompute the total from six UC Berkeley departments](docs/admissions/README.md).

[Replay 44 saved model answers](docs/cases/percentages.md) · [Connect an agent over MCP](docs/mcp.md) · [Copy a review prompt](templates/report-review.md) · [Check your own report](docs/scan.md)

## Can it check an answer as written?

Try `node bin/falsify-skill.mjs --scan "4 cars / 20 cars * 100% = 25%"`. It reports **20%**. This expression comes directly from a saved model response. Of [351 GSM8K responses containing a percent sign](docs/cases/raw-coverage.md), only **5** had every percentage checked. The separate 44-answer replay supplies hand-derived counts and adds a percent sign to each final number.

## What if the arithmetic is correct?

A [real model answer](docs/cases/records.json) gives **15/150 = 10%**. There are 15 light blue spools and 45 dark blue ones. The correct share is **60/150 = 40%**. [Try both answers](docs/case-lab.html) or [replay 20 equations from OpenAI's GSM8K examples](docs/cases/README.md).

## “Failures fell from 10 to 8. The failure rate improved.”

Requests also fell from 1,000 to 800. **Both rates are 1%.** Catch the error before publishing.

```sh
node bin/falsify-skill.mjs --check "8/800 < 10/1000"
```

```text
Line 1 · FAIL · 8/800 < 10/1000  Actual · 8/800 = 10/1000
```

Change `<` to `=` and it passes. No key, model or Lean installation required.

| What you want | Start here |
|---|---|
| Edit marked comparisons | [Download the offline editor](https://github.com/263311487-ux/falsify/raw/refs/heads/feature/evidence-gaps/docs/report-demo.html), open it locally and select English. |
| Check a report before merging | [Download this branch](https://github.com/263311487-ux/falsify/archive/refs/heads/feature/evidence-gaps.zip), extract it and run the command above with Node.js 16+. [Mark comparisons in Markdown](docs/report.md) for CI. |
| Challenge an explanation | Give your agent [SKILL.md](SKILL.md) and ask “What single observation would change this diagnosis?” |
| Verify a proof | Add `--lean --json` to `--check` with [Lean 4.24.0](docs/lean.md). |

The scanner checks recognized percentages. The separate `--check` command handles marked comparisons. Reviewers still need to check the words, missing claims and data sources.

## Install the skill

To preview a single installation, run `node bin/falsify-skill.mjs --host codex --project "/path/to/project"` from this checkout. Replace the path and host ID. Add `--install` to write, then replace that flag with `--check` to compare the files. See [host setup](docs/hosts.md).

For the older two-client setup, run `node bin/falsify-skill.mjs --install`. Keep the checkout for CLI use. The installer copies the skill, references and templates to both `~/.codex/skills/falsify/` and `~/.claude/skills/falsify/`. Existing destinations and symlinked parents cause preflight to stop. For manual setup, copy [SKILL.md](SKILL.md) into its skill directory manually. The [worksheet](templates/thinking-ledger.md) and [reference cards](references/mental-models.md) are optional.

For the default GitHub branch use `npx skills add 263311487-ux/falsify`. Then try “Challenge my thinking. What result would change this recommendation?”

## What would rule out a cache bug?

"The cache is definitely serving the old price." Try the same item, region and snapshot through two routes. Verify that the second route really bypasses the cache.

| Observation | What to do |
|---|---|
| Only the cached path returns the old price | Retain the cache hypothesis and check invalidation. |
| Both paths return the old price | Revise the claim that this cache alone explains the result. Check the upstream snapshot. |
| The bypass times out | Defer. The comparison never completed. |

This worked example illustrates the protocol. No test was run on your service.

<details>
<summary>Optional coach for free-form claims</summary>


Node.js 16+ runs the offline tools without dependencies. From a checkout of this version, run

```sh
node bin/falsify-skill.mjs "The API definitely responds in 200ms"
```

```text
falsify — falsification coach
No verdict without a falsifiable hypothesis.
────────────────────────────────────────────────
Depth（深度） · Check the evidence first. If key inputs are missing, ask for them together.

Claim · The API definitely responds in 200ms
Certainty cues · definitely
Measurement cues · ms

Five checks
1. Facts · Which claims have records? Which are assumptions or hearsay?
2. Prediction · What should happen under which conditions? Set a rejection rule first.
3. Challenge · What is the strongest alternative? Which observation would distinguish it? Could the same record call for a different action?
4. Verification · Record the test or source and result. Can it catch a known error and preserve a valid control?
5. Decision · Keep, revise or defer the claim. Preserve failures and retest with fresh evidence.

Tests not run. This coach provides prompts only. It has not checked facts or assigned a score.
```

The coach recognizes words and suggests checks. It has no model and does not execute your test. The [web demo](https://263311487-ux.github.io/falsify/) and `npx falsify-skill@latest` can lag this branch.

| Command | Use |
|---|---|
| `node bin/falsify-skill.mjs --demo` | Built-in examples |
| `node bin/falsify-skill.mjs --json "production outage"` | Machine-readable hints |
| `echo "A rough estimate for a hobby project" \| node bin/falsify-skill.mjs` | Standard input |
| `node bin/falsify-skill.mjs --help` | Flags and usage |

In JSON, check `stagesApplicable` before showing the checklist. The legacy fields `fiveStages` and `missingCount` are unfilled placeholders, never a quality score. Keyword matching can miss context, negation and urgency. The agent decides when clarification is necessary.

</details>

## Optional Lean 4 check

Did fewer failures imply a lower failure rate? With Lean 4.24.0 available, run

```sh
node bin/falsify-skill.mjs --lean "8/800 is lower than 10/1000"
node bin/falsify-skill.mjs --lean "fewer events imply a lower rate"
```

With standalone `--lean`, both proved and refuted results exit 0. For CI, use `--check` to fail on a false comparison. Both rates in the first example are 1%. The second command searches for a counterexample and checks it with Lean. Add `--json` to inspect the generated proof. Missing tools, invalid totals and unsupported claims defer the verdict. [Supported inputs and limits](docs/lean.md) · [Check the proofs](docs/ObservedRates.lean)

### Did the translation preserve the claim?

```sh
node bin/falsify-skill.mjs --lean --against "Group A failure rate was 8/800. Group B failure rate was 10/1000. Group A failure rate was lower than group B." "failure(A:8/800) < failure(B:10/1000)"
```

The fields match, but the stated inequality is false. Change `<` to `<=` and the arithmetic becomes true while the translation changes meaning. The checker will stop before calling Lean. See [bilingual templates, examples and the 30-case comparison](docs/claim-alignment.md).

### Can every channel improve while the total falls?

Search goes from 90% to 100% and Feed from 10% to 20%. As Feed grows from 10% to 90% of traffic, the overall rate **drops from 82% to 28%**.

```sh
node bin/falsify-skill.mjs --lean "Higher conversion in every channel implies higher overall conversion."
node bin/falsify-skill.mjs --lean "With two channels and unchanged traffic shares, higher conversion in both implies higher overall conversion."
```

The first command finds a counterexample with just 11 observations per version. The second proves the claim under fixed traffic shares. [Check raw counts for 2–6 channels](docs/cohorts.md) or open the [offline Chinese demo](docs/cohort-demo.html) from a checkout.

The observed drop splits into **+10 percentage points within channels and −64 from the traffic mix** under the [symmetric decomposition](docs/decomposition.md). Try the 10-person example in the demo to see why the choice of reference shares can reverse a comparison.

### Where does the comparison flip?

Search improves from 1/4 to 3/4 while Feed falls from 2/4 to 1/4. The new version wins at a common Search share of 34% and loses at 33%. The [exact threshold](docs/thresholds.md) is **1/3**, where both versions convert 5/12. Try a claim over every common mix.

```sh
node bin/falsify-skill.mjs --lean "Search: old 1/4, new 3/4. Feed: old 2/4, new 1/4. At every common traffic mix, overall conversion was higher in the new version."
```

### Does a minimum share guarantee improvement?

In the [three-channel experiment](docs/mix-lab.html), Search gains 40 percentage points, Feed gains 10 and Ads loses 10. With a 10% floor, assigning 80% to Ads gives **54% → 51%**. Raise the floor to 20% and the smallest gain is **4 percentage points**. [Check all allowed mixes for 2–6 channels](docs/weights.md) with Lean or open the HTML file locally to change the counts.

## What changes in an answer?

These examples describe intended behavior. They are illustrations, separate from the recorded evaluations.

| Question | Before | With the protocol |
|---|---|---|
| "The alarm passed every test. Are we safe?" | Trust the score | Check whether the reference shares the sensor’s error. |
| "Should we add Redis?" | "Redis is a great fit." | Measure the bottleneck first. Compare against the existing store under the actual workload. |
| "Is it five times faster?" | Accept the headline | Check denominators, cache state and run conditions before generalizing. |
| "The service is down. How long?" | Start a long diagnosis | Assess a reversible mitigation, rollback and next observation. |

Simple questions get direct answers. A low-risk estimate states assumptions. Ask for material missing inputs together. For consequential judgments, use five stages — facts, prediction, counterexample, observation and decision. Keep, revise or defer based on what was actually observed.

## Evidence and limits

```sh
npm test
npm run eval:check
npm run eval:paired
npm run test:package
```

- [Paired evidence tasks](evals/paired/README.md) score the judgment **and** the selected record. Replay saved responses offline or supply your own two batches. The 0.10.0 pilot found no gain on these tasks.
- [28 adherence cases](evals/cases.md) use a [mode-aware rubric](evals/rubric.md). The dry run validates inputs. Live generation and judging require a separate key and may cost money.
- [Historical reports](evals/provenance.json) record 26/28 passes for each of two older runs. They measure adherence, lack matched controls and predate this version. The report dates disagree with their filenames. See [failures](docs/failure-cases.md) and [community cases](evals/dogfood-external-20260827.md).

[Research notes](docs/research.md) explain design choices and limits. No guarantee of better reasoning follows from using a checklist.

## Project

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE) · [Sibling project: dsh-verify](https://github.com/263311487-ux/dsh-verify)
