# Why test both corrections and regressions?

A model can become more careful and still get fewer questions right. The design question for falsify is whether an explicit challenge improves the final judgment on the same evidence, and what it costs when it disrupts a good answer.

## Research review · 2026-12-21

Targeted searches on arXiv and GitHub covered intrinsic self-correction, neutral prompts, external feedback, fact checking, falsification, skill evaluation, attribution and paired scoring. This is a design review of selected sources, with no claim of systematic coverage or independent replication.

| Source | Finding or method | Consequence here |
|---|---|---|
| [Huang et al., Large Language Models Cannot Self-Correct Reasoning Yet](https://arxiv.org/abs/2310.01798) | On the reasoning tasks studied, revision without external feedback sometimes degraded performance. Retrying only known errors can hide damage. | Keep every scheduled task. Count right-to-wrong transitions. |
| [Revisiting intrinsic self-correction](https://arxiv.org/abs/2406.15673) | Neutral instructions and decoding choices can change the picture. | Do not tell the model its first answer is wrong. Permit retention. |
| [CRITIC](https://arxiv.org/abs/2305.11738) | Tool observations can provide feedback for revision in the tested settings. | Record the observation and separate a blocked test from a negative result. |
| [Chain-of-Verification](https://arxiv.org/abs/2309.11495) | Independent verification questions reduced hallucinations on selected tasks. | Pose a neutral check that can disagree with the initial claim. |
| [BIG-Bench Mistake](https://arxiv.org/abs/2311.08516) | Error localization and correction are distinct abilities. | Track wrong evidence even when the final label is right. |
| [Popper](https://arxiv.org/abs/2502.09858) | A hypothesis can lead to measurable implications and sequential tests. | Specify the observation and decision rule up front. This Markdown protocol supplies no statistical guarantee. |
| [Output Discipline Sets the Floor](https://arxiv.org/html/2610.18298v2) | Results on TCMEval-SDT depend on the model, format, termination and budget. | Hold answer format constant. Separate task success, abstention, invalid output and noncompletion. |
| [What Does a Skill Actually Do? §5.2](https://arxiv.org/html/2609.33153v1) | A methodological review distinguishes the intervention, target tasks, outcomes and budget. | Measure assignment to the full text. Never select cases after checking whether a skill appeared to fire. |

## Open implementations examined

| Implementation at a fixed revision | Design choice |
|---|---|
| [Anthropic skill-creator](https://github.com/anthropics/skills/blob/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/skill-creator/SKILL.md#L169-L232) | Keep a no-skill comparison separate from a previous-version comparison. Report resources when known. |
| [cc-thinking-skills pairwise rubric](https://github.com/tjboudreaux/cc-thinking-skills/blob/7b8fece345dfaa11773be7152ccd194589cb5437/evals/rubrics/behavioral-pairwise.md#L1-L28) | Allow ties and avoid scoring verbosity. For our closed tasks, exact keys avoid a preference judge. |
| [scientific-method](https://github.com/88plug/scientific-method/blob/87aa5b61a21a311790804915f5c2ce151a762197/skills/scientific-method/SKILL.md#L103-L189) | Precommit outcomes and include an inconclusive branch with the next test. |
| [OpenAI SimpleQA](https://github.com/openai/simple-evals/blob/652c89d0ca9df547706735883097e9537d40dc47/simpleqa_eval.py#L13-L67) | Distinguish incorrect answers and abstentions. A supported finding of insufficient evidence is an answer. |
| [ALCE](https://github.com/princeton-nlp/ALCE/blob/246c476a4edfc564266b7346b6e29ef4861ae937/eval.py#L350-L428) and [Ragas](https://github.com/explodinggradients/ragas/blob/8c63f10d500c44efbf24fdb9e2920de2104c321c/docs/concepts/metrics/available_metrics/faithfulness.md#L3-L13) | Tie each claim to its evidence. Our small task checks a record ID against an authored key. It cannot evaluate arbitrary citations. |
| [Inspect AI](https://github.com/UKGovernmentBEIS/inspect_ai/blob/5b51f04b8877bb0af72352d811fa39dfef5c2c67/src/inspect_ai/_eval/task/error.py#L5-L82) | Keep execution errors visible at the sample level. |
| [Paired LLM Evals](https://github.com/kaitbellahs/paired-llm-evals/blob/86211288daa82618987a39cd0dd5a4b4e6b6d5ee/src/paired_evals/stats.py#L36-L71) | Report directional disagreements. A tiny, authored batch does not justify a population-level inference. |

## What would change the design?

The [paired pilot](../evals/paired/README.md) is a plumbing check on closed records. It cannot establish a causal effect. Before making an effectiveness claim, freeze independently authored, harder cases with verified keys and a meaningful loss criterion. Randomize arm order in fresh contexts per item, compare plain, format-matched and full-protocol prompts, then repeat across fixed model snapshots. Record all attempts, decoding parameters, output budgets, tokens, elapsed time and tool failures. Report costs and complete-pair transitions alongside the full denominator. A gain driven only by formatting, or recurring losses on previously correct answers, warrants revisiting the intervention.
