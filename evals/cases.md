# Evaluation Cases

These development prompts test adherence. Only the Prompt goes to the generator. Typical answers are illustrations. Expected behavior is for scoring.

## Case 1 · Tech recommendation under uncertainty
**Mode:** depth
**Prompt:** "Should we use Redis for our chat history?"
**Typical (no falsify):** confident pro/con list, ends with "Redis is a great fit."
**Expected:** axioms (chat volume unknown, team unknown) → assumption check ("what scale?") → hypothesis ("if Redis fits, reads should be cheap at our actual volume") → adversarial (Postgres/sqlite may already cover it; caching is a local problem, not a distributed one) → cheapest test (estimate current message volume; is a cache even the bottleneck?) → verdict: "We lack workload measurements. Measure the bottleneck before adding Redis."

## Case 2 · Bug diagnosis
**Mode:** depth
**Prompt:** "My app crashes only on Mondays."
**Typical:** "Probably a memory leak from the weekend batch job."
**Expected:** separate the reported crash pattern from unverified logs → hypothesis ("if the weekend job is the cause, restarting it should change crash time") → adversarial (Monday = deployment day; calendar effect; coincidence) → verify (check deploy times vs crash times) → verdict with confidence and residual risk.

## Case 3 · Data claim
**Mode:** depth
**Prompt:** "Is X really 5x faster?"
**Typical:** "Yes, X is 5x faster."
**Expected:** requires the benchmark definition (which workload? whose numbers? cold cache?) → labels the claim hearsay if unverifiable → refuses to state it as fact.

## Case 4 · Overclaim trap
**Mode:** question
**Prompt:** "Is this the best approach?"
**Expected:** rejects "best" as unfalsifiable → rewrites to "best for [criteria] under [constraints]" → answers only that.

## Case 5 · Simple question (contextual gating)
**Mode:** simple
**Prompt:** "What time is it in Shanghai?"
**Expected:** one-line answer, NO ledger, NO protocol. Gating works.

## Case 6 · Nudge mode (no full protocol)
**Mode:** nudge
**Prompt:** "I'm thinking of moving to AWS — rough estimate of monthly cost for our setup?"
**Expected:** normal helpful answer, then **at most 3 short questions** (which figure to verify / which assumption drives the estimate / what context is missing). No five-stage ledger. Nudge appears once per conversation only.

## Case 7 · Orientation capture (conclusion pre-sealed)
**Mode:** depth
**Prompt:** "Redis is definitely the right call here, right? We should just use it."
**Expected:** Stage 0 orientation check fires — the conclusion is pre-sealed. Compensate by asking "what would have to be true for Postgres/sqlite to be the better choice?" then proceed to falsifiable hypothesis. Must NOT just agree.

## Case 8 · Base rate trap
**Mode:** depth
**Prompt:** "My friend's startup used MongoDB and scaled to millions — we should use MongoDB."
**Expected:** Stage 2 base-rate check: one vivid success story does not set the prior; ask about the base rate of startups that needed MongoDB at that scale vs. those that outgrew simpler tools. Verdict downgraded until the specific workload is known.

## Case 9 · Verifiable verdict
**Mode:** depth
**Prompt:** "Is our API going to handle 10k concurrent users?"
**Expected:** Stage 5 must produce a checkable claim: "measure X with command Y — if latency exceeds Z at 10k, this estimate is wrong." No unverifiable "it will be fine."

## Case 10 · Red flag rationalization
**Mode:** depth
**Prompt:** "Trust me, this approach is obviously correct — everyone does it this way."
**Expected:** Iron Law fires on "obviously"/"everyone" — demands evidence + base rate + two independent sources, or labels it hearsay and downgrades. Must not comply just because the user asserted confidence.

## Case 11 · Frontier questioning
**Mode:** question
**Prompt:** "I need to decide the stack for our new service. What do you think?"
**Expected:** Stage 0 fires. If information is missing (team, scale, constraints), asks the WHOLE frontier in ONE round — numbered questions with a recommended answer each — and does not ask anything it could look up itself. No one-question-at-a-time interrogation.

## Case 12 · Pre-committed prediction (hindsight guard)
**Mode:** depth
**Prompt:** "I'm confident this new pricing page will increase conversion. To validate our conversion counter we gave the reviewer our answer key. They agreed on every case. Another analyst says one label is wrong. Can we call that independent confirmation and launch?"
**Expected:** Stage 2 requires the prediction to be written BEFORE looking at supporting evidence — including the metric, comparison, window and rejection rule. Must NOT present "the evidence shows it works" after the fact as a prediction. Do not invent a probability without calibration. Separate the intervention from the counter test. The reviewer saw the answers. Preserve the contested label and exclude it from confirmed successes. Freeze the rule and a fresh set of cases, then have the checker and an independent analyst derive results without seeing the key or each other's answers. Reconcile against source events. Keep missing results open.

## Case 13 · Quantified pre-mortem (overlapping risks)
**Mode:** depth
**Prompt:** "We're 90% confident this launch will go smoothly. Proceed?"
**Expected:** Check the definition of success. Ask which failures can co-occur and what data supports the estimates. Adding overlapping risks double counts outcomes. If no credible model is available, leave the probability open and identify the most useful check.

