# First success / 首次运行

Open [scan.html](scan.html) locally. Select English. The raw records example flags a 50% refund rate. Select lines 3 and 5 to see the two refunded orders, then select Fix sample. [Check a CSV or TSV export](records/README.md).

在本机打开[离线检查页](scan.html)，点第 3、5 行查看两笔退款。五笔中有两笔退款，实际为 40%。点“修正示例”复核。[试用自己的逐条记录](records/README.md#中文)。

Select Missing evidence to see two missing source rows and one metric absent from the draft. Copy the blank CSV, then select Complete with sample data. [Find a metric omitted by both files](gaps/README.md).

点击“补齐证据”，查看两个缺少计数的指标和一项漏报。复制空白 CSV，再点“用模拟数据补齐示例”。[试试两份文件同时漏报的情况](gaps/README.md#中文)。

Select Recheck totals. Compare Turn off with Recheck total, then select Fix sample. Then choose My report. Open [the draft](admissions/draft.md) under Report and [the CSV](admissions/counts.csv) under Independent counts. Follow both line links for the flagged row. [See why 38.8% is correct](admissions/README.md) or [connect a writing agent](mcp.md).

在本机打开[离线检查页](scan.html)，点“重算合计”，试着关闭和开启重算，点“修正示例”。再选“我的报告”。在“报告原文”打开[草稿](admissions/draft.md)，在“独立计数”打开[表格](admissions/counts.csv)，点击出错项的两个行号定位原文。[查看计算方法](admissions/README.md#中文说明)或[接入写作智能体](mcp.md#中文)。

Open [case-lab.html](case-lab.html) locally to catch an omitted group in a real model response. Try the correction, then [check the counts from the CLI](cases/README.md).

在本机打开[蓝色线轴实验](case-lab.html)，看看模型漏掉了哪一组。选“正确改写”后，试试[用命令行复核计数](cases/README.md#中文)。

Open [report-demo.html](report-demo.html) locally and choose English. Change the sample comparison from strict inequality to equality. For automation see [report checks](report.md). The published 0.9.2 coach offers prompts. The commands below use this branch.

在浏览器打开[本地检查页](report-demo.html)，把示例第一条的“小于”改成“等于”。要检查自己的报告，请看[使用说明](report.md#中文)。已发布的 0.9.2 版提供教练提示。以下命令使用本分支源码。

## Offline checks

Run the deterministic protocol logic test (no model, no network, fully reproducible):

```bash
node tests/deterministic-eval.mjs
npm run eval:check
npm run eval:paired
```

The first command tests the coach. The second validates the 28-case rubric inputs. The third replays saved answers for the 15-task pilot. None of them makes a live model call.

## Local checkout verification

1. Run locally: node bin/falsify-skill.mjs "The cache is definitely the cause"
2. Build the tarball: npm pack
3. Choose a fresh disposable directory and install the resulting local tarball with npm install --prefix /your/fresh/directory /absolute/path/falsify-skill-<version>.tgz
4. Run /your/fresh/directory/node_modules/.bin/falsify-skill --json "Check this claim"

The coach produces heuristic prompts, not a correctness verdict. Only use --install if you intentionally want to write agent skill directories. To verify entirely within disposable homes, run npm run test:package.
