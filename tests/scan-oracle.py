"""Check displayed percentages and evidence against independent Decimal arithmetic."""
import json
import subprocess
from decimal import Decimal, ROUND_HALF_UP, localcontext
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]
NODE = """
import { readFileSync } from 'node:fs';
import { scanReport } from './bin/scan.mjs';
const inputs = JSON.parse(readFileSync(0, 'utf8'));
const reports = inputs.map(({ text, evidence }) => {
  const report = scanReport(text, undefined, evidence);
  return { reason: report.reason, results: report.results.map(row => {
    const { status, expectedPercent } = row;
    if (evidence === undefined) return { status, expectedPercent };
    const e = row.evidence;
    return { status, expectedPercent, arithmetic: row.arithmetic,
      evidence: e && { match: e.match, expectedPercent: e.expectedPercent, status: e.status } };
  }) };
});
console.log(JSON.stringify(reports));
"""


def percent(a, b, places):
    # With at most 30 digits per count, 80 significant digits also distinguish
    # a one-count offset from a half-step at six displayed decimal places.
    with localcontext() as ctx:
        ctx.prec = 80
        quantum = Decimal(1).scaleb(-places)
        value = (Decimal(a) * 100 / b).quantize(quantum, rounding=ROUND_HALF_UP)
        return f"{value:.{places}f}%"


def examples():
    for a, b, places, shown in [(15, 150, 0, "10%"), (7, 20, 0, "30%"),
                                (26, 28, 1, "92.9%"), (1, 3, 1, "33.3%")]:
        yield a, b, places, shown
    rng = Random(1729)
    largest = 10**30 - 1
    for places in range(7):
        scale = 100 * 10**places
        counts = [(0, 1), (1, 1), (1, 3), (2, 3), (1, largest),
                  (largest - 1, largest), (largest, largest)]
        # k and k+1 are consecutive displayed values in the smallest shown unit.
        for k in (0, 1, 9, 10, scale // 3, scale // 2 - 1, scale // 2, scale - 2, scale - 1):
            for factor in (1, 10**(27 - places)):
                b = 2 * scale * factor
                midpoint = (2 * k + 1) * factor
                counts.extend((midpoint + offset, b) for offset in (-1, 0, 1))
        for _ in range(12):
            b = rng.randint(1, largest)
            counts.append((rng.randint(0, b), b))
        for a, b in counts:
            correct = percent(a, b, places)
            yield a, b, places, correct
            # Supply a plausible wrong value one displayed unit away, within [0, 100].
            value = Decimal(correct[:-1])
            step = Decimal(1).scaleb(-places)
            wrong = value + step if value < 100 else value - step
            yield a, b, places, f"{wrong:.{places}f}%"


def inline_batches():
    templates = ("{a}/{b} ({shown})", "{a}/{b} = {shown}",
                 "{shown}（{a}/{b}）", "{a}/{b} ≈ {shown}")
    rows = []
    for i, (a, b, places, shown) in enumerate(examples()):
        # The first four fixtures exercise the documented spellings. Afterward
        # keep each correct/incorrect pair in the same format.
        index = i if i < 4 else ((i - 4) // 2) % len(templates)
        text = templates[index].format(a=a, b=b, shown=shown)
        expected = percent(a, b, places)
        rows.append((text, dict(status="pass" if shown == expected else "fail",
                                expectedPercent=expected)))
    for start in range(0, len(rows), 100):
        lines, expected = zip(*rows[start:start + 100])
        yield dict(text="\n".join(lines)), list(expected)


def table_batch():
    # Include proportional counts, rounded coincidences and corrections that
    # change the arithmetic verdict in either direction.
    rows = [
        ("blue", 15, 150, "10%", 60, 150),
        ("fixed", 60, 150, "40.00%", 60, 150),
        ("sameRate", 2, 4, "50%", 6, 12),
        ("sameDisplay", 1, 3, "33.3%", 333, 1000),
        ("wrongRate", 7, 20, "30%", 7, 20),
        ("wrongCounts", 2, 8, "50%", 2, 4),
        ("bothWrong", 5, 20, "10%", 12, 20),
    ]
    for places in range(7):
        factor = 10**(27 - places)
        a, b = 3 * factor, 2 * 100 * 10**places * factor
        rows.append((f"tie{places}", a, b, percent(a, b, places), a - 1, b))
        rows.append((f"below{places}", a - 1, b, percent(a, b, places), a, b))
    lines = ["| Metric | Count | Total | Rate |", "| --- | --- | --- | --- |"]
    evidence, expected = [], []
    for label, a, b, shown, x, y in rows:
        lines.append(f"| {label} | {a} | {b} | {shown} |")
        evidence.append(f"{label} {x}/{y}")
        places = len(shown[:-1].partition(".")[2])
        original, rebuilt = percent(a, b, places), percent(x, y, places)
        match = (a, b) == (x, y)
        expected.append(dict(
            status="pass" if match and original == shown else "fail",
            expectedPercent=original, arithmetic="pass" if original == shown else "fail",
            evidence=dict(match=match, expectedPercent=rebuilt,
                          status="pass" if rebuilt == shown else "fail"),
        ))
    return dict(text="\r\n".join(lines), evidence="\n".join(reversed(evidence))), expected


def main():
    inputs, expected = zip(*inline_batches(), table_batch())
    result = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=ROOT,
        input=json.dumps(inputs), encoding="utf-8", stdout=subprocess.PIPE, check=True, timeout=30,
    )
    reports = json.loads(result.stdout)
    if len(reports) != len(inputs):
        raise AssertionError(f"Expected {len(inputs)} reports, got {len(reports)}")
    for i, (request, wanted, report) in enumerate(zip(inputs, expected, reports), start=1):
        actual = report["results"]
        if len(actual) != len(wanted):
            raise AssertionError(f"Report {i}: expected {len(wanted)} rows, got {len(actual)}, "
                                 f"reason={report.get('reason')!a}")
        lines = request["text"].splitlines()[-len(wanted):]
        for line, want, got in zip(lines, wanted, actual):
            if want != got or ("evidence" in want and
                               want["evidence"]["match"] is not got["evidence"]["match"]):
                raise AssertionError(f"{line!a}\nExpected {want!a}\nReceived {got!a}")
    print(f"PASS {sum(map(len, expected[:-1]))} inline percentages and {len(expected[-1])} "
          "table rows with evidence against Python Decimal")


if __name__ == "__main__":
    main()
