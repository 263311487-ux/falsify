"""Check raw-record evidence, physical line numbers and pooling offline."""
import csv
import io
import json
import subprocess
from fractions import Fraction
from itertools import product
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
NODE = """
import { readFileSync } from 'node:fs';
import { scanReport } from './bin/scan.mjs';
const inputs = JSON.parse(readFileSync(0, 'utf8'));
const point = ({ expected, evidenceLine, records }) => ({
  expected, evidenceLine,
  records: records && { lines: records.lines, positiveLines: records.positiveLines }
});
const reports = inputs.map(({ text, evidence, pool, records }) => {
  const r = scanReport(text, undefined, evidence, pool, records);
  if (r.status === 'incomplete') return { status: r.status, reason: r.reason };
  return { status: r.status, results: r.results.map(({ id, status, expectedPercent, evidence: e }) => ({
    id, status, expectedPercent, ...point(e ?? {}),
    parts: e?.pool?.parts.map(part => ({ id: part.id, ...point(part) }))
  })) };
});
console.log(JSON.stringify(reports));
"""


def percent(a, b, places):
    scaled = Fraction(100 * a, b) * 10**places
    digits = str(int(scaled + Fraction(1, 2))).zfill(places + 1)
    return (digits[:-places] + "." + digits[-places:] if places else digits) + "%"


def report(evidence, sep, records, mode, places=1, wrong=False):
    # Decode the actual export again so the expected counts follow its column order.
    reader = csv.DictReader(io.StringIO(evidence, newline=""), delimiter=sep)
    groups, all_rows = {}, []
    for row in reader:
        name = row[records["group"]] if "group" in records else "overall"
        item = (reader.line_num, row[records["outcome"]] == records.get("yes", "1"))
        groups.setdefault(name, []).append(item)
        all_rows.append(item)

    def point(name, rows):
        lines = [n for n, _ in rows]
        positive = [n for n, yes in rows if yes]
        return dict(id=name, expected=f"{len(positive)}/{len(lines)}",
                    records=dict(lines=lines, positiveLines=positive))

    parts = [point(name, rows) for name, rows in groups.items()]
    entries = list(reversed(parts)) if mode != "total" else []
    request = dict(evidence=evidence, records=records)
    if mode in ("total", "both"):
        request["pool"] = "overall"
        entries.insert(0, dict(point("overall", all_rows), parts=parts))
    lines, expected = [], []
    for i, entry in enumerate(entries):
        a, b = map(int, entry["expected"].split("/"))
        correct = percent(a, b, places)
        bad = wrong and i == 0
        shown = percent(int(a*2 < b), 1, places) if bad else correct
        label = entry["id"]
        lines.append(f"{label}: {shown}" if label.isascii() else f"{label}：{shown}")
        expected.append(dict(entry, expectedPercent=correct, status="fail" if bad else "pass"))
    request["text"] = "\n".join(lines)
    return request, dict(status="fail" if wrong else "pass", results=expected)


def examples():
    for zh, sep, mapped in product((False, True), (",", "\t"), (False, True)):
        header = ("编号", "结果", "渠道", "备注") if zh else ("key", "result", "team", "note")
        names = ("搜索", "推荐", "广告") if zh else ("Search", "Feed", "Ads")
        yes, no = (("通过", "未通过") if zh else ("won", "lost")) if mapped else ("1", "0")
        options = dict(id=header[0], outcome=header[1])
        if mapped:
            options.update(yes=yes, no=no)
        # "1" and "01" are distinct. Groups are interleaved and include 0% and 100%.
        rows = [(key, yes if i in (0, 2, 5, 8) else no, names[i % 3], 'a, "quoted" note')
                for i, key in enumerate(("01", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"))]
        for j, order in enumerate(((0, 1, 2, 3), (3, 2, 0, 1), (1, 3, 2, 0))):
            stream = io.StringIO(newline="")
            writer = csv.writer(stream, delimiter=sep, quoting=csv.QUOTE_ALL if j else csv.QUOTE_MINIMAL)
            writer.writerows([[row[i] for i in order] for row in [header, *rows]])
            for mode, wrong in product(("single", "groups", "total", "both"), (False, True)):
                fields = options if mode == "single" else dict(options, group=header[2])
                yield report(stream.getvalue(), sep, fields, mode, (0, 1, 6)[j], wrong)

    plain = dict(id="id", outcome="flag")
    grouped = dict(plain, group="team")
    tie = "id,flag\n" + "".join(f"{i},{int(i==0)}\n" for i in range(8))
    yield report(tie, ",", plain, "single", 0)
    large = "id,flag,team\n" + "".join(f"{i},{i%2},G{i%100}\n" for i in range(2000))
    yield report(large, ",", grouped, "total")
    yield report(large, ",", grouped, "groups")
    # Exactly 65,536 bytes, then one more byte in an otherwise valid extra field.
    padded = "id,flag,note\n" + "".join(f"{i},1,{'a'*25}\n" for i in range(2000))
    missing = 65536 - len(padded.encode())
    padded = padded.replace("a\n", "aa\n", missing)
    if len(padded.encode()) != 65536:
        raise AssertionError("Expected a 65,536-byte boundary case")
    yield report(padded, ",", plain, "single")

    good = "id,flag,team\n1,1,A\n2,0,B\n"
    for evidence, fields, text, pool in [
        (good.replace("2,0", "1,0"), grouped, "overall: 50%", "overall"),
        (good.replace("1,1", ",1"), grouped, "overall: 50%", "overall"),
        (good.replace("2,0", "2,"), grouped, "overall: 50%", "overall"),
        (good.replace(",A", ","), grouped, "overall: 50%", "overall"),
        (good.replace("2,0", "2,unknown"), grouped, "overall: 50%", "overall"),
        (good, dict(plain, yes="1"), "overall: 50%", None),
        (good, dict(plain, no="0"), "overall: 50%", None),
        (good, dict(plain, outcome="missing"), "overall: 50%", None),
        (good, plain, "overall: 50%", "overall"),
        (good, plain, "A: 100%\nB: 0%", None),
        (good, grouped, "A: 100%", None),
        (good, grouped, "A: 100%\noverall: 50%", "overall"),
        (large + "2000,1,G0\n", grouped, "overall: 50%", "overall"),
        (large.replace("0,0,G0\n", "0,0,G100\n", 1), grouped, "overall: 50%", "overall"),
        (padded.replace("a\n", "aa\n", 1), plain, "overall: 100%", None),
    ]:
        req = dict(text=text, evidence=evidence, records=fields)
        if pool:
            req["pool"] = pool
        yield req, dict(status="incomplete")


def main():
    requests, expected = zip(*examples())
    proc = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=ROOT,
        input=json.dumps(requests), encoding="utf-8", stdout=subprocess.PIPE, check=True, timeout=30,
    )
    actual = json.loads(proc.stdout)
    if len(actual) != len(expected):
        raise AssertionError(f"Expected {len(expected)} reports, got {len(actual)}")
    for i, (want, got) in enumerate(zip(expected, actual), 1):
        if got["status"] == "incomplete" and want["status"] == "incomplete":
            continue
        # A pooled total may expose its line lists on the component groups only.
        for row, target in zip(got.get("results", []), want.get("results", [])):
            if "parts" in target and "records" not in row:
                target.pop("records")
        if got != want:
            raise AssertionError(f"Case {i}: expected {ascii(want)[:700]}, got {ascii(got)[:700]}")
    print(f"PASS {len(expected)} raw-record checks against Python csv and fractions.Fraction")


if __name__ == "__main__":
    main()
