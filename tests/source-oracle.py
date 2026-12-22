"""Check the admissions example and CSV/TSV evidence offline with Python 3."""
import argparse
import csv
import hashlib
import io
import json
import re
import subprocess
from decimal import Decimal, ROUND_HALF_UP, localcontext
from fractions import Fraction
from itertools import permutations
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "docs" / "admissions"
# R 4.5.2, src/library/datasets/data/UCBAdmissions.R
SOURCE_SHA256 = "86a5801b122ec1f172098303de35c9df9a8c4c09f2f81dc9f03bfafdde102d5e"
NODE = """
import { readFileSync } from 'node:fs';
import { scanReport } from './bin/scan.mjs';
const requests = JSON.parse(readFileSync(0, 'utf8'));
const reports = requests.map(({ text, evidence }) => {
  const r = scanReport(text, undefined, evidence);
  return { status: r.status, reason: r.reason, results: r.results.map(row => {
    const { kind, status, expectedPercent, evidence: e } = row;
    return { kind, status, expectedPercent,
      evidence: e && { expected: e.expected, evidenceLine: e.evidenceLine, status: e.status } };
  }) };
});
console.log(JSON.stringify(reports));
"""


def source_counts(path):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != SOURCE_SHA256:
        raise ValueError("Expected the exact R 4.5.2 UCBAdmissions.R file")
    # Parse only the 24 integer cells. Never evaluate the R program.
    cells = raw.split(b"array(c(", 1)[1].split(b")", 1)[0].split(b",")
    if len(cells) != 24:
        raise ValueError("Expected 24 admission counts")
    values = list(map(int, cells))
    counts = {}
    for i, label in enumerate("ABCDEF"):
        admitted_m, rejected_m, admitted_f, rejected_f = values[4*i:4*i+4]
        admitted = admitted_m + admitted_f
        counts[label] = (admitted, admitted + rejected_m + rejected_f)
    return counts


def percent(rate, places):
    with localcontext() as ctx:
        ctx.prec = 80
        value = Decimal(rate.numerator) * 100 / rate.denominator
        shown = value.quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)
        return f"{shown:.{places}f}%"


def expected_row(count, total, line, shown):
    places = len(shown[:-1].partition(".")[2])
    expected = percent(Fraction(count, total), places)
    status = "pass" if shown == expected else "fail"
    return dict(kind="source", status=status, expectedPercent=expected,
                evidence=dict(expected=f"{count}/{total}", evidenceLine=line, status=status))


def admissions(source):
    evidence = (EXAMPLE / "counts.csv").read_text(encoding="utf-8-sig")
    reader = csv.DictReader(io.StringIO(evidence))
    counts, lines = {}, {}
    for row in reader:
        name = row["metric"]
        if name in counts:
            raise AssertionError(f"Duplicate admissions metric {name}")
        counts[name] = (int(row["count"].replace(",", "")), int(row["total"].replace(",", "")))
        lines[name] = reader.line_num
    departments = {key: counts[key] for key in "ABCDEF"}
    if set(counts) != {*departments, "overall"}:
        raise AssertionError("Expected departments A-F and overall")
    if source and source_counts(source) != departments:
        raise AssertionError("Department counts disagree with UCBAdmissions")
    totals = tuple(map(sum, zip(*departments.values())))
    if totals != (1755, 4526) or counts["overall"] != totals:
        raise AssertionError(f"Incorrect admissions totals: {totals}")
    mean = sum(Fraction(*pair) for pair in departments.values()) / len(departments)
    if percent(mean, 1) != "38.1%" or percent(Fraction(*totals), 1) != "38.8%":
        raise AssertionError("Expected 38.1% for the simple mean and 38.8% for the pooled rate")
    for filename, errors in (("draft.md", ["overall"]), ("revised.md", [])):
        text = (EXAMPLE / filename).read_text(encoding="utf-8")
        fields = re.findall(r"\b(overall|[A-F])[ \t]*[:：][ \t]*(\d+\.\d%)", text)
        if len(fields) != len(counts) or dict(fields).keys() != counts.keys():
            raise AssertionError(f"{filename}: expected each metric once at one decimal place")
        expected = [expected_row(*counts[key], lines[key], shown) for key, shown in fields]
        failed = [key for (key, _), result in zip(fields, expected) if result["status"] == "fail"]
        if failed != errors or dict(fields)["overall"] != ("38.1%" if errors else "38.8%"):
            raise AssertionError(f"{filename}: unexpected discrepancies {failed}")
        yield filename, dict(text=text, evidence=evidence), expected


def generated():
    rows = [("blue", 60, 150, "10%"), ("访问", 1234, 2000, "61.7%"),
            ("zero", 0, 1, "0.000000%"), ("全量", 7, 7, "100%")]
    for places in range(7):
        # One count either side of a decimal midpoint, including a carry to 100%.
        total = 2 * 10**29
        midpoint = total - 10**(27 - places)
        shown = percent(Fraction(midpoint, total), places)
        for offset, suffix in ((-1, "low"), (0, "tie"), (1, "high")):
            rows.append((f"{suffix}{places}", midpoint + offset, total, shown))
    text = "\n".join(f"{key}: {shown}" if key.isascii() else f"{key}：{shown}"
                     for key, _, _, shown in rows)
    for delimiter in (",", "\t"):
        for names in (("metric", "count", "total"), ("指标", "数量", "总数")):
            for i, order in enumerate(permutations(range(3))):
                stream = io.StringIO(newline="")
                writer = csv.writer(stream, delimiter=delimiter,
                                    quoting=csv.QUOTE_ALL if i % 2 else csv.QUOTE_MINIMAL)
                writer.writerow([names[j] for j in order])
                lines = {}
                for line, (key, count, total, _) in enumerate(reversed(rows), start=2):
                    cells = (key, f"{count:,}", f"{total:,}")
                    writer.writerow([cells[j] for j in order])
                    lines[key] = line
                expected = [expected_row(a, b, lines[key], shown) for key, a, b, shown in rows]
                title = f"{delimiter!r} {names[0]} {order}"
                yield title, dict(text=text, evidence=stream.getvalue()), expected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Optional local R 4.5.2 UCBAdmissions.R")
    source = parser.parse_args().source
    cases = [*admissions(source), *generated()]
    result = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=ROOT,
        input=json.dumps([request for _, request, _ in cases]), encoding="utf-8",
        stdout=subprocess.PIPE, check=True, timeout=30,
    )
    reports = json.loads(result.stdout)
    if len(reports) != len(cases):
        raise AssertionError(f"Expected {len(cases)} reports, got {len(reports)}")
    for (title, _, expected), report in zip(cases, reports):
        status = "fail" if any(row["status"] == "fail" for row in expected) else "pass"
        rows = report["results"]
        if len(rows) != len(expected) or report["status"] != status:
            raise AssertionError(f"{title!a}: expected {len(expected)} rows and {status}, "
                                 f"got {len(rows)} and {report['status']} ({report.get('reason')!a})")
        for i, (want, got) in enumerate(zip(expected, rows), start=1):
            if got != want:
                raise AssertionError(f"{title!a} row {i}: expected {want!a}, got {got!a}")
    print(f"PASS admissions draft and revision, {len(cases)-2} CSV/TSV variants"
          + (", pinned R source" if source else ""))


if __name__ == "__main__":
    main()
