# Why did the overall admission rate change from 38.1% to 38.8%?

[中文说明](#中文说明) · [Counts](counts.csv) · [Draft](draft.md) · [Revision](revised.md) · [Scan guide](../scan.md)

The six departmental rates in the draft are correct. The draft deliberately gives each department equal weight when reporting the rate across all applications. We created this mistake for the example. The underlying counts come from R 4.5.2's [UCBAdmissions data](https://svn.r-project.org/R/tags/R-4-5-2/src/library/datasets/data/UCBAdmissions.R), covering the six largest graduate departments at UC Berkeley in 1973. See the [dataset description](https://svn.r-project.org/R/tags/R-4-5-2/src/library/datasets/man/UCBAdmissions.Rd).

## Reproduce the check

From the repository root with Node.js 16+, run each command separately.

```sh
node bin/falsify-skill.mjs --scan --file docs/admissions/draft.md --evidence docs/admissions/counts.csv
node bin/falsify-skill.mjs --scan --file docs/admissions/revised.md --evidence docs/admissions/counts.csv
```

The first command flags only `overall` on line 11 and exits 1. The second passes all seven rows and exits 0. Both run offline. Add `--json` to inspect the source line, counts and expected percentage for each metric.

**The scanner trusts every row of the CSV, including `overall`.** It matches the label in the report to the `metric` column and rounds `count / total` to the displayed precision, half up. It cannot infer that A–F should be combined or check whether the supplied total includes the right departments. An incorrect total and a matching percentage can pass together.

## Check the denominator

For each department, sum admissions across both sex categories for `count`. Add all admissions and rejections for `total`. For example, department A had 512 + 89 = 601 admissions out of 512 + 313 + 89 + 19 = 933 applications.

| Department | Admitted | Applications | Admission rate |
|---|---:|---:|---:|
| A | 601 | 933 | 64.4% |
| B | 370 | 585 | 63.2% |
| C | 322 | 918 | 35.1% |
| D | 269 | 792 | 34.0% |
| E | 147 | 584 | 25.2% |
| F | 46 | 714 | 6.4% |
| **Overall** | **1,755** | **4,526** | **38.8%** |

- **Average department** — The mean of the six unrounded fractions is 38.05307…%, displayed as 38.1%. Each department has one vote.
- **All applications** — Summing both columns first gives 1,755 / 4,526 = 38.77596…%, displayed as 38.8%. Each application has equal weight.

The [Python check](../../tests/source-oracle.py) independently sums the six rows and recomputes both rates. Run the second command only if you have saved the linked R file unchanged as `UCBAdmissions.R`. It checks the file's SHA-256 and reads its 24 counts without running R.

```sh
python tests/source-oracle.py
python tests/source-oracle.py --source UCBAdmissions.R
```

These figures describe the six departments in that year. They cannot establish a campus-wide rate, current admission prospects or the causes of differences between groups.

## 中文说明

这份示例采用 R 4.5.2 的 [UCBAdmissions 数据](https://svn.r-project.org/R/tags/R-4-5-2/src/library/datasets/data/UCBAdmissions.R)，范围是 1973 年加州大学伯克利分校申请人数最多的六个研究生院系。[草稿](draft.md)中的六个院系录取率都正确。我们有意在总计行填入各系录取率的简单平均值，演示如何用[独立计数](counts.csv)核对正文里的百分比。

在仓库根目录依次运行上方两条 Node.js 命令。第一条仅标出草稿第 11 行的 `overall`，对应 CSV 第 8 行，退出码为 1。[修订稿](revised.md)的七项全部通过，退出码为 0。

每系的 `count` 是男女录取人数之和，`total` 是录取与未录取人数之和。先把六个未经舍入的录取率相加再除以 6，得到 38.05307…%，写成一位小数是 **38.1%**。要算所有申请的录取率，每份申请权重相同，应先合计人数，再算 1,755 ÷ 4,526，结果是 **38.8%**。

**扫描器信任 CSV 提供的每一行，包括总计。** 它按指标名称匹配，按正文显示的小数位四舍五入。它无法自行推断哪些行应合并。如果总计填错，正文又与错误的总计一致，扫描仍会通过。

运行 `python tests/source-oracle.py` 可独立核对六系合计和两种算法。如已将官方数据文件原样保存为 `UCBAdmissions.R`，再加 `--source UCBAdmissions.R` 可校验文件哈希并核对原始 24 个计数。脚本不会执行 R 代码。这个案例只描述当年六个院系，无法据此推断全校情况、当前录取机会或群体差异的成因。
