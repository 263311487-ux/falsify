# First success / 首次运行

Open [scan.html](scan.html) locally. Choose English, fix the sample, then open your own Markdown file. See [report scanning](scan.md) for a command you can give to a writing agent.

先打开[离线检查页](scan.html)，点“修正示例”，再试试自己的报告。可以把[检查步骤](../templates/report-review.md#中文)交给写报告的智能体。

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
