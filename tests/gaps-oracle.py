"""Check report/evidence coverage and blank CSV templates offline."""
import csv
import io
import json
import subprocess
from itertools import product
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]
NODE = """
import { readFileSync } from 'node:fs';
import { scanReport } from './bin/scan.mjs';
const inputs = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(inputs.map(({ text, evidence, required }) => {
  const r = scanReport(text, undefined, evidence, undefined, undefined, required);
  return { status: r.status, reason: r.reason, rows: r.results.map(x => x.id),
    gaps: r.gaps ?? [], template: r.template };
})));
"""


def source(names, delimiter, zh, partial):
    if not delimiter:
        return "\n".join(f"{name} 1/2" for name in names), dict(zip(names, range(1, len(names)+1))), {}
    stream = io.StringIO(newline="")
    writer = csv.writer(stream, delimiter=delimiter, quoting=csv.QUOTE_ALL)
    writer.writerow(("总数", "指标", "数量") if zh else ("total", "metric", "count"))
    for name in names:
        count, total = partial.get(name, (1, 2))
        writer.writerow((total, name, count))
    reader = csv.reader(io.StringIO(stream.getvalue()), delimiter=delimiter)
    next(reader)
    positions, blanks = {}, {}
    for total, name, count in reader:
        positions[name] = reader.line_num
        if not count and not total:
            blanks[name] = "missing-counts"
        elif not total:
            blanks[name] = "missing-total"
        elif not count:
            blanks[name] = "missing-count"
    return stream.getvalue(), positions, blanks


def example(names, supplied, delimiter, zh, table, required, wrong=False, partial=None):
    if table:
        lines = ["| 指标 | 占比 |" if zh else "| Metric | Rate |", "| --- | --- |"]
    else:
        lines = ["# 周报" if zh else "# Report", ""]
    positions = []
    for i, name in enumerate(names):
        value = "49.9%" if wrong and not i else "50.0%"
        if table:
            lines.append(f"| {name} | {value} |")
        else:
            lines.append(f"- {name}：{value}" if zh else f"- {name}: {value}")
        positions.append(len(lines))
    request = dict(text="\r\n".join(lines), required=required)
    counts, blanks = {}, {}
    if supplied is not None:
        request["evidence"], counts, blanks = source(supplied, delimiter, zh, partial or {})
    missing = set(names) - counts.keys()
    extra = counts.keys() - set(names)
    first, gaps = {}, []
    for name, line in zip(names, positions):
        if name in first:
            gaps.append(dict(reason="duplicate-id", id=name, line=line, firstLine=first[name]))
        elif name in missing:
            reason = "source-required" if supplied is None else "unknown-id"
            gaps.append(dict(reason=reason, id=name, line=line))
        elif name in blanks:
            gaps.append(dict(reason=blanks[name], id=name, line=line, evidenceLine=counts[name]))
        first.setdefault(name, line)
    gaps.extend(dict(reason="unused-id", id=name, evidenceLine=line)
                for name, line in counts.items() if name in extra)
    template = [name for name in names if name in missing] if len(first) == len(names) else []
    status = "incomplete" if gaps else "fail" if wrong else "pass"
    return request, (status, [] if gaps else names, gaps, template)


def cases():
    rng = Random(1729)
    for zh, table, sep in product((False, True), (False, True), ("", ",", "\t")):
        a, b, c, d = (["搜索", "推荐", "广告", "自然"] if zh
                      else ["Search", "search", "Feed", "Paid Ads"])
        for names, supplied in [
            ([a, b], [a, c]), ([a, b], [d, c]), ([a], [b, a, d]),
            ([d, a, b, c], [b, d]), ([d, a, b, c], [c, b, a, d]),
            ([a, a, a, b], [b, a]), ([a, b, a, c, b], [b, d]),
            ([b, c, d, b, b], [c, a]), ([a, b, c, d], None),
        ]:
            yield example(names, supplied, sep, zh, table, required=True)
        yield example([a, b], [b, a], sep, zh, table, required=False, wrong=True)
        if sep:
            partial = {a: ("", ""), b: (0, ""), c: ("", 2)}
            for supplied in ([c, a, d, b], [b, c, a]):
                yield example([a, b, c, d], supplied, sep, zh, table, required=True, partial=partial)
            yield example([a], [a], sep, zh, table, required=False, partial=partial)
        for size in (1, 7, 31, 99, 100):
            prefix = "指标" if zh else "metric"
            labels = [f"{prefix}{i}" for i in range(size * 2)]
            names = rng.sample(labels, size)
            for supplied in (names[::-1], rng.sample(labels, size),
                             [label for label in labels if label not in names]):
                yield example(names, supplied, sep, zh, table, required=False)
    # Invalid identities, malformed sources and excess rows cannot safely be completed.
    hundred = [f"item{i}" for i in range(100)]
    yield example(hundred, None, "", False, False, required=True)
    for text, evidence in [
        ("A: 50%\n25%", None), ("A: 50%\nB: 20%", "C 1/2\nC 1/2"),
        ("A: 50%", "metric,count,total\nB,1,0"),
        ("\n".join(f"{name}: 50%" for name in hundred + ["last"]), None),
        ("A: 50%", "\n".join(f"{name} 1/2" for name in hundred + ["last"])),
    ]:
        req = dict(text=text, required=True)
        if evidence is not None:
            req["evidence"] = evidence
        yield req, ("incomplete", [], None, [])


def check(report, expected):
    status, rows, gaps, missing = expected
    if report["status"] != status or report["rows"] != rows:
        raise AssertionError(f"Expected {status} and {len(rows)} result rows")
    if gaps is not None:
        keys = ("reason", "id", "line", "firstLine", "evidenceLine")
        actual = [{k: gap[k] for k in keys if k in gap} for gap in report["gaps"]]
        if actual != gaps:
            raise AssertionError(f"Expected gaps {gaps!a}")
    template = report.get("template")
    if not missing:
        if template:
            raise AssertionError("Unexpected template")
        return
    if not isinstance(template, str):
        raise AssertionError("Missing CSV template")
    cells = list(csv.reader(io.StringIO(template.lstrip("\ufeff")), strict=True))
    if not cells or cells[0] not in (["metric", "count", "total"], ["指标", "数量", "总数"]):
        raise AssertionError("Expected a three-column CSV header")
    if cells[1:] != [[name, "", ""] for name in missing]:
        raise AssertionError(f"Expected blank counts only for {missing!a}, in report order")


def main():
    inputs, expected = zip(*cases())
    result = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=ROOT,
        input=json.dumps(inputs), encoding="utf-8", stdout=subprocess.PIPE, check=True, timeout=30,
    )
    reports = json.loads(result.stdout)
    if len(reports) != len(expected):
        raise AssertionError(f"Expected {len(expected)} reports, got {len(reports)}")
    for i, (actual, want) in enumerate(zip(reports, expected), 1):
        try:
            check(actual, want)
        except AssertionError as exc:
            raise AssertionError(f"Case {i}: {exc}\nReceived {ascii(actual)[:800]}") from exc
    print(f"PASS {len(expected)} evidence coverage and CSV template checks")


if __name__ == "__main__":
    main()
