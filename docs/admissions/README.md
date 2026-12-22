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

### When the export is wrong too

[wrong-total.csv](wrong-total.csv) is a **deliberately altered fixture**. We changed the number of admissions in the total from 1,755 to 1,725. Both the draft and this total now give 38.1%. Only the six departmental rows come directly from the counts reconstructed below.

```sh
node bin/falsify-skill.mjs --scan --file docs/admissions/draft.md --evidence docs/admissions/wrong-total.csv
node bin/falsify-skill.mjs --scan --file docs/admissions/draft.md --evidence docs/admissions/wrong-total.csv --pool overall
node bin/falsify-skill.mjs --scan --file docs/admissions/revised.md --evidence docs/admissions/departments.csv --pool overall
```

| Check | Exit | What happened |
|---|---:|---|
| Compare each row directly | 0 | The same error appears in both documents. |
| Recompute the total | 1 | Report line 11 and export line 8 disagree with the sums from lines 2–7. |
| Use the revision and [group counts alone](departments.csv) | 0 | All seven percentages agree. The source needs no total row. |

Use `--pool overall` only after verifying that each application belongs to exactly one of the listed departments for the population of interest. Counts, coverage and definitions still need independent review. Add `--lean --json` to check the sums and rounding with Lean. [Details](../scan.md#recompute-a-total-from-the-groups).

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

### 导出表的合计也错了怎么办

[wrong-total.csv](wrong-total.csv) 是我们刻意改错的测试文件，合计录取数从 1,755 改为 1,725。只有这份模拟导出表的合计行改过，原始数据不变。逐行核对时，草稿和导出表都给出 38.1%，七项都会通过。

按上方第二组命令试跑。加上 `--pool overall` 后，程序只用表格第 2 至 7 行重算分子、分母，定位到草稿第 11 行和计数表第 8 行。使用修订稿和[只有分组的计数](departments.csv)也能核对全部七项。加 `--lean --json` 可验证求和和舍入。只有分组互斥、覆盖完整、口径一致时才适合相加，工具无法判断这些假设是否成立。

运行 `python tests/source-oracle.py` 可独立核对六系合计和两种算法。如已将官方数据文件原样保存为 `UCBAdmissions.R`，再加 `--source UCBAdmissions.R` 可校验文件哈希并核对原始 24 个计数。脚本不会执行 R 代码。这个案例只描述当年六个院系，无法据此推断全校情况、当前录取机会或群体差异的成因。
