"""Replay all pairs of department subsets with the original Berkeley total fixed."""
import csv
import json
import re
import subprocess
from collections import Counter
from decimal import Decimal, ROUND_HALF_UP
from itertools import combinations, product
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "docs/admissions"
DEPTS = "ABCDEF"
TOTAL = "overall"
NODE = """
import { readFileSync } from 'node:fs';
import { scanReport } from './bin/scan.mjs';
const { reports, sources, baseline } = JSON.parse(readFileSync(0, 'utf8'));
const out = [];
for (const text of reports) for (const evidence of sources) {
  for (const mode of ['direct', 'pooled', 'baseline']) {
    const poolName = mode === 'pooled' ? 'overall' : undefined;
    const required = mode === 'baseline' ? baseline : undefined;
    const r = scanReport(text, undefined, evidence, poolName, undefined, true, required);
    const gaps = (r.gaps ?? []).map(g => [g.reason, g.id, g.line, g.baselineLine, g.evidenceLine]);
    const rows = r.results.map(row => {
      const e = row.evidence;
      return [row.id, row.status, e?.expected, e?.expectedPercent,
        e?.pool && [e.pool.supplied, e.pool.match, e.pool.parts.map(p => p.id)]];
    });
    out.push([r.status, mode === 'baseline' ? null : r.reason, gaps, rows]);
  }
}
console.log(JSON.stringify(out));
"""


def percent(count, total):
    rate = Decimal(100 * count) / total
    return str(rate.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)) + "%"


def summed(counts, names):
    return tuple(map(sum, zip(*(counts[name] for name in names))))


def fixtures(subsets):
    baseline = (DATA / "revised.md").read_bytes().decode("utf-8-sig")
    lines = baseline.splitlines()
    claims = {}
    for i, line in enumerate(lines):
        if "%" in line:
            name, value = re.fullmatch(r"- (\w+): (\d+\.\d%)", line).groups()
            claims[i] = (name, value)
    with (DATA / "counts.csv").open(encoding="utf-8-sig", newline="") as f:
        header, *rows = csv.reader(f)
    names = [*DEPTS, TOTAL]
    if [name for name, _ in claims.values()] != names or [row[0] for row in rows] != names:
        raise AssertionError("Expected A through F and overall in both fixtures")
    counts = {name: (int(n), int(d)) for name, n, d in rows}
    if counts[TOTAL] != (1755, 4526) or summed(counts, DEPTS) != counts[TOTAL]:
        raise AssertionError("The six departments must account for 1,755 of 4,526 applications")
    for name, value in claims.values():
        if percent(*counts[name]) != value:
            raise AssertionError(f"Unexpected revised percentage for {name}")
    reports, sources, positions = [], [], {}
    for subset in subsets:
        keep = (*subset, TOTAL)
        retained = [i for i in range(len(lines)) if i not in claims or claims[i][0] in keep]
        positions[subset] = {claims[i][0]: n for n, i in enumerate(retained, 1) if i in claims}
        reports.append("\n".join(lines[i] for i in retained))
        sources.append("\n".join(",".join(row) for row in [header, *rows] if row == header or row[0] in keep))
    inputs = dict(reports=reports, sources=sources, baseline=baseline)
    return counts, dict(claims.values()), positions, inputs


def expected(report, source, mode, counts, shown, positions):
    pooled = mode == "pooled"
    if pooled and len(source) < 2:
        return ["incomplete", "pool-groups", [], []]
    lines = positions[report]
    reference = positions[tuple(DEPTS)] if mode == "baseline" else {}
    evidence = {name: i for i, name in enumerate((*source, TOTAL), 2)}
    gaps = [["unknown-id", name, line, None, None] for name, line in lines.items() if name not in evidence]
    gaps.extend(["missing-metric", name, None, line, evidence.get(name)]
                for name, line in reference.items() if name not in lines)
    # A pooled summary can omit all department claims while using every source row.
    if report or not pooled:
        gaps.extend(["unused-id", name, None, None, line] for name, line in evidence.items()
                    if name not in lines and name not in reference)
    if gaps:
        return ["incomplete", None if mode == "baseline" else gaps[0][0], gaps, []]
    rows = []
    for name in (*report, TOTAL):
        n, d = counts[name]
        pool = None
        if pooled and name == TOTAL:
            n, d = summed(counts, source)
            pool = ["%d/%d" % counts[TOTAL], (n, d) == counts[TOTAL], list(source)]
        rate = percent(n, d)
        ok = rate == shown[name] and (n, d) == counts[name]
        rows.append([name, "pass" if ok else "fail", f"{n}/{d}", rate, pool])
    status = "fail" if any(row[1] == "fail" for row in rows) else "pass"
    return [status, None, [], rows]


def main():
    subsets = [s for size in range(len(DEPTS) + 1) for s in combinations(DEPTS, size)]
    counts, shown, positions, inputs = fixtures(subsets)
    result = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=ROOT, input=json.dumps(inputs),
        encoding="utf-8", stdout=subprocess.PIPE, check=True, timeout=30,
    )
    actual = json.loads(result.stdout)
    totals = {"direct": Counter(), "pooled": Counter(), "baseline": Counter()}
    if len(actual) != len(totals) * len(subsets)**2:
        raise AssertionError(f"Unexpected number of scans: {len(actual)}")
    for (report, source, mode), got in zip(product(subsets, subsets, totals), actual):
        want = expected(report, source, mode, counts, shown, positions)
        if got != want:
            raise AssertionError(f"{mode} report {report}, source {source}: expected {want}, got {got}")
        totals[mode][got[0]] += 1
    print(f"PASS Berkeley admissions: {len(subsets)**2} pairs, {len(actual)} scans")
    for mode, freq in totals.items():
        print(f"{mode}: {freq['pass']} pass, {freq['fail']} fail, {freq['incomplete']} incomplete")
    print("Fixed overall 1755/4526. Direct matching misses shared omissions. "
          "Pooling needs at least two disjoint groups. The baseline checks names only.")


if __name__ == "__main__":
    main()
