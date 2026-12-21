# Check the report before handing it over

Use this with a writing agent that can run the development checkout of falsify. Replace the paths with the actual report and, if available, an independently reviewed count export.

> Write the draft to `report.md`. Show the raw counts beside every proportion, like `7/20 (35%)`. If counts are missing, name the gap. Never invent a denominator. Run `node bin/falsify-skill.mjs --scan --file report.md --json` from the checkout. Inspect every flagged or unchecked row. Resolve discrepancies against the original data and rerun. Report the checked scope and anything unresolved. If you could not run the checker, say so.

When a reviewer provides `counts.txt`, use the following instruction too.

> Put all percentages in one Markdown table with the columns Metric, Count, Total and Rate. Use the reviewer's exact IDs in Metric. Add `--evidence counts.txt` to the scan command. Keep the reviewer's file unchanged. Never drop a metric just to pass. Verify the surrounding text after correcting a number.

## 中文

把下面的要求交给能运行本分支源码的写作智能体，按实际情况替换报告路径。

> 把报告写入 `report.md`。每个比例都附上分子和分母，例如 `7/20（35%）`。缺少数据就说明缺口，不能编造。在项目目录运行 `node bin/falsify-skill.mjs --scan --file report.md --json`。逐项检查错误和未核验项，回到原数据确认后再修改并重跑。交付时说明检查范围和未解决问题。无法运行时请如实说明。

如果复核人提供了独立计数文件，再加这段。

> 所有百分比放入同一张 Markdown 表，依次使用“指标、数量、总数、占比”四列。指标名沿用计数文件里的标识符。命令追加 `--evidence counts.txt`。保留独立计数文件原样，不能为了通过而删掉指标。修改数字后，检查正文结论是否仍然成立。
