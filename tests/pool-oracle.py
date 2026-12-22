"""Cross-check pooled report percentages and source counts with exact fractions."""
import csv
import json
import subprocess
from fractions import Fraction
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]
NODE = """
import { readFileSync } from 'node:fs';
import { scanReport } from './bin/scan.mjs';
const inputs = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(inputs.map(({ text, evidence }) => {
  const report = scanReport(text, undefined, evidence, 'overall');
  const rows = report.results.filter(row => row.id === 'overall');
  if (rows.length !== 1) return { count: rows.length, reason: report.reason };
  const { status, evidence: e } = rows[0];
  const { expected, expectedPercent, evidenceLine, pool } = e ?? {};
  const { parts, supplied, match } = pool ?? {};
  return { report: report.status, status, expected, expectedPercent, evidenceLine, supplied, match,
    parts: parts?.map(({ id, expected, evidenceLine }) => ({ id, expected, evidenceLine })) };
})));
"""


def percent(a, b, places):
    scaled = Fraction(100 * a, b) * 10**places
    digits = str(int(scaled + Fraction(1, 2))).zfill(places + 1)
    return (digits[:-places] + "." + digits[-places:] if places else digits) + "%"


def tables():
    with (ROOT / "docs/admissions/counts.csv").open(encoding="utf-8-sig", newline="") as f:
        rows = [(r["metric"], int(r["count"]), int(r["total"])) for r in csv.DictReader(f)
                if r["metric"] != "overall"]
    if len(rows) != 6 or tuple(map(sum, zip(*(r[1:] for r in rows)))) != (1755, 4526):
        raise AssertionError("Unexpected Berkeley department totals")
    yield rows, 1, ",", "38.1%"
    yield [("low", 0, 3), ("high", 1, 5)], 0, "\t", "12%"  # 12.5% rounds up.
    rng = Random(1729)
    for size in range(2, 100):
        rows = []
        for i in range(size):
            b = rng.randint(1, 10**27 if size % 2 else 1000)
            rows.append((f"group{i}", rng.randint(0, b), b))
        yield rows, size % 7, (",", "\t", "")[size % 3], None


def cases():
    for rows, places, sep, wrong in tables():
        a, b = map(sum, zip(*(r[1:] for r in rows)))
        correct = percent(a, b, places)
        # The supplied total can be absent, exact, proportional or off by one.
        for i, supplied in enumerate((None, (a, b), (2*a, 2*b), (a, b+1))):
            records = list(rows)
            if supplied:
                records.insert((0, 0, len(rows)//2, len(rows))[i], ("overall", *supplied))
            lines = [sep.join(("metric", "count", "total"))] if sep else []
            want = dict(expected=f"{a}/{b}", expectedPercent=correct, parts=[])
            for name, x, y in records:
                lines.append(f"{name}{sep}{x}{sep}{y}" if sep else f"{name} {x}/{y}")
                if name == "overall":
                    want.update(supplied=f"{x}/{y}", match=supplied == (a, b), evidenceLine=len(lines))
                else:
                    want["parts"].append(dict(id=name, expected=f"{x}/{y}", evidenceLine=len(lines)))
            for bad in (False, True):
                alternative = wrong or percent(int(a*2 < b), 1, places)
                shown = alternative if bad else correct
                report = [f"overall: {shown}"]
                if (i + bad) % 2:
                    report.extend(f"{name}: {percent(x, y, places)}" for name, x, y in reversed(rows))
                status = "fail" if bad or (supplied and supplied != (a, b)) else "pass"
                yield dict(text="\n".join(report), evidence="\r\n".join(lines)), dict(
                    want, report=status, status=status)


def main():
    requests, expected = zip(*cases())
    result = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=ROOT,
        input=json.dumps(requests), encoding="utf-8", stdout=subprocess.PIPE, check=True, timeout=30,
    )
    actual = json.loads(result.stdout)
    if len(actual) != len(expected):
        raise AssertionError(f"Expected {len(expected)} reports, got {len(actual)}")
    for i, (want, got) in enumerate(zip(expected, actual), 1):
        if got != want or got.get("match") is not want.get("match"):
            raise AssertionError(f"Case {i}: expected {want!a}, got {got!a}")
    print(f"PASS {len(expected)} pooled reports against Python fractions.Fraction")


if __name__ == "__main__":
    main()
