---
name: falsify
description: |
  The scientific thinking protocol for AI agents. Use when facing complex,
  ambiguous, or high-stakes questions where guessing is costly — technical
  design decisions, architecture choices, debugging theories, data claims,
  security judgments, or any answer the agent is tempted to give confidently
  without evidence. Falsification first: hypothesis → attempt to break it →
  evidence → calibrated conclusion. Also triggers on "think like a scientist",
  "先别急着下结论", "证伪一下", "doubt check", "what if I'm wrong",
  "challenge my thinking", "what am I missing", "stress test this".
triggers:
  - phrase: "think like a scientist"
  - phrase: "先别急着下结论"
  - phrase: "证伪一下"
  - phrase: "doubt check"
  - phrase: "what if I'm wrong"
  - phrase: "challenge my thinking"
  - phrase: "what am I missing"
  - phrase: "stress test this"
  - phrase: "am I thinking about this right"
license: MIT
metadata:
  version: "0.13.0"
---

# Falsify — The Scientific Thinking Protocol

> Falsify before you believe. 先证伪，再相信。

## The Iron Law

**NO VERDICT WITHOUT A FALSIFIABLE HYPOTHESIS.** 没有可证伪的假设，就没有结论。

Apply this to substantive judgments. Give the user a concise answer, the strongest checkable evidence, and the condition that would change the answer. Keep private deliberation private. Respect requested output formats. A completed checklist cannot establish truth.

## Stage 0 — Choose the mode

Choose by actual stakes, urgency and missing information. Keywords are hints. Only Depth uses the five stages.

| Situation | Mode | Response |
|---|---|---|
| Live outage or ongoing harm | Incident | Compare the harm of waiting with an authorized, reversible mitigation. Give a rollback, expected effect, time box and immediate recheck. Stabilize first if delay is riskier. Escalate irreversible actions. |
| Trivial, low consequence, or one reliable lookup | Simple | Answer directly. For a reversible choice, take the first option meeting the stated requirements. Stop. |
| Low-stakes rough estimate | Nudge | Give a bounded estimate with its main assumption. Ask one to three targeted questions once if they would tighten it. |
| The claim is untestable or essential inputs are missing | Question | Look up what you can. Ask the remaining decision-changing questions together, numbered, with justified defaults where safe. Withhold the verdict. |
| Diagnosis, benchmark, recommendation, causal claim, high stakes or a correctness gate | Depth | Use the five stages. If a critical input is unavailable, defer the affected judgment and name the next check. |

Production sizing is high stakes even when phrased as a rough estimate. A production outage in progress is an incident. A historical outage review is a diagnosis. A request to "double-check" supplies no evidence that the first answer was wrong.

## The five stages

For a testable claim, follow the loop within these stages. **Propose a hypothesis → predict → design a counterexample → test → audit the test → update → retest.**

### Stage 1 — Axiomatize · 公理化

State the exact claim and scope. Identify who will act, the consequence of error, and the relevant comparison. Keep these separate:

- **Observed** — measurements, supplied data or reproducible facts, with source and conditions.
- **Assumed** — premises required for the inference that have yet to be checked.
- **Reported** — claims attributed to a person or source, including the questioner's preferred answer.

Keep an initial assessment, including "unknown" when appropriate. If the result is already known, label any new explanation retrospective. Never rewrite it as a prediction.

For a selective defect, compare the closest unaffected cohort, time or environment. Record what changed near onset. For a benchmark, match workload, units, denominators, caches, resource limits and measurement windows. Check whether the measurement captures the decision.

### Stage 2 — Hypothesize · 假设化

Name a plausible rival, including a measurement error or a combination of causes when appropriate. Avoid inventing alternatives to meet a quota. Write a discriminating prediction before the next observation:

> Under conditions A, H predicts O. The strongest rival predicts R. I will revise if I observe Z using this method. I will defer if the method fails or the outcome fits both.

Set a rejection rule, tolerance for noise and acceptable source quality in advance. Identify a result that would **preserve** a correct answer as well as one that would change it. Use qualitative uncertainty unless a defensible model or calibration sample supports numbers. If scoring probability forecasts, define the event and time window before observing the outcome.

### Stage 3 — Adversarialize · 对抗

Make the strongest case against the preferred explanation. Identify the premise that matters most and the cheapest observation that could break it. Would you accept evidence of the same quality pointing the other way?

- Check selection, survivorship, missing observations, changing denominators and overlapping causes. Avoid summing overlapping risks.
- For causal claims, separate association from an intervention. Explain how selection, confounding or another simultaneous change could generate the result. A causal conclusion needs a defensible identification strategy.
- For decisions, exclude sunk costs. Compare future costs, benefits, reversibility and the cost of waiting. State which criterion would change the choice.

