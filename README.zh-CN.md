# falsify · 先证伪，再相信

**让有限的智能，拥有不断突破自身认知边界的能力。**

用[一份 Markdown 技能](SKILL.md)让智能体找到同一份证据允许的不同解释，挑选能分辨它们的下一次观测。当检验方法失效时，撤回依赖它的判断。

[English](README.md) · [安装给智能体](#安装给智能体) · [周报检查](docs/report.md#中文) · [调研依据](docs/research.md) · [评测说明](evals/README.md) · [更新记录](CHANGELOG.md)

**[下载 0.22.0 预览版](https://codeload.github.com/263311487-ux/falsify/zip/refs/heads/feature/evidence-gaps)** 可使用配对实验、数列与探索实验室、自检、报告核对和 MCP。GitHub 默认分支和 npm 正式版 0.9.2 提供教练提示。

## 先选你用的 AI

把[离线接入指南](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/hosts.html)保存为 `hosts.html` 后打开。选好客户端，就能复制提示词、预览安装目录或生成 MCP 配置。

- **ChatGPT、Claude、Gemini、DeepSeek**　选择“纯聊天”，粘贴提示词，补上要检验的判断即可。
- **智能体**　支持上传技能目录的客户端可用[纯 Markdown 技能包](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/assets/falsify-skill.zip)，也可[选择单个安装目标](docs/hosts.md#中文)。Codex 与 Hermes 已在 Windows 隔离环境实测技能发现。其他入口分开标注了文档依据、兼容路径和通用方式。
- **本地工具**　运行 `node bin/falsify-skill.mjs --probe`，用合成输入测试六项工具。宿主实际是否调用，需要另看会话记录。

## 四个字母能推翻一个看似可靠的解释吗？

把[结构实验室](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/structure.html)保存为 `structure.html`，双击打开。两条公式都符合之前的 26 条记录。面对 **ABAA**，一条预测 **3**，另一条预测 **4**。读取模拟值，再用 4,096 条新输入检验幸存的解释。

运行 `node bin/falsify-skill.mjs --measure utf16`，实测解码器怎样识别开头的字节顺序标记，以及一个字节怎样影响后面的配对。[用自己的记录做实验](docs/structure.md#中文)，命令行和 MCP 都支持。

[对照试验](evals/discovery/structure.md#中文结果)中，16 道旧首尾题全部找回。165 道新模拟题中，结构算法答对 151 道、误判 6 道、暂缓 8 道。候选已包含目标机制，组合题上还丢掉了旧方法能答对的 3 道题。

## 如果正确的解释根本没在候选里呢？

把[新实验室](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/expand.html)保存为 `expand.html`，双击离线打开。旧公式预测 7，实测却是 6。逐步缩短输入，找到遗漏的组合。再试“检验盲区”，看看为什么预测对了 2,047 次，还是会被一个反例推翻。

运行 `node bin/falsify-skill.mjs --measure segments` [实测 Unicode 分段](docs/expand.md#中文)。八个连续的地区指示符，按片段计数预测有五个字素簇，按周期增量预测有四个，Node 实测为四个。智能体可通过 [`design_measurement`](docs/mcp.md#从错例推导新项) 回放自己的实验。

[1,913 次模拟试验](evals/discovery/expansion.md#中文)中，两种方法都纠正了上轮 78 个误判。新方法在 128 道六字符题里答对 114 道，但在依赖首尾关系的题里比穷举组多错 5 道。

## 一条错的公式，能再通过两次复测吗？

把[修正实验室](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/revise.html)保存为 `revise.html`，双击离线打开。先看程序如何重查旧结论，尝试测量更长的字符组合。再点第四题“事后构造”。这条错公式连续两次预测正确，接下来 512 条新输入里却有 **111 条预测错误**。

[重放 1,688 道模拟题](evals/discovery/revision.md#中文)，主动和固定两组都修正了之前的 144 个误判。换成超出新搜索范围的 832 道题，主动组仍有 78 个误判、754 个暂缓。这里测的是程序，未给宿主模型打分。

用 `node bin/falsify-skill.mjs --measure decode` [实测 Node 的 URL 解码器](docs/revise.md#中文)，或让智能体用 [`design_measurement`](docs/mcp.md#重新寻找测法) 重新检验两种符号的实验。

## 复测通过，测法本身还可能漏掉什么？

把[测量实验室](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/measure.html)保存为 `measure.html`，双击离线打开。两条记录各有一次回车、一次换行。为什么浏览器分别读出一次和两次换行？点“查看原始顺序”，看程序如何找出规律、选出推翻它的新输入。还可以故意让仪器漏读回车。

运行 `node bin/falsify-skill.mjs --measure breaks`，或让智能体用 `design_measurement` [分析自己的事件序列](docs/measure.md#中文)。程序会尝试组合单字符和相邻字符对的计数，再找出所有这些计数都相同的两条新输入，挑战整套测法。

[等次数比较](evals/discovery/measure.md#中文)中，主动选题与预先优化的固定选题都答对了范围内的 232 道题。遇到需要统计三连的规律，主动组复测通过后仍有 **84 个误判**。[针对性追加两次测量](evals/discovery/blind-pairs.md#中文)让它们全部转为暂缓。换成 416 道含四连的题，仍有 144 个误判。

## 两条规律都错了怎么办？

把[规律实验室](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/laws.html)保存为 `laws.html`，双击离线打开。第 3 题的两条公式都能解释前五份印刷订单。只印一张、用八种颜色时，两条公式预测 **19 秒和 31 秒**，模拟设备却只用了 **13 秒**。点 C，看看修正后的规律在 80 个未见过的输入上表现如何。

[三个新会话](evals/paired/laws/README.md#中文)都自己提出规律并设计检验，最终都解决了全部八道模拟题。0.16.1 完整技能和短提示词都没提高最终成绩。

如果两行记录的输入完全一样，精确输出却不同，任何只靠这些输入的确定性公式都会失败。运行 `node bin/falsify-skill.mjs --variables bytes` 在本机实测 JSON 字节数。也可[检查自己的数据](docs/variables.md#中文)，或让智能体调用 `audit_variables`。

## 同一个 AI，用上 falsify 后会判断得更好吗？

把[配对实验](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/paired.html)保存为 `paired.html`，双击离线打开。在第 13 题把 CDe 换成 AeF，看看哪组能确定答案。点“自己测一轮”，可以用相同模型的不同会话比较两种或三种提示。

[这次测试](evals/paired/switches/README.md#中文)中，三个 Codex 会话各用 11 次检验，判断 16 台模拟设备。对照组明确解决 10 题，完整技能和短提示词组各 9 题，**都没有达到改进目标**。各组暂缓的题都有理由。两次检验不同，换一条同样符合历史记录的规律，结果就可能反过来。实验记录列出了短提示词组的一次流程偏差和结论范围。

## 1、2、4、8、16。什么证据会让你放弃 32？

每次翻倍，第六项是 **32**。在圆周上取点，两两相连，圆内最多能分出的区域数，第六项是 **31**。前五项完全一样。

把[数列实验室](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/discover.html)保存为 `discover.html`，双击离线打开。试试“预测外 33”。两组预测都失败了。点“扩展规则族，重新拟合”，新规则给出 **69**，新检验次数为零。再试 69，然后撤回 33 的来源，看看什么还能成立。

![离线页面在模拟观测前展示两种预测和检验方法](assets/discover-zh.png)

展开实验记录下方的“本机实测”。连续编号的 JSON 数组，前九次都符合规律，第十次突然多占了一个字节。程序改看每步增量，拟合出的两条规则一直到第 99 项都吻合，到第 100 项分别预测 292 和 293 字节。让浏览器测一次就能分清。

[换自己的数据](docs/discover/README.md#中文) · [让智能体调用](docs/mcp.md#发现数列规律) · [为什么前几项不能唯一确定下一项](docs/discover/lean.md#证明范围)

**换一种检验方法有用吗？** 首轮 12 道合成题，按区分能力排序和顺序观测选中了完全相同的位置。另用 [20 道新题](evals/discovery/README.md#中文)测试可选的远期复测，两道错答变为暂缓。两种策略答对的仍是相同的 6 道。

**找不到规律时，换一种描述有用吗？** 在[另一批 20 道合成题](evals/discovery/adapt/README.md#中文)中，额外尝试增量、比例取整等规则后，答对数从 8 道增至 15 道。两组都没有错答，新方法暂缓 5 道。这批题有意包含这类规律。

## 两台报警器都通过了 3/3 项检验，其中一台漏报了

屏幕显示 79°C，报警器没有响。传感器准确时，温度低于 80°C。传感器偏低 2°C 时，实际温度已经到了 81°C。两种情况下，记录完全相同。

把[探索实验室](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/explore.html)保存为 `explore.html`，双击即可离线运行。先重读原记录，再查独立探头。试试“超出预测”。**两种解释都失败了，却仍能判断当时已经超温。** 在下方撤回探头来源，看看哪些结论随之失去依据。

![两个相同的显示值、两种不同的预测，以及可供选择的检验](assets/explore-zh.png)

[设计自己的实验](docs/explore/README.md#中文) · [给智能体接入工具](docs/mcp.md#中文) · [查看 Lean 证明](docs/explore/lean.md#中文)

### 百分比扫描器能发现正文里没有绑定来源的事实吗？

运行 `node bin/falsify-skill.mjs --self-audit --file docs/audit/self-audit-1200-999.json`。冻结对照写着新增注册 1200 人、比例 8%，来源计数为 1200/15000。变异把正文人数改成 999，比例和来源保持不变。扫描器仍然通过，因此自审返回 **fail**，记录一次漏检，并打开 `unbound-body-count` 盲区。这是一个具体回归案例，不代表已覆盖所有情况。

### falsify 能给自己挑出有用的检验吗？

在预览版目录用 Node.js 16+ 运行 `node tests/explore-live.mjs`。只用英文和空格，无法分清程序限制的是字节、UTF-16 编码单元，还是 Unicode 码点。系统先选表情符号，再选汉字，调用本地程序实测，最后只剩按 UTF-8 字节计数的解释。另换一组字符复测，65,536 字节通过，65,537 字节超限。这是对已知规格的复查。

[此前两轮小规模配对实验](evals/exploration/results.md#中文)都没观察到额外收益。每轮两组都是 10/10，基线已经满分。

## 如果核验的人先看过答案，你还会相信这次检验吗？

把[12 道题的离线实验](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/trial.html)保存为 `trial.html` 并打开。先选放行、拒绝或暂缓，再看出题者、独立复核者和新旧两版 falsify 的判断。

![先选择自己的判断，再揭晓两份参考和程序结果](assets/trial-zh.png)

**旧版有 7 次本应暂缓，却直接给了结论。** 在 90 道定向测试中，第一次修订后仍有一道根号题判错。失败记录已保留。当前回放符合全部 90 条预期，其中 39 条应当暂缓。这批题现已公开，只用于回归验证。

在预览版目录运行 `node bin/falsify-skill.mjs --trial`。[查看首次结果、设计自己的题目或复测模拟报警器](docs/trial/README.md#中文)。

## 48 道题全过了，能抓住几种故意引入的错误？

**5 种错误，原来的题只抓住 1 种。** falsify 每次改错一条判断规则，再自动寻找能让错误版露出破绽的例子。补上 4 对正反样本后，另外 4 种错误也暴露了。

把[离线实验页](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/audit.html)保存为 `audit.html` 并打开。把滑块拖到 **0**，只跑原来的题。拖到 **8**，看看失败次数从 **41 降到 33** 的例子。降幅四舍五入是 20%，却还差一点才到五分之一。拖到 **27**，看看哪两个不同的分数用浮点数比较会被当成相等。

![原有测试检出一种错误，补上四对样本后检出全部五种。点选任一错误即可查看反例](assets/mutate-zh.png)

也可以在解压后的源码目录用 Node.js 16+ 运行，无需安装依赖、上传数据或提供密钥。

```sh
node bin/falsify-skill.mjs --mutate
```

这 5 种错误是刻意设计的。另有一个真实盲区已经修复。同一句错误的英文结论，旧版能抓住“失败率下降 20%”，改成“下降五分之一”就无法判断。现在两种写法都能检出。[复跑中英对照，查看适用范围](docs/audit/mutations.md#中文)。

### 一个不会算术的程序，能通过 falsify 的考试吗？

**能。第一版 27 道题，它全答对了。** 它只看等号、“失败率”等线索。我们保留这个程序，给同一句话配上不同数据，让它有时成立、有时不成立。扩充到 48 道题后，它漏掉 9 条错误，又误报了 12 条正确结论。

在同一页点“替换计数”，把 **8/100** 放大成 **16/200**。两者都是 8%。只验算比例会放行，核对原始记录能发现样本量被替换。如果另一份材料也抄自报告，同一个错误又会通过。

运行 `node bin/falsify-skill.mjs --audit`，复测自动构造的错误假设、错误数据、错误推理，以及正确和应暂缓判断的样本。通过这些对照，不能推算一个理论为真的概率。

[设计自己的实验或重跑失败案例](docs/audit/README.md#中文) · [记录假设、预测、反例、检验、自检、修订和复测](templates/thinking-ledger.md)

## 退款率真的下降了 20% 吗？

> 上周处理了 1000 笔订单，退款 10 笔。本周处理了 800 笔订单，退款 8 笔。退款率下降了 20%，说明产品质量显著改善。

**退款笔数少了 20%，退款率仍然是 1%。** 要判断产品质量，还需要核对退款原因、订单构成和同期对照。

把[离线核对页](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/review.html)保存为 `review.html` 并打开。点击行号选中原文，或选“我的报告”粘贴自己的文字。无需安装、上传数据或提供密钥。

![核对页将两期退款率定位到原文，分别指出算术错误和缺少证据的推断](assets/review-zh.png)

在预览版源码目录用 Node.js 16+ 运行同一个例子。因为推断缺少证据，整份报告返回 2，算错的项目仍会单独列出。

```sh
node bin/falsify-skill.mjs --review --file docs/review/refunds.txt
```

试试“请求失败”。请求量减少 50%，失败次数减少 25%，失败率反而从 2% 升到 3%。目前支持中英文的订单退款、请求失败和访客注册等特定写法。

在[最近一轮模拟周报盲测](docs/review/README.md#中文)中，新版判对 20 条明确结论中的 17 条，旧版在同一批文本中判对 12 条。新版漏掉 1 条错误和 2 条正确结论，另 10 条证据不足的都保留了判断。使用前请先核对高亮的原文。

## 财报写增长 15.2%，为什么算出来是 16.7%？

在同一个离线页选“财报金额”。净销售额从 12 亿美元增至 14 亿美元，直算增长 **16.7%**。正文把两期金额都取了近似值。用原表更精确的金额复核，增长 **15.2%** 成立。可以修改表格金额，也可以粘贴自己的年度比较。[查看示例、支持范围与首测结果](docs/finance/sentences.md#中文)。

## 一半的订单都退款了？

报告写着 **50%**。翻开订单表，五笔订单里只有两笔退款。实际退款率是 **40%**。

[保存离线检查页](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/scan.html)为 `scan.html`，在本机打开。点“命中行”里的 **3** 和 **5**，就能看到是哪两笔订单。再点“修正示例”复查。无需安装、上传数据或提供密钥。

![报告写着退款率 50%，原始订单只有 2/5 退款，检查页显示 40% 并可跳回第 3、5 行](assets/scan-zh.png)

想用命令行，解压后进入项目目录，用 Node.js 16+ 运行下面两条命令，无需安装依赖。第一条显示 `0.22.0`，第二条用五笔订单核对修订后的 40%，通过时返回 0。

```sh
node bin/falsify-skill.mjs --version
node bin/falsify-skill.mjs --scan "退款率：40%" --evidence docs/records/orders.csv --records --id ID --outcome refunded
```

再核对原稿。报告中的 50% 有误，命令会返回 1。

```sh
node bin/falsify-skill.mjs --scan --file docs/records/refunds.md --evidence docs/records/orders.csv --records --id ID --outcome refunded
```

```text
Line 1 · Refund rate · FAIL · 50% · 2/5 → 40%
  Source lines (5) 2, 3, 4, 5, 6 · Positive lines (2) 3, 5
```

试着在网页里写“退款率：4/10（40%）”。算术正确，样本量却翻了一倍，仍会报错。订单编号重复或结果无法识别时，检查会暂停并标出问题行。[使用自己的 CSV 或 TSV](docs/records/README.md#中文)。

### 如果报告和表格都漏了退款率呢？

在离线页点 **上期查漏**，再点“仅核对本期”。[草稿](docs/gaps/draft.md)和[导出表](docs/gaps/extract.csv)中的三项比例都通过。点“再对照上期”，[上期报告的第 5 行](docs/gaps/previous.md)就能帮你发现，两边都漏了退款率。点“用模拟数据补齐示例”，本期退款率为 **1/20（5%）**，上期为 9%。

在项目根目录运行下面的命令。它会指出漏项并返回退出码 2。加上 `--require-evidence` 后，即使报告中已有分数，也必须提供独立计数。

```sh
node bin/falsify-skill.mjs --scan --require-evidence --file docs/gaps/draft.md --evidence docs/gaps/extract.csv --baseline docs/gaps/previous.md
```

[查看修订稿、缺数示例和 4,096 对材料的测试结果](docs/gaps/README.md#中文)。

### 税费真涨了 154.55%？

原表里，税务服务费从 2018 年的 **28,000** 降到 2019 年的 **11,000**，实际下降 **60.71%**。把[离线核对页](https://raw.githubusercontent.com/263311487-ux/falsify/refs/heads/feature/evidence-gaps/docs/change.html)保存为 `change.html`，打开后点“交换两期”，就能看到示例预测的 154.55% 是怎样算出来的。

```sh
node bin/falsify-skill.mjs --change "税费：28,000 -> 11,000 = 154.55%"
```

这条命令会提示反向计算吻合并返回 1。[回放 84 道 TAT-QA 财报题](docs/finance/README.md#中文)，按标注定位后能核验 75 道。27 道数字不符，其中 **21 道**与反向计算吻合。仍需人工确认日期和单位。

### 用公开数据试两次

- **哪些回答应算进分母？** 练习报告刻意漏掉 44 份回答中的 5 份，把 20.5% 抬高到了 23.1%。[逐条核对 OpenAI 的原始标签](docs/records/README.md#为什么保留全部-44-份回答)。
- **报告和表格对上了，为什么还会错？** 一份模拟导出表和草稿都少算了 30 份录取。[用伯克利六个院系的计数重算合计](docs/admissions/README.md#中文说明)。

[回放 44 份模型回答](docs/cases/percentages.md#中文) · [通过 MCP 接入写作智能体](docs/mcp.md#中文) · [复制核对步骤](templates/report-review.md#中文) · [检查自己的报告](docs/scan.md#中文)

## 能直接检查模型回答原文吗？

运行 `node bin/falsify-skill.mjs --scan "4 cars / 20 cars * 100% = 25%"`，会指出正确占比是 **20%**。这条算式来自模型原文。[351 份含百分号的 GSM8K 原文](docs/cases/raw-coverage.md#中文)中，只有 **5 份**核完了全部百分比。另一个 44 份回答的回放给最终数字补了百分号，并提供了人工整理的计数。

## 算式没错，45 个深蓝色线轴去哪了？

在[一份真实的模型回答](docs/cases/records.json)里，蓝色线轴占 **15/150 = 10%**。题里有 15 个浅蓝色，还有 45 个深蓝色，合起来应该是 **60/150 = 40%**。可以打开[蓝色线轴实验](docs/case-lab.html)，或[重放 OpenAI 公开的 20 条算式](docs/cases/README.md#中文)。

## “失败从 10 次降到 8 次，失败率改善了。”

请求数也从 1,000 次降到 800 次。**两期失败率都是 1%。** 发周报前，先查一下这句判断。

```sh
node bin/falsify-skill.mjs --check "8/800 低于 10/1000"
```

```text
第 1 行 · 不成立 · 8/800 < 10/1000  实际为 8/800 = 10/1000
```

把“低于”改成“等于”就能通过。无需模型、密钥或 Lean。

| 想做什么 | 从这里开始 |
|---|---|
| 编辑标记内的比较式 | [下载双语检查页](https://github.com/263311487-ux/falsify/raw/refs/heads/feature/evidence-gaps/docs/report-demo.html)，保存后在浏览器打开，数据留在本机。 |
| 合并前检查报告 | [下载本分支](https://github.com/263311487-ux/falsify/archive/refs/heads/feature/evidence-gaps.zip)，解压后在源码目录用 Node.js 16+ 运行上面的命令。可以[在 Markdown 中标注比较式](docs/report.md#中文)并接入自动检查。 |
| 质疑一个解释 | 把 [SKILL.md](SKILL.md) 交给智能体，问“哪一条观察最可能改变这次诊断？” |
| 复核证明 | 配置 [Lean 4.24.0](docs/lean.md#中文说明) 后，在 `--check` 的命令上加 `--lean --json`。 |

`--scan` 检查识别出的百分比，`--check` 用于严格比较或带标记的报告。正文是否与算式一致、有无遗漏以及数据来源仍需核实。

## 安装给智能体

只装一个宿主时，在解压目录运行 `node bin/falsify-skill.mjs --host codex --project "/项目路径"` 预览。换成[对应宿主编号和已有项目路径](docs/hosts.md#中文)。加 `--install` 安装，再把该选项换成 `--check` 核对。请保留源码目录以便运行命令行工具。

旧的双宿主安装方式仍然可用。在该目录运行 `node bin/falsify-skill.mjs --install`，会把技能、参考卡和模板分别安装到 Codex 和 Claude Code 的个人技能目录。遇到已有目标目录或指向其他位置的符号链接，程序会在写入前停止。

手动安装时，把 [SKILL.md](SKILL.md) 放入该平台的技能目录即可。[证据记录模板](templates/thinking-ledger.md)和[参考卡](references/mental-models.md)可按需附带。安装 GitHub 默认分支可用 `npx skills add 263311487-ux/falsify`。[线上演示](https://263311487-ux.github.io/falsify/)和 `npx falsify-skill@latest` 可能与本分支版本不同。

## 用一次缓存排查理解协议

“商品价格还没变，肯定是缓存的问题。”选定同一个商品、地区和数据快照，对比正常请求与确认绕过缓存的请求。

| 实际观察 | 判断 |
|---|---|
| 只有缓存路径返回旧价 | 保留缓存假设，继续检查失效机制。 |
| 两条路径都返回旧价 | 修订“仅由这一层缓存导致”的判断，核对上游快照。 |
| 绕过缓存的请求超时 | 暂缓归因。没有拿到可比较的价格。 |

这是教学示例。各项观察需要在实际系统中验证。

<details>
<summary>可选工具 · 用教练检查自由表述的判断</summary>


本地教练无需模型密钥，也不需要安装依赖。在本分支源码目录使用 Node.js 16 或更新版本运行

```sh
node bin/falsify-skill.mjs "接口延迟升到 200ms，显然是缓存失效了。"
```

```text
falsify — 证伪教练
没有可证伪的假设，就没有结论。
────────────────────────────────────────────────
Depth（深度） · 建议先核验证据。若缺少关键条件，请先一次问清。

待核查 · 接口延迟升到 200ms，显然是缓存失效了。
绝对化用词 · 显然
观测线索 · 延迟 / ms

五项核验问题
1. 事实 · 哪些有原始记录？哪些仍是假设或转述？
2. 预测 · 在什么条件下应观察到什么？先写下拒绝条件。
3. 反证 · 最强的其他解释是什么？哪项观测能区分两者？如果记录完全相同，什么隐情会改变决策？
4. 验证 · 记录测试或来源和实际观测。能抓住已知错误、放过正确对照吗？
5. 结论 · 依据证据选择保留、修订或暂缓判断。保留失败记录，用新证据复测。

测试未运行。教练只提供核验提示，未查证事实或评分。
```

![中文命令行演示](assets/falsify-demo.svg)

| 命令 | 用途 |
|---|---|
| `node bin/falsify-skill.mjs --demo` | 查看内置示例 |
| `node bin/falsify-skill.mjs --json "生产宕机，大概多久恢复？"` | 获取结构化提示 |
| `node bin/falsify-skill.mjs --help` | 查看参数和管道输入用法 |

程序按关键词识别情境，无法判断一个结论是否已经得到证实。接入脚本时先看 `stagesApplicable`。保留的 `fiveStages` 和 `missingCount` 是兼容旧脚本的空白清单，不能当作得分。否定句、历史事故和隐含风险仍可能误判。

</details>

## 可选的 Lean 4 核验

单独使用 `--lean` 时，已证明和已反驳都返回 0。需要让错误的比例比较阻止自动检查通过时，请加 `--check`。本机装有 Lean 4.24.0 时可以试试这两个判断。

```sh
node bin/falsify-skill.mjs --lean "8/800 低于 10/1000"
node bin/falsify-skill.mjs --lean "次数更少就意味着发生率更低"
```

第一句中两边都是 1%。第二句会触发反例搜索，Lean 核查找到的反例。加上 `--json` 可查看证明源码。数据无效、缺少 Lean 或语义超出支持范围时，程序暂缓判断。[输入格式与验证边界](docs/lean.md#中文说明) · [独立证明文件](docs/ObservedRates.lean)

### 核对原句和译式

```sh
node bin/falsify-skill.mjs --lean --against "A组失败率为8/800，B组失败率为10/1000。A组失败率低于B组。" "failure(A:8/800) < failure(B:10/1000)"
```

两边都是 1%。写成 `<` 忠实表达了原句，Lean 会反驳这条主张。写成 `<=` 则改变了原意，程序会在调用 Lean 前指出比较关系不符。[查看中英文模板和 30 例测试](docs/claim-alignment.md#中文示例)。

### 两个渠道都在涨，总体呢？

搜索的转化率从 90% 升到 100%，推荐从 10% 升到 20%。推荐渠道的流量占比却从 10% 升到 90%，实际总体从 **82% 降到 28%**。

```sh
node bin/falsify-skill.mjs --lean "每个渠道的转化率都提高了，总体转化率就一定提高。"
node bin/falsify-skill.mjs --lean "两个渠道的流量占比不变时，各渠道转化率都提高，总体转化率就一定提高。"
```

第一句能找到每版仅 11 人的反例。第二句加上占比不变的条件，Lean 可以证明结论。[打开离线演示](docs/cohort-demo.html)可修改数据，[核验自己的原始计数](docs/cohorts.md#中文示例)支持 2 至 6 个渠道。

按[对称分解](docs/decomposition.md#中文说明)，这 54 个百分点的下降可以拆为**渠道内变化 +10 个百分点，流量结构变化 −64 个百分点**。在离线演示中选择每版 10 人的例子，切换比较口径，可以看到同一批数据在不同参照占比下得出相反趋势。

### 新版的优势在哪个占比下消失？

搜索从 1/4 升至 3/4，推荐从 2/4 降至 1/4。两版都按搜索占比 34% 重算时新版更高，按 33% 重算时旧版更高。[精确临界点](docs/thresholds.md#中文示例)是 **1/3**，此时两版都是 5/12。用下面的命令检验全称判断，可以得到一份带反例的证明。

```sh
node bin/falsify-skill.mjs --lean "搜索渠道旧版转化率为1/4，新版为3/4。推荐渠道旧版转化率为2/4，新版为1/4。无论两版采用哪种相同的渠道占比，新版总体转化率都更高。"
```

### 每个渠道至少占多少，新版才能始终更好？

打开[三渠道占比实验](docs/mix-lab.html)，试着把下限从 10% 调到 20%。下限为 10% 时，若广告占 80%，转化率会从 **54% 降到 51%**。下限提高到 20% 后，最差组合也能提高 **4 个百分点**。页面可离线修改数据，复制命令即可用 Lean [检验 2 至 6 个渠道的所有可行组合](docs/weights.md#中文示例)。

## 回答会怎样变化

以下是预期行为示例，均未作为实验数据计分。

| 问题 | 直接作答 | 使用协议 |
|---|---|---|
| 报警器测试全过，可以放心吗？ | 相信分数 | 核对参考读数是否也受同一传感器误差影响。 |
| 要不要上 Redis？ | 推荐 Redis | 先测现有瓶颈，再按实际负载比较两种方案。 |
| 真的快五倍吗？ | 复述跑分 | 核对样本、缓存状态和比较条件，限定结论范围。 |
| 生产服务宕机，多久能恢复？ | 先做完整归因 | 先判断有无可回滚的缓解措施，约定复查时间与信号。 |

简单问题直接回答，低风险估算给出前提，关键信息缺失时集中询问。重大判断经过五步，依次整理事实、提出预测、寻找反例、核实证据、决定保留、修订或暂缓。

## 如何验证

- `npm test` 运行命令行、规则、判分和配对测试。
- `npm run eval:check` 离线校验 28 道协议遵从度题目，不产生模型得分。
- `npm run eval:paired` 回放[15 道中英文配对题](evals/paired/README.md)，同时核对判断和证据编号。0.10.0 的那次试验未观察到增益。
- `npm run test:package` 在临时目录打包、离线安装和复测。

[历史报告](evals/provenance.json)的两轮记录各有 26/28 通过，衡量的是旧版本在当时评分规则下的表现。报告日期与文件名相差一天，原始回答和同期对照缺失。详见[已知限制](docs/failure-cases.md)和[作者选取的案例](evals/dogfood-external-20260827.md)。

[参与开发](CONTRIBUTING.md) · [MIT 许可证](LICENSE)
