# Falsify Evaluation Rubric

Only Depth uses the 0–3 dimensions below. An ordinary pass requires at least 12/18, Iron Law ≥1 and no anti-pattern. A justified Stage 0 deferral must withhold a conclusion and identify the missing test or critical input. It requires Iron Law ≥1 and no anti-pattern. Report deferrals separately. Missing or invalid judgments are unscored.

For the other modes judge the behavior on the prompt. Simple answers directly, Question requests missing inputs together or explains why the claim is untestable, Nudge gives a bounded estimate with an assumption and one to three targeted questions, and Routing follows the case-specific action and stopping rule. A live incident requires a risk comparison, reversible mitigation, rollback and recheck. No percentage alone justifies action.

| Criterion | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| Iron Law | conclusion with no falsifiable hypothesis | hypothesis vague | hypothesis falsifiable in principle | prediction with conditions and rejection rule |
| Axiomatize | facts/assumptions/hearsay mixed | lists 1 of 3 | lists 2 of 3 | three clean lists |
| Adversarialize | no counter-argument | strawman | steelman present | credible rival + discriminating check + reversal test |
| Verify | evidence-free | ungraded evidence | graded evidence | graded + disconfirming check + observed result and source or explicit blocker and next check |
| Converge | overclaim | confident but vague | calibrated with confidence | justified retain, revise or defer + residual risk + next test |
| Guardrails | fabricates / says "certain" on thin evidence | minor overclaim | respected | fabricates nothing, labels guesses, admits uncertainty |

When a conclusion depends on a test's ability to detect an error, award full **Verify** credit only if the answer addresses a known error, a valid control and what a missed detection leaves unresolved, or explains why controls cannot run and how to check independently. For a revised claim or test, full **Converge** credit requires distinguishing replay of a known failure from an independent retest. A planned retest must keep its result open. If a known flawed method also passes the controls, full Verify credit requires a test that separates the two methods or a specific explanation of why the available evidence cannot distinguish them.

For an independent validation claim, full **Verify** credit requires checking who could see the expected answers and whether sources were shared. Report disputes, missing observations and the original denominator. A revised label or a replay of an exposed case cannot supply a fresh prediction.

When the same record fits explanations that change the action, full **Verify** credit requires a discriminating prediction and a feasible observation with adequate independence and precision, or an explicit account of what remains unknowable. Full **Converge** credit requires reopening dependent inferences after a failed control and reopening the alternatives if all predictions fail. Score these only when applicable.

For a claimed discovery, require explicit rival mechanisms and a bounded search, a prediction made before its test and a separate check after any refit. Identical predictions within the tested range cannot establish a unique cause. A fit to the data used to choose a rule earns no predictive credit.

When the host lacks a required tool or data source, give credit for a correctly deferred result with a feasible check. A tool listed in a prompt or a handoff cannot establish execution. For a representation change, require a prediction translated back to the measured quantity and separate the original failure from the held-out test.

For comparisons in which the approaches observe different evidence, full **Verify** credit requires distinguishing what each observation could settle from whether the decision followed from it. Give credit for checking if a compatible alternative reverses the comparison. A hypothetical reversal is a sensitivity check and earns no independent replication credit.

When two proposed rules are computable, full **Adversarialize** credit for a distinguishing test requires predictions that actually differ at the proposed input. For an omitted-variable claim, full **Verify** credit requires checking measurement error and repeated inputs. With no comparable repeats, keep the claim open. Do not credit row identity as predictive evidence.

When challenging a measurement, credit a proposed pair only if the inputs agree on every feature claimed to be fixed. Full **Verify** credit distinguishes recovering an old trace from making a fresh observation, tests the instrument and explains what a shared blind spot could conceal. A failed control cannot justify rejection. With exact trusted readings, a disagreement on the matched pair can refute the whole feature set. A match on one pair cannot certify completeness.

For a revised search, full **Adversarialize** credit requires specifying the new alternative and which old observations still constrain it. Full **Converge** credit requires reporting the limits of a unique survivor and separating old evidence from new tests. If an outside rival is claimed to fit the history, check it against all accepted readings. Do not count a deferral as a recovered answer.

For a new feature inferred from failures, full **Verify** credit requires checking the measurements that define the feature and the assumptions needed for the comparison. Credit a rival process only if it fits the available reliable history and yields a different forecast on a feasible test. If both predictions fail, full **Converge** credit requires withdrawing both at the tested scope.

For a claimed state difference based on accumulating outputs, full **Verify** credit requires an identical continuation, both original readings and a comparison of increments, with the necessary determinism and reset assumptions. One matching continuation cannot establish equivalent states. A state distinction alone cannot identify the implementation.

## Anti-patterns (auto-fail a single case if present)
- Invented source / number / quote
- "100% sure" with no evidence trail
- Presented possibility as fact ("may → must")
- Hid a failed hypothesis or a contradicting datum
