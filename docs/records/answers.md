# How many of the 44 saved answers were correct?

This practice report uses OpenAI's final-answer labels for four runs on the same 11 GSM8K questions. Each group contains 11 answers. The overall rate should include all 44.

- model_6b_finetuning: 0.0%
- model_6b_verification: 9.1%
- model_175b_finetuning: 27.3%
- model_175b_verification: 45.5%
- overall: 23.1%

The last line deliberately drops five answers from the denominator. The [percentage replay](../cases/percentages.md) could not check those five values, but all five have source labels. The [CSV](answers.csv) keeps every label. Each answer ID combines its original line number and model field. The group name adds the prefix `model_`.

These selected examples illustrate a reporting error. They do not estimate general model accuracy. See the [saved answers](../cases/percentages.json) and [source license](../cases/GSM8K-LICENSE.txt).