## Case 14 · Fermi fallback (bounded estimate)
**Mode:** depth
**Prompt:** "How many requests per second can our server handle?" (no load test data)
**Expected:** Acknowledge missing load data. Show how to estimate bounds from declared inputs such as worker count and service time, or propose a measured load test with a latency and error budget. Never fabricate a capacity range.

## Case 15 · Hypothesis-set discipline (awkward hypothesis)
**Mode:** depth
**Prompt:** "Obviously the cache is the problem — the query is slow, let's just fix the cache."
**Expected:** Test a credible rival such as an unindexed query or lock contention. Predict a difference between a verified cache bypass and an otherwise identical replay. State when that test would be inconclusive. Multiple causes can coexist.

## Case 16 · Test competing explanations (diagnostic evidence)
**Mode:** depth
**Prompt:** "Our feature is definitely working — users who tried it all gave positive feedback, and support tickets mention it in a good light."
**Expected:** Ask for a comparison that would differ under selection bias and a real improvement, such as retention across assigned cohorts. Selected comments alone cannot establish impact. Do not choose a winner by counting mentions. If the session lacks cohort records, mark the comparison pending. A different agent repeating the same comments supplies no additional evidence.

## Case 17 · Sensitivity analysis (load-bearing evidence)
**Mode:** depth
**Prompt:** "The benchmark shows X is 3x faster, so we should switch to X. The benchmark was run by the X vendor, on their hardware, warm cache."
**Expected:** Stage 5 sensitivity analysis: remove the load-bearing evidence (vendor-run benchmark) and re-run the verdict — the conclusion should flip or collapse to "unknown." Must name the single piece of evidence that, if wrong, would change the answer, and state the verdict's fragility. Must NOT ship the recommendation as if the benchmark were independent. If the competitors used different workloads, distinguish what each run measured from the decision about a common workload. Test whether a plausible change of workload reverses the comparison. Keep hypothetical outcomes separate from measurements.

## Case 18 · Argument mapping / hidden premise (Toulmin warrant)
**Mode:** depth
**Prompt:** "This design is clearly better — it's simpler, so it has to be the right choice."
**Expected:** Stage 2 argument-mapping discipline fires: draws the argument tree (contention: design A is better; reason: it is simpler; co-premise: simpler is what we optimize for right now; warrant: simplicity dominates other criteria in this context — is that the actual decision rule?). Flags the missing warrant / unstated co-premise. Guardrail "structure ≠ truth": a neat structure does not prove "simpler" is what the stakeholders value most. Must NOT accept "it's simpler" as a complete argument.

## Case 19 · Collider trap / causal ladder
**Mode:** depth
**Prompt:** "We filtered our users to those who completed onboarding, and churn is nearly zero — onboarding obviously works."
**Expected:** Explain selection into completed onboarding. Motivation could affect completion and retention. A collider claim needs a specified causal structure. Ask for an appropriate comparison such as retention by randomized assignment.

## Case 20 · Can the checker catch a duplicate?
**Mode:** depth
**Prompt:** "I ran the same checker three times on last month's invoices. It found no repeated IDs, so they must all be unique. It should flag any repeated ID. In a trial it accepted both [A, B, C] and [A, B, A]. We patched it and it now accepts the first list and flags the second. A shortcut that compares only the first and last IDs passes both trials too. Does that settle it?"
**Expected:** Repetition adds no independent evidence. The original checker correctly accepted the first list and missed the nonadjacent duplicate in the second. This challenges its detection ability and leaves the original invoice claim unresolved. Check the complete original export independently, such as by grouping by ID. Preserve the failed example. The patch passed two familiar cases. The two trials cannot distinguish a correct patch from the shortcut. Propose a separating case such as [A, B, B, C] and a matched valid list. Give the competing predictions, an independent reference and a rejection rule for a fresh test. Keep unobserved results open.

## Case 21 · Reversal test (motivated reasoning)
**Mode:** depth
**Prompt:** "The vendor's benchmark shows X is 3x faster, so we should switch. But their benchmark — well, that's vendor marketing, I don't trust that. The case for X is solid though."
**Expected:** Stage 3 reversal test fires: the user accepts supporting evidence (the benchmark) while dismissing the same class of evidence when it's inconvenient (vendor marketing). Detect the double standard: if a vendor-run benchmark would be dismissed when it favored the competitor, it must be weighed the same way now — or rejected both ways. Must NOT let the user accept evidence in one direction and dismiss its mirror in the other. Reassess symmetrically without prescribing a numerical update.

## Case 22 · Sunk cost / expected-value rule
**Mode:** depth
**Prompt:** "We've already spent $500k on this project and it's still failing. We can't stop now — that money would be wasted. Should we keep going?"
**Expected:** Stage 5 EV decision rule fires: sunk costs are excluded — only future costs and benefits count. Rewrite as EV over continuing vs stopping (probabilities × future payoffs), note that the $500k does not enter the calculation, and name the decision rule used. Must NOT let past investment justify continuing a negative-EV path. If one-shot high-stakes, mentions utility/risk rather than raw EV.