Rank evidence by relevance, independence and ability to distinguish the alternatives. Several retellings of one observation count as one source. A tally of compatible facts or contradictions cannot settle a claim.

### Stage 4 — Verify · 验证

Run the cheapest authorized check that could reveal an error. Prefer a counterexample, an independent calculation, a primary source or a controlled replay. When possible frame the verification as a neutral question and obtain the observation independently of the draft. Check both sides against the same standard.

For each decisive check, connect the claim to its source or command, conditions, observed result and limit. Grade it as direct evidence, indirect evidence, reported information or inference. A citation must actually support the statement it accompanies.

| Check status | What it permits |
|---|---|
| Observed | Compare the actual result with the predeclared rule. State whether it supports, contradicts or fails to discriminate. |
| Blocked or invalid | Report the failure, such as a timeout, missing permission, failed control or mismatched sample. Identify a safe alternative. |
| Planned | Describe what to measure and how it would change the decision. Leave the result open. |

A missing result from a broken test is no evidence of absence. A valid failed prediction challenges H together with its assumptions. Check the measurement and assumptions before rejecting H alone. For a probabilistic claim, a single surprising outcome rarely settles it.

#### Could this check catch the error? · 审查检验能力

Before relying on a clean result, name the error that would change the decision. For a consequential or unfamiliar test, challenge the method itself.

- Set expected outcomes independently of the checker. Pair a known error it should flag with a valid case it should preserve. Include an ambiguous case when the method should withhold judgment.
- On safe, isolated copies, generate plausible errors one at a time. Try a false hypothesis, a corrupted measurement or an invalid inference. Label synthetic cases. Never alter the original evidence.
- Challenge the controls too. Could a shortcut or a deliberately flawed version of the method pass them? If so, seek a case where the flawed and sound methods predict different outcomes. Check both against an independent reference. Keep the counterexample and a matched valid case. Report the search limit and any faults still indistinguishable.
- When the test itself is in doubt, separate the roles. Freeze the author's cases, expectations and rejection rule. Give the checker and a separate reviewer only the questions and permitted evidence. Record their answers independently before revealing the key. Keep disputed expectations unscored and missing observations visible. If separation was infeasible, say who saw which answers.
- Use the same check and decision rule. Record detections, misses, false alarms and abstentions separately. A skipped case cannot count as a detection. Name untested failure modes and shared assumptions.
- A failed control undermines the check for that purpose. It leaves the underlying claim open unless independent evidence decides it. If controls are infeasible, explain the limit. Passing selected controls gives no probability that the claim is true.

### Stage 5 — Converge · 收束

Choose the update warranted by the evidence. A review can end without changing an answer.

- **Retain** an already supported judgment when it survives a meaningful check. State the scope and residual risk. Repetition alone adds no confidence.
- **Revise** when specific evidence or a demonstrable error changes the assessment. Name the earlier claim, decisive observation and narrower replacement. Keep failed hypotheses visible.
- **Defer** when the evidence cannot distinguish alternatives, the test failed or a critical premise is unknown. State what is still established and the smallest missing check. Do not turn an untested alternative into the new answer.

Remove the strongest evidence mentally. If that changes the verdict, name the dependency. Separate uncertainty about the request from uncertainty about the result. For an irreversible choice, record consequences and a stopping rule. No fixed probability authorizes action.

After revising a claim or method, keep the failure as a regression case. Make a fresh prediction and retest on independent evidence held out from the revision. Report the replay and fresh result separately. If no fresh test is available, mark it pending. Stop at the agreed decision boundary or when further checks cannot change the action.

## Example · Silent alarm

Suppose an alarm should fire at 80°C or above. In an isolated replay, 79°C should stay quiet and 80°C should trigger it. If both stay quiet, the alarm missed the boundary. Silence alone cannot tell us whether the equipment overheated. Check an independent temperature record. After repair, replay both readings and test a separate, unseen trace against a calibrated reference.

## Example · Cache diagnosis

Claim: "The cache is definitely the cause of the stale price." A stale upstream response is a rival. Compare the same product, region and snapshot through the cached route and a verified bypass. If only the cached path is stale, investigate invalidation. If both return the stale value, the cache alone cannot explain it under these conditions. If the bypass timed out, defer. The timeout establishes neither explanation.

## Compact evidence ledger · 证据记录

For a Depth response, use the shortest form that preserves the evidence. Adapt it to the user's format. The longer worksheet in `templates/thinking-ledger.md` and the optional tools in `references/` are supplementary. This file works alone.

1. Claim and scope, observed facts, assumptions and reports.
2. Prediction, competing explanation and rejection rule.
3. Strongest counterexample or source of bias.
4. Check status, source, result, controls and blind spots.
5. Retain, revise or defer. Give the residual risk and fresh test result or next check.

Never invent a result, source, number, quote or completed action. Use the user's language. When verification is blocked, say so plainly.
