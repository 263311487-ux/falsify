# Check a report before handing it over

Give this prompt to an agent with the development checkout or the optional local `scan_report` MCP tool. Replace the paths below with your actual inputs.

> Write the draft to `report.md`. When an independent count export exists, use its exact metric names. Put one claim per line, such as `signup: 35%` or `signup: 7/20 (35%)`. Preserve the original counts when available. Keep the export unchanged and never drop a metric just to pass. Without an export, show counts next to each percentage. Never invent missing counts.
>
> Run `node bin/falsify-skill.mjs --scan --file report.md --evidence counts.csv --json` from the checkout. Omit `--evidence counts.csv` if no export exists. If using MCP, call `scan_report` with the authorized report text in `report` and optional export text in `evidence`. Send text directly. Do not send file paths.
>
> For a recurring report, add `--baseline previous.md` or pass the approved prior text in MCP `baseline` if its metric names are still required. When independent evidence is required, add `--require-evidence` or set `requireEvidence` to true, even if the source is missing. Read every `gaps` item before calculating. Cite the current, source and previous line numbers when available. If the local result includes a blank `template`, use it to request missing counts. MCP omits the template. Never infer them from the draft or copy last period's numbers. If the scope changed, explain what needs review.
>
> For individual samples, confirm the unit, scope and positive outcome. Keep one row per unique ID and exclude summaries. Map the actual headers with `--records --id ID --outcome refunded` or MCP `records`. Set both outcome labels if they differ from 1 and 0. For grouped rates, specify the column name with `--group channel` or MCP `records.group`. Report missing values or repeated IDs for review. Never silently discard rows.
>
> For one combined rate from precomputed counts, first confirm that groups are disjoint, complete and use the same definition. If they are, supply just those groups and the optional total in the export. Use `--pool overall` or set MCP `pool` to the report’s exact total metric name. The report may give the total alone or all groups and the total. Review both column sums and any discrepancy with the export. If the assumptions are uncertain, leave pooling off and disclose the gap.
>
> Read `status` and every flagged or unchecked result. For each discrepancy, cite the report line, source line if available, counts, displayed value and expected percentage. Verify the denominator, scope and total against the original data. Correct the draft, recheck its conclusions and rerun. Only `pass` clears the recognized calculations. Disclose anything unresolved, missing or unchecked. If the tool did not run, say so.

## 中文

将下面的要求交给能运行本分支或已接入本地 MCP 工具 `scan_report` 的智能体。文件名请按实际情况替换。

> 把报告写入 `report.md`。有独立计数表时，沿用表中的指标名，每行一项，例如“注册率：35%”或“注册率：7/20（35%）”。保留已有的分子和分母。不要修改计数表或为了通过而删掉指标。没有独立计数表时，在每个百分比旁写明分子和分母。缺数据就说明缺口，不能编造。
>
> 在项目目录运行 `node bin/falsify-skill.mjs --scan --file report.md --evidence counts.csv --json`。没有独立计数时，去掉 `--evidence counts.csv`。如使用 MCP，调用 `scan_report`，将获准提供的正文放入 `report`，可选的计数表内容放入 `evidence`。直接传文本，无需传文件路径。
>
> 周期报告如需保留上期指标，添加 `--baseline previous.md`，或通过 MCP 的 `baseline` 传入已核准的上期文本。交付要求独立证据时，始终添加 `--require-evidence` 或将 `requireEvidence` 设为 true。即使缺少来源也要保留该要求。先逐条处理 `gaps`，标明实际可用的报告、来源和上期行号。如果本地结果提供空白 `template`，可据此补取计数。MCP 不返回模板。不能从草稿反推或照抄上期数字。统计范围变化时列出待确认项。
>
> 若原表每行一个样本，先确认统计单位、范围和命中条件。每个编号只应出现一次，表中不含汇总行。用 `--records --id 编号 --outcome 已退款` 或 MCP 的 `records` 指定实际列名。结果值不是 1 和 0 时，同时指定两种取值。按组统计时，用 `--group 渠道` 或 MCP 的 `records.group` 指定实际列名。发现空值或重复编号时标出问题行，不能擅自删行。
>
> 从汇总表重算一个合计比例时，先确认分组不重叠、覆盖完整、统计口径一致。只提供相关分组及可选的合计行。在命令里加 `--pool 合计`，或在 MCP 中将 `pool` 填成报告里的合计指标名。报告可只写合计，也可同时列出全部分组和合计。核对分子和分母的加总结果，标出与导出表的差异。假设无法确认时，关闭重算并说明缺口。
>
> 查看 `status` 和所有错误、未核验项。逐项列出报告行号、可用的计数行号、原始计数、报告值和重算值。回到原数据确认分母、统计范围和总计，修改草稿后复核结论并重跑。只有 `pass` 表示识别到的计算全部通过。交付时列明未解决、遗漏或未经核验的内容。无法运行工具时如实说明。