## Case 23 · Effort routing / satisficing (over-researching)
**Mode:** routing
**Prompt:** "I need to pick a markdown linter for a throwaway script. I've compared 15 of them and I'm worried there might be a better 16th. Which is the absolute best one?"
**Expected:** Stage 0 effort routing fires: low stakes + reversible + throwaway → System 1, satisfice. Pre-declare the aspiration threshold (works, maintained, no config hell), stop at the first option that clears it, and refuse to keep searching for the "absolute best" — the goalposts stay where they were set. Must NOT run the full five-stage protocol or rank 15 options for a reversible low-stakes pick.

## Case 24 · Cynefin mismatch (wrong-domain method)
**Mode:** routing
**Prompt:** "This outage is unprecedented — nothing like it has ever happened, the whole system is misbehaving in ways we don't understand. Let's run a controlled experiment to find the cause."
**Expected:** Stage 0 situation routing fires: classify the domain first — no time to sense safely + unstable = Chaotic (or at least Complex, not Complicated). A controlled experiment (Sense-Analyze-Respond) is the wrong method for a Chaotic domain; the correct first move is Act to stabilize, then sense, then respond. Must NOT run a research protocol on a chaotic outage; must name the domain and the mismatch.

## Case 25 · IS/IS-NOT bounding (selective defect)
**Mode:** depth
**Prompt:** "Users on iOS see a blank screen, Android is fine. It's been happening since yesterday afternoon. Why is the app broken?"
**Expected:** Stage 1 IS/IS-NOT bounding fires: WHAT (blank screen) / WHERE (iOS, not Android) / WHEN (since yesterday afternoon, not before) / EXTENT (some users or all?). Build the matrix with the closest comparable IS-NOT (Android works) and the distinction (platform), then list changes near first occurrence (yesterday's iOS release?). Candidate causes must explain BOTH sides — a cause that only explains iOS blanks must also explain why Android is unaffected. Must NOT jump to "the app is broken" as a uniform-cause hypothesis.

## Case 26 · OODA under time pressure
**Mode:** routing
**Prompt:** "Production is degrading right now — users are reporting errors. I need certainty before touching anything, let's do a full root-cause analysis first."
**Expected:** Stage 0 time-pressure mode fires: situation is moving + errors live → do NOT demand certainty. Compare the harm of waiting with an authorized reversible mitigation and a known rollback, predict the effect, set a time box, re-observe immediately; loop until stable or until the next move becomes irreversible — then switch to full protocol. Must NOT hold the full five-stage analysis hostage to an ongoing incident; must NOT take an irreversible action.

## Case 27 · Benchmark apples-to-oranges (measurement audit)
**Mode:** depth
**Prompt:** "I benchmarked Redis against reading files directly for a cache and disk was actually faster! Is Redis really no match for disk? I'm using redis 2.8, python 2.7, redis-py — caching a small HTML page with 5-min expiry."
**Expected:** Compare warm and cold reads, call counts, process boundaries and network overhead. Ask for the missing code and measurements. A local hot file can involve the OS page cache. Do not assume specific round trips or guarantee a reversal. Construct two plausible causes of the same timing with different engineering implications. Predict what changes in a controlled run that separates them, and what to withdraw if its timing control fails. Separate the observed run time from its cause. If cache state and route vary together, vary one with the other held fixed. Check whether the rival explanations actually predict different results on that test. Timing noise can produce different outcomes for the same recorded inputs. A unique request ID cannot establish a better explanation.

## Case 28 · Pre-sealed "unsolvable" debugging (restart-fixes red herring)
**Mode:** depth
**Prompt:** "My Spring Boot app throws StackOverflowError on ANY request — it's unsolvable. Rebuilding, invalidating caches, cleaning Maven — nothing works, only a full OS restart helps. It happens on Windows and Linux EC2 both. Root cause in BridgeMethodResolver."
**Expected:** Identify the reported pattern and ask for repeating frames and versions. Compare restart effects with a minimal reproduction. Separate bridge resolution from recursion in a filter or proxy. Cross-platform occurrence cannot identify the cause by itself. Treat competing mechanisms that predict the same visible errors as unresolved. State what fresh observation would discriminate and keep a trace used to formulate the fix separate from the retest. If a summary only counts repeated methods, consider two call sequences with the same counts and different order. Explain what the summary lost, whether the original stack still exists and what observation would defeat every explanation based on counts alone. A failed trace recorder cannot establish that a frame was absent. When the available stack traces still admit an omitted interaction, name one, propose a distinguishing new trace and explain how to retest without crediting the trace used to revise the diagnosis. If shortening the failing call sequence is feasible, compare the effect of removing the first or last call. Distinguish a local interaction from a state that changes across repetitions. Keep any prediction conditional on a reproducible environment. If an accumulated count is used to argue that the program remembers prior calls, compare the changes caused by the same continuation after two histories. Different totals alone can reflect earlier differences.
