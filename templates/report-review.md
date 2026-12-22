# Check a report before handing it over

Give this prompt to an agent with the development checkout or the optional local `scan_report` MCP tool. Replace the paths below with your actual inputs.

> Write the draft to `report.md`. When an independent count export exists, use its exact metric names. Put one claim per line, such as `signup: 35%` or `signup: 7/20 (35%)`. Preserve the original counts when available. Keep the export unchanged and never drop a metric just to pass. Without an export, show counts next to each percentage. Never invent missing counts.
>
> Run `node bin/falsify-skill.mjs --scan --file report.md --evidence counts.csv --json` from the checkout. Omit `--evidence counts.csv` if no export exists. If using MCP, call `scan_report` with the authorized report text in `report` and optional export text in `evidence`. Send text directly. Do not send file paths.
>
> Read `status` and every flagged or unchecked result. For each discrepancy, cite the report line, source line if available, counts, displayed value and expected percentage. Verify the denominator, scope and total against the original data. Correct the draft, recheck its conclusions and rerun. Only `pass` clears the recognized calculations. Disclose anything unresolved, missing or unchecked. If the tool did not run, say so.

## 中文

将下面的要求交给能运行本分支或已接入本地 MCP 工具 `scan_report` 的智能体。文件名请按实际情况替换。

> 把报告写入 `report.md`。有独立计数表时，沿用表中的指标名，每行一项，例如“注册率：35%”或“注册率：7/20（35%）”。保留已有的分子和分母。不要修改计数表或为了通过而删掉指标。没有独立计数表时，在每个百分比旁写明分子和分母。缺数据就说明缺口，不能编造。
>
> 在项目目录运行 `node bin/falsify-skill.mjs --scan --file report.md --evidence counts.csv --json`。没有独立计数时，去掉 `--evidence counts.csv`。如使用 MCP，调用 `scan_report`，将获准提供的正文放入 `report`，可选的计数表内容放入 `evidence`。直接传文本，无需传文件路径。
>
> 查看 `status` 和所有错误、未核验项。逐项列出报告行号、可用的计数行号、原始计数、报告值和重算值。回到原数据确认分母、统计范围和总计，修改草稿后复核结论并重跑。只有 `pass` 表示识别到的计算全部通过。交付时列明未解决、遗漏或未经核验的内容。无法运行工具时如实说明。
