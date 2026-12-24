# Test predictions and check reports with MCP

[中文](#中文) · [Scanner formats](scan.md) · [Server](../bin/mcp.mjs) · [Tests](../tests/mcp.mjs)

Use [`design_measurement`](#design-a-measurement) to find counting rules for ordered traces and plan a test. Use [`audit_variables`](variables.md) to find conflicting rows and retest additional fields. Use [`discover_rules`](#discover-rules) to generate competing forecasts for an integer sequence. Use [`compare_hypotheses`](#compare-hypotheses) to choose a test that could rule out a competing explanation. Use [`scan_report`](#check-a-report) to check reported percentages against counts. Use [`self_audit`](#self-audit-a-checker) to challenge the checker with frozen controls and deliberate mutations.

[Choose a client](hosts.md) or open the [offline setup guide](hosts.html). Run `node bin/falsify-skill.mjs --probe` for a local protocol check with synthetic inputs.

## Connect a client

Use Node.js 16+ and a checkout containing `bin/mcp.mjs`. The client starts `node bin/mcp.mjs` as a local [stdio subprocess](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports#stdio). No npm dependencies or server port are required. Configuration is manual. The server leaves your client settings unchanged.

Use **one** of the examples below. Replace both paths with absolute paths on the machine that runs the client. To locate Node, run `node -p "process.execPath"`. Keep the script path as a single argument even when it contains spaces.

**Clients using an `mcpServers` JSON object** can add this entry alongside existing servers. This example uses Windows paths with forward slashes.

```json
{
  "mcpServers": {
    "falsify": {
      "command": "C:/Program Files/nodejs/node.exe",
      "args": ["C:/work/falsify/bin/mcp.mjs"]
    }
  }
}
```

**Codex** uses a TOML table in `~/.codex/config.toml` (by default `%USERPROFILE%\.codex\config.toml` on Windows). Add the table once or update its existing fields. See the [Codex MCP guide](https://developers.openai.com/codex/mcp/).

```toml
[mcp_servers.falsify]
command = "C:/Program Files/nodejs/node.exe"
args = ["C:/work/falsify/bin/mcp.mjs"]
```

On macOS or Linux, example paths are `/usr/local/bin/node` and `/home/alex/falsify/bin/mcp.mjs`. Reload the client and confirm that the server lists `scan_report`, `compare_hypotheses`, `discover_rules`, `audit_variables`, `design_measurement`, and `self_audit`. Starting the script alone gives a silent terminal while it waits for protocol messages.

## Self-audit a checker

Use `self_audit` when the question is whether a checker can catch the errors it is expected to catch. Freeze the expected verdicts independently, then submit at least one valid control with `expected: "pass"` in `cases` and one deliberate error with `expected: "fail"` in `mutations`. An error placed only in `cases` cannot complete the audit. Each row uses a non-sensitive `id`, `text`, and `expected` verdict. An independent `evidence` string, `mutationType`, and `baseCase` link are optional. The inline plan accepts only `cases` and `mutations` and is limited to 65,536 UTF-8 bytes. Each text or evidence field is limited to 20,000 characters.

```json
{
  "plan": {
    "cases": [{"id":"valid","text":"Signup 1200 people\nSignup: 8%","evidence":"Signup 1200/15000","expected":"pass"}],
    "mutations": [{"id":"count-edit","text":"Signup 999 people\nSignup: 8%","evidence":"Signup 1200/15000","expected":"fail","mutationType":"unbound-body-count"}]
  }
}
```

Read `summary.missedErrors`, `falseAlarms`, `unavailable` and `unresolved` before using any clean result. `blindSpots[].missed` gives the count for each open mutation class, while `summary.missedErrors` gives the total. `mutationType` is a supplied label, so pair each mutation with a control and independent evidence when more than one field could have changed. A `pass` report covers only the supplied controls and mutation families. It does not establish that the underlying claim is true.

## Design a measurement

Suppose `C` represents a carriage return, `L` a line feed and `X` plain text. How can two strings with one `C` and one `L` have different numbers of line breaks? Try `design_measurement` with just the totals.

```json
{"plan":{"version":1,"alphabet":"CLX","records":[{"counts":[1,1,0],"value":1},{"counts":[1,1,0],"value":2}],"events":[]}}
```

The response is `need-traces`. Rows 1 and 2 have identical counts. No calculation on those counts can recover the order. Retrieve the original sequences or collect new observations with order preserved. If the original traces really were `CL` and `LC`, send this second call.

```json
{"plan":{"version":1,"alphabet":"CLX","records":[{"trace":"CL","value":1},{"trace":"LC","value":2}],"events":[]}}
```

The result is `open`. Two rules tie for fewest terms. Both count adjacent `LC` pairs. One adds the number of `C` symbols, the other adds the number of `L` symbols. The suggested `next.trace` puts these predictions in conflict. Record the forecasts, test the trace separately and check the controls. Resubmit the full plan with one event per test, using the suggested trace, `control` (`pass`, `fail` or `unknown`) and an integer `value` or `null` for missing data. Passing requires an integer. Do not fill in an unmeasured outcome from a prediction.

This tool plans tests and replays supplied results. See [measurement design](measure.md) for the search limits. To run the local line-break experiment, use `node bin/falsify-skill.mjs --measure breaks`.

### Challenge the measurement method

When `count` is 1, resubmit the plan with `"challenge": []`. This asks whether even the best test of the original rules could miss a difference. The two proposed traces have identical symbol counts and identical adjacent-pair counts. Some triple counts differ. Record the shared forecast in `challenge.prediction` before measuring either trace. Keep `records` and `events` fixed. Append results to `challenge` in the order given by `challenge.nextTrace`, using the same control and value fields as ordinary events.

Try [this plan](measure-challenge.json) as `plan`. It models a process that adds the counts of overlapping `BB` and `BBB` occurrences. The shortest rule counts only `BB` and predicts 2 for each trace. The process returns 2 on `AAABBABB` and 3 on `AABAABBB`. Replay these simulated readings by replacing the empty challenge array.

```json
[{"trace":"AAABBABB","control":"pass","value":2},{"trace":"AABAABBB","control":"pass","value":3}]
```

Check the **top-level status**. The earlier `survived` result in `prior` is historical. Top-level `next` stays null during the challenge.

| Status | Meaning |
|---|---|
| `challenge-pending` | The pair is incomplete. Check `challenge.nextTrace` for the next test. |
| `rule-refuted` | One trusted mismatch suffices. Check `challenge.nextTrace` in case the second test remains. |
| `family-refuted` | Two trusted readings differ. No deterministic function of the shared counts fits both. Investigate other measurements and check for noise. |
| `inconclusive` | Both events arrived, but a control failed or remains unchecked and no trusted mismatch was found. |
| `challenge-matched` | Both trusted readings matched. This pair leaves other possible blind spots untested. |

### Revise the measurement

For **two** symbols with ordered records, add `"revision":[]` to the original plan. Complete both readings of any requested challenge first. Keep the original records, events and challenge. Submit the [example](revise.json). Even though the old pair matched, 15 expressions now fit. Save the forecasts before testing `BBBBAAAA`, then append an event in `revision` and resubmit the entire plan. Up to 12 measurements can follow this way. Failed or unknown controls do not eliminate rules.

Inspect `phase: "revision"`, the current top-level `status` and `next`. The old replay is in `prior`. A single fit is pending until two new matches. An optional `next.boundary` exhibits a rival outside the search that also fits every accepted observation. It does not count toward `count`. The [search limits and examples](revise.md) explain why even a successful retest can mislead. A tool call alone never measures the suggested trace.

### Expand a model

With two symbols, exact integer readings and a zero baseline for an empty trace, add `"expansion":[]` to an ordered plan. Retain all earlier attempts, including any completed pair and revision. Try the [thirteen-record example](expand.json). Record `next.prediction` before measuring `next.trace`, then append the controlled reading to `expansion`. Check the top-level status, derived terms, fresh retests and alternatives. A call only plans or replays a test.

After `survived`, freeze the plan to compare a rival. Supply one separate `contrast` record for `boundary.pattern` or the optional `runRival.trace`. Check `contrast.windows` and `contrast.rival` independently. Both predictions can fail. Earlier results remain under `prior`. See [the worked example, limits and Unicode demonstration](expand.md).

### Compare structures

Add `"structure":[]` to an ordered two-symbol plan. The [example](structure.json) has 26 readings. If calibration is incomplete, `next.predictions` is empty. Measure the requested single symbol first. Then save the proposed groups before measuring `next.trace`. Append each result with its control to `structure`. The earlier replay is in `prior`. Preserve any previous expansion and contrast. A control failure contributes no reading.

Inspect `families`, `examples`, `model`, `memory` and the top-level status. A memory witness compares the change after a common continuation. It constrains a deterministic model with cumulative output. It cannot identify the actual implementation. See [limits, retests and the UTF-16 example](structure.md).

## Audit variables

Call `audit_variables` on exact integer observations with [this plan](variables.md#minimal-example). The tool returns column names, one-based row numbers and counts. `status` describes the original records only. Inspect `solutions[].retest` separately. Pending means no repeated combination involved a new row. A field set can separate past collisions and still fail on the next observation.

## Discover rules

What follows 1, 2, 4, 8, 16? Pass the following arguments to `discover_rules`, using the [demo plan](discover/demo.json).

```json
{
  "plan": {
    "version": 1,
    "prefix": [1, 2, 4, 8, 16],
    "horizon": 6,
    "events": []
  }
}
```

The result is `open`. Doubling predicts **32**, while a polynomial matching the same five terms predicts **31**. The recommended `next` index is 6. Look at `candidates` for one representative formula per distinct forecast over the horizon. Each `predictions` object maps one-based indices to exact integer strings. `remaining` identifies surviving forecasts. The two values in `witness` illustrate how unrestricted continuations can disagree while fitting the known terms.

Keep the prefix and horizon fixed. Resubmit the complete plan with events in order. Try these alternative histories separately.

- **Test a prediction.** If a reliable independent source gives 32, use `"events":[{"index":6,"value":"32","source":"s1","control":"pass","independent":true}]`. This gives `narrowed`. One forecast survives the bounded search. Follow `next` to test it again.
- **Revise the search.** If the sixth term were 0 instead, both forecasts would fail. Change the event value to 0 and check `canExpand`. When true, append `{"expand":true}` once. This widens the rule families and refits on the available consecutive terms. Inspect `prior`, `fitThrough` and `refitSources`. The new fit starts at `confirmed: 0`. Test it on a fresh term.
- **Withdraw evidence.** If the source later proves unreliable, append `{"withdraw":"s1"}`. The tool recomputes the history. In the expansion example, the refit loses its basis and `history` records `invalid-expansion`.

`unsupported` means no rule in the search fits the prefix. `conflict` means later evidence excluded every candidate. `indistinguishable` means the remaining indices cannot distinguish the surviving forecasts. Check `purpose` for `distinguish` or `retest`. A null `next` means no further term is recommended.

For [a change in representation](discover/README.md#try-a-different-representation), use `{"expand":"adapt"}` instead of standard expansion. Try the prefix `[7,18,23,30,41,46,53,64,69]` with a six-term horizon. It starts unsupported. Using this event gives a forecast of 76 with `confirmed: 0`. Check `adapted` after a withdrawal.

See the [search bounds and source rules](discover/README.md#evidence-and-revision). A compatible reading can be the only post-fit test even if removing it restores no additional forecast. Inspect `confirmed` and `history` as well as `dependencies`.

Use 3–16 prefix integers of absolute value at most 1,000,000,000 and a horizon of 1–8 terms. Each future index can be tried once. Supply a safe integer, a decimal integer string of up to 60 digits without leading zeros, or `null` for missing evidence. Reuse a non-sensitive source ID for readings from the same source. Only independent readings with a `pass` control can exclude forecasts. A `fail` control invalidates the source. Use `unknown` for unchecked controls. The server accepts inline plans only and never executes user-supplied code.

## Compare hypotheses

A sensor reads 79. Reading it again could repeat the same error. An independent reference can distinguish an accurate sensor from one that reads two units low. Pass the following arguments to `compare_hypotheses`.

```json
{
  "plan": {
    "version": 1,
    "question": "Is the sensor reading low?",
    "hypotheses": [
      {"id": "accurate", "label": "The sensor is accurate"},
      {"id": "low", "label": "The sensor reads two units low"}
    ],
    "tests": [{
      "id": "reference", "label": "Read a calibrated meter",
      "source": "meter", "cost": 2, "independent": true,
      "predictions": {"accurate": [79, 79], "low": [81, 81]}
    }],
    "observations": []
  }
}
```

The first call returns `open` and `next: "reference"`. The tool only recommends a test. Run it separately, check its controls, then resubmit the entire plan. For an illustrative reading of 81 with a passing control, replace `observations` with `[{"test":"reference","control":"pass","value":[81,81]}]`. The result is `narrowed` with `remaining: ["low"]`. Check `history` to see which observation excluded `accurate`. Changing the control to `fail` restores both candidates. No state carries over between calls.

| Status | What to do |
|---|---|
| `open` | Inspect `ranking` and run the recommended `next` test if feasible. |
| `narrowed` | One candidate remains within this plan. Seek an independent replication and consider omitted alternatives. |
| `conflict` | No candidate fits all usable observations. Check the measurements and revise the hypotheses. |
| `indistinguishable` | Multiple candidates remain without a useful test left. Add a test with different predictions and an independent source. |

All four statuses are tool results with `isError: false`. Invalid plans return `isError: true`. Check `dependencies` for source IDs whose removal would restore at least one excluded candidate. Consider replicating those measurements independently.

- Send one inline `plan` object up to 65,536 UTF-8 bytes in compact JSON. Include 2–12 hypotheses, 1–32 tests and at most one observation per test. IDs start with an ASCII letter and allow letters, digits, dots, underscores and hyphens, up to 32 characters.
- For each test predict either inclusive numeric intervals or lists of possible categories for every hypothesis. Observe an interval (including measurement uncertainty), a single category or `null` for a missing result. In `ranking`, `guaranteed` and `possible` bound exclusions for an exact outcome within the remaining predictions. An uncertain interval can exclude fewer.
- Set `cost` to an integer from 1 to 1,000,000. Declare independence from the original evidence and reuse `source` IDs for shared sources. A failed control invalidates evidence from that source, including earlier readings. Use `unknown` until a control has been checked. The server cannot verify these declarations.

For a three-test example, pass the contents of [alarm.json](explore/alarm.json) as `plan`. The equivalent local command is `node bin/falsify-skill.mjs --explore --file docs/explore/alarm.json`.

### Check a threshold and withdraw evidence

Add `"target":{"tests":["reference"],"atLeast":80}` to the one-test plan above. Use only independent tests of **the same quantity at the same time and place**, in the same units, with identical numeric predictions for each hypothesis. Report hard bounds that must hold together. Ordinary confidence intervals do not give this guarantee. Numeric endpoints and `atLeast` must be between −9,007,199,254,740,991 and 9,007,199,254,740,991 inclusive.

The tool intersects accepted measurements from the listed tests. `target.decision` is `reached` if every possible value is at least the threshold, `below` if every value is lower, `unknown` if the bounds straddle the threshold or evidence is missing, and `inconsistent` if the bounds have no common value. Check `target.dependencies` for sources whose removal would change this decision.

- With a passing control, `[79.5,81]` leaves just `low`, yet the threshold is `unknown`. An exact `[80,80]` rules out both candidates and still gives `reached`.
- Top-level `next` recommends a test to distinguish explanations. When the threshold is `unknown`, `target.next` can recommend another measurement even with one candidate left. Each is `null` when it has no recommendation.
- If the meter later proves unreliable, keep the reading and append `{"withdraw":"meter"}` to `observations`. Resubmit the plan. The earlier reading becomes `invalid-source`, the withdrawal is logged as `withdrawn`, both candidates return, and the threshold becomes `unknown`. Use the source ID once, after a reading and before the source has been invalidated. A plan allows up to 64 readings and withdrawals combined.

## Check a report

Pass these **arguments** to `scan_report`. In JSON, use `\n` for a line break and `\t` for a tab.

```json
{
  "report": "signup: 30%",
  "evidence": "metric,count,total\nsignup,7,20"
}
```

The result has `status: "fail"`. In `results[0]`, `line` is 1, `evidence.evidenceLine` is 2 and `evidence.expectedPercent` is `"35%"`. Change the report to `signup: 35%` and it passes. Line numbers start at one, including blank lines and the source header.

- **`report`** is required. If the counts are already present, use `{"report":"Signups reached 7/20 (35%)."}`. The scanner rounds half up at the displayed precision, from zero to six decimal places.
- **`evidence`** is required with `pool`, `records` or `requireEvidence: true`. Supply CSV, TSV or one `name N/D` per line. By default, report and source metrics must match one to one by exact name. If the report gives counts, the scanner checks both raw counts against the source.
- **`requireEvidence`** defaults to `false`. Set it to `true` to [require an independent source](#require-an-independent-source) even when the report includes counts.
- **`baseline`** optionally supplies a previous approved report to [catch missing metrics](#catch-missing-metrics).
- **`pool`** optionally names the total metric to recompute from independent group counts. See [Check a combined percentage](#check-a-combined-percentage).
- **`records`** is an optional object that maps CSV or TSV columns for [counting individual samples](#count-individual-samples).
- `report`, `evidence` and `baseline` each accept up to 65,536 UTF-8 bytes. A report can contain up to 100 items, including unchecked items. Only these six arguments are accepted. Paths and URLs are treated as literal text.

| Scan status | How to act |
|---|---|
| `pass` | At least one recognized item and all checked items agree. Review missing claims, wording and source quality separately. |
| `fail` | A displayed percentage or source count disagrees. Inspect the indicated lines. |
| `incomplete` | Check the top-level or row-level `reason`. At least one check could not finish, or there were no items. Other items may still be wrong. |

All three are ordinary tool results with `isError: false`. For automation, require `status === "pass"`. Invalid tool arguments can set `isError: true`. Unknown tools and malformed requests produce protocol errors.

### Require an independent source

Before sharing a report, set `requireEvidence` to the JSON boolean `true`. For example, `signup: 7/20 (35%)` passes the default arithmetic check. The same report with `requireEvidence: true` and no source returns `incomplete` with a `source-required` gap. Add `"evidence": "signup 7/20"` from an independent export to complete the check. The scanner cannot verify where the export came from.

```json
{
  "report": "signup: 35%\nrenewal: 25%",
  "evidence": "signup 7/20\nrefund 3/4",
  "requireEvidence": true
}
```

This returns `incomplete` with an empty `results` array. The top-level `gaps` array identifies both problems. Report line 2 has no matching source (`unknown-id`, `line: 2`). Source line 2 has no matching report entry (`unused-id`, `evidenceLine: 2`). Check the names in both documents, supply the renewal counts and remove unrelated data from the export. Run the check again before relying on any percentage.

Check `gaps` whenever present, even if you omitted `requireEvidence`. A `missing-id` gap asks for a metric name. For `duplicate-id`, `firstLine` identifies the first report entry and `line` identifies the repeat. A `column` may narrow down the location.

For blank table cells, `missing-count` indicates a missing numerator, `missing-total` a missing denominator and `missing-counts` both. Use `line` and `evidenceLine` to locate the matching rows. MCP returns reason codes and positions only for gaps. It omits names, original text and any CSV template.

### Catch missing metrics

If a metric disappears from both the current report and its export, the two can still agree. Pass the previous approved report as `baseline` to check which metrics must appear.

```json
{
  "baseline": "signup: 30%\nrenewal: 25%",
  "report": "signup: 35%",
  "evidence": "signup 7/20",
  "requireEvidence": true
}
```

This returns `incomplete`. The gap `{"reason":"missing-metric","baselineLine":2}` points to renewal in the earlier report. If the current report has no percentages, both baseline lines are flagged. Restore the missing metric using current figures, then rerun the check.

Every baseline metric needs a unique name and a well-formed percentage. The tool uses these names without validating the previous report's arithmetic. Names must match exactly, including case. Updated values and new metrics are allowed. The baseline supplies no evidence and leaves `requireEvidence` unchanged. An empty, invalid or oversized baseline yields `baseline-empty`, `baseline-invalid` or `baseline-too-large`. Check `baselineLine` when available. MCP omits the earlier report's names and values.

### Check a combined percentage

Use `pool` when the report gives a total for at least two groups. Include the total alone or the total and **all** groups in the report. Every other metric in `evidence` counts as a group. Before combining counts, check that the groups cover the whole population, never overlap and use the same definitions. The scanner cannot verify these assumptions. A group name differing from the total only by case, spaces, underscores or hyphens yields `pool-conflict` to prevent double counting.

```json
{
  "report": "overall: 40%",
  "evidence": "metric,count,total\nalpha,1,5\nbeta,7,15",
  "pool": "overall"
}
```

This passes. The scanner adds the counts, giving `(1 + 7) / (5 + 15) = 8/20 = 40%`. Averaging the two group percentages would give about 33.3% and fail.

In `results[0].evidence`, `expected` is `"8/20"` and `expectedPercent` is `"40%"`. Each entry in `pool.parts` gives the group counts (`expected`) and source line (`evidenceLine`). Group and total names are omitted.

If you append `overall,2,5` to the source, the rate still equals 40% but both counts differ from the sums. The result is `fail`, with `pool.supplied` set to `"2/5"`, `pool.match` set to `false` and `evidenceLine` set to 4. These three fields appear only when the source includes the total. Use `overall,8,20` to pass. Omitting `evidence` when using `pool` yields `incomplete`.

### Count individual samples

Use `records` when each data row in `evidence` represents one sample. Set `id` and `outcome` to the corresponding column headers. Each sample ID must be unique across the entire table. Exclude subtotals and totals.

```json
{
  "report": "signup: 66.7%",
  "evidence": "visit,joined\nv1,1\nv2,0\nv3,1",
  "records": { "id": "visit", "outcome": "joined" }
}
```

Two of three visits resulted in signups. In `results[0].evidence`, `expected` is `"2/3"`, `records.lines` lists all sample lines `[2, 3, 4]` and `records.positiveLines` lists the signups `[2, 4]`. The count spans multiple lines, so there is no single `evidenceLine`. Without `group`, report exactly one named percentage and omit `pool`.

Outcomes default to the strings `"1"` and `"0"`. For custom values, supply both `yes` and `no`. Values are case-sensitive. With `group`, match every group to a report metric by name. Add `pool` to report the total alone or alongside all groups.

```json
{
  "report": "overall: 40%",
  "evidence": "visit,region,joined\nv1,east,Y\nv2,west,N\nv3,east,N\nv4,west,Y\nv5,west,N",
  "records": { "id": "visit", "outcome": "joined", "group": "region", "yes": "Y", "no": "N" },
  "pool": "overall"
}
```

The two groups contribute `1/2` and `1/3`, giving `2/5` overall. Each entry in `evidence.pool.parts` includes its own `records` line lists. A missing ID, duplicate ID or unknown outcome makes the scan `incomplete`. For a duplicate, `evidenceLine` identifies the repeated row and `firstLine` points to its first occurrence, even across groups.

Keep the file within 2,000 samples, 64 columns and 100 groups. Use one physical line per sample. Double quotes may enclose fields, with `""` for a literal quote. Headers and configured outcome values must be nonempty and at most 128 UTF-16 code units after trimming. No group may use the total name, including variants that differ only in case, spaces, underscores or hyphens.

## Privacy and protocol

All six tools run locally. The server has no network, file-reading tool, Lean backend or installation action. The client receives the original arguments and may log or send them to a model. Share only authorized data.

`design_measurement` returns the search result, including proposed traces, predictions and test history, which can reveal the supplied data. `audit_variables` returns field IDs, counts and row numbers. Use non-sensitive examples.

`discover_rules` omits the raw prefix and event values. **Derived formulas, integer predictions, witness values, rule IDs and source IDs are returned.** These can reveal or reproduce the original numbers. Use only non-sensitive data and IDs.

`compare_hypotheses` omits the question, labels, predictions, threshold and measurement values from replies. **Hypothesis, test and source IDs are returned**, along with decisions, reasons, costs and counts. Use non-sensitive IDs. Exclusions can reveal outcomes to someone with the plan. Supplying `target` reveals the threshold decision even when no hypothesis survives.

`scan_report` uses exact integer arithmetic. It omits report excerpts, metric names, sample IDs, column names, outcome labels and raw `input` fields from its replies. Counts, percentages, formulas and line numbers **are returned**. Anyone with the source can use `positiveLines` to identify positive outcomes. For a local review outside an agent, use the [offline editor](scan.html).

The server advertises only the [tools capability](https://modelcontextprotocol.io/specification/2025-11-25/server/tools). The client handles initialization and sends one UTF-8 JSON-RPC message per line, up to 1 MiB per incoming line. The first result block, `content[0].text`, is a readable summary.

| Negotiated version | Machine-readable result |
|---|---|
| `2025-11-25`, `2025-06-18` | `result.structuredContent` on the wire |
| `2025-03-26`, `2024-11-05` | Parse `result.content[1].text` as JSON |

An unknown version gets a proposal for `2025-11-25`. Only `2025-03-26` accepts batches, with at most 100 messages per batch.

## Test locally

From the repository root, run `node tests/mcp.mjs`. It launches real server processes and checks negotiation, tool calls, evidence lines, omitted text and recovery after malformed messages.

The following optional client example was tested with the [Python MCP SDK](https://github.com/modelcontextprotocol/python-sdk) (`mcp` 2.3.0). Run it from the repository root in an environment with that SDK available. The client uses Python’s universal newline reader to measure each suggested trace after printing the forecasts. It then simulates the matched challenge using a known triple-count rule. The printed `FAIL` at the end is the expected finding for a draft percentage.

```python
import asyncio
import io
import json
from pathlib import Path
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

def breaks(trace):
    text = trace.translate(str.maketrans("CLX", "\r\nx"))
    return io.StringIO(text, newline=None).read().count("\n")

async def main():
    server = StdioServerParameters(command="node", args=[str(Path("bin/mcp.mjs").resolve())])
    async with stdio_client(server) as (reader, writer):
        async with ClientSession(reader, writer) as client:
            await client.initialize()
            tools = await client.list_tools()
            assert [t.name for t in tools.tools] == ["scan_report", "compare_hypotheses", "discover_rules", "audit_variables", "design_measurement", "self_audit"]
            traces = {"version": 1, "alphabet": "CLX", "events": [],
                      "records": [{"trace": t, "value": breaks(t)} for t in ["CL", "LC"]]}
            for _ in range(5):
                design = await client.call_tool("design_measurement", {"plan": traces})
                print(design.content[0].text, flush=True)
                data = design.structured_content
                if data["status"] == "survived" or data["next"] is None:
                    break
                trace = data["next"]["trace"]
                if [breaks(t) for t in ["X", "CL", "LC"]] != [0, 1, 2]:
                    raise ValueError("Newline controls failed")
                reading = breaks(trace)
                print(trace, reading)
                traces["events"].append({"trace": trace, "control": "pass", "value": reading})
            assert data["status"] == "survived" and data["candidates"] == ["+C+L-CL"]
            pair = json.loads(Path("docs/measure-challenge.json").read_text(encoding="utf-8"))
            for _ in range(3):
                result = await client.call_tool("design_measurement", {"plan": pair})
                print(result.content[0].text, flush=True)
                trace = result.structured_content["challenge"]["nextTrace"]
                if trace is None:
                    break
                # Simulated process. Count overlapping occurrences.
                value = sum(trace.startswith(word, i) for word in ("BB", "BBB") for i in range(len(trace)))
                pair["challenge"].append({"trace": trace, "control": "pass", "value": value})
            assert result.structured_content["status"] == "family-refuted"
            pair["revision"] = []
            for _ in range(5):
                result = await client.call_tool("design_measurement", {"plan": pair})
                print(result.content[0].text, flush=True)
                data = result.structured_content
                if data["status"] == "survived" or data["next"] is None:
                    break
                trace = data["next"]["trace"]
                value = sum(trace.startswith(word, i) for word in ("BB", "BBB") for i in range(len(trace)))
                pair["revision"].append({"trace": trace, "control": "pass", "value": value})
            assert data["rule"] == "+BB+BBB" and data["retests"] == 2
            assert data["prior"]["status"] == "family-refuted"
            study = json.loads(Path("docs/expand.json").read_text(encoding="utf-8"))
            for _ in range(65):
                result = await client.call_tool("design_measurement", {"plan": study})
                data = result.structured_content
                if data["status"] == "survived" or data["next"] is None:
                    break
                trace = data["next"]["trace"]
                print(trace, "prediction", data["next"]["prediction"], flush=True)
                value = sum(trace.startswith(w, i) for w in ("A", "ABABA") for i in range(len(trace)))
                study["expansion"].append({"trace": trace, "control": "pass", "value": value})
            assert data["status"] == "survived" and data["retests"] == 2
            assert data["terms"] == [{"pattern":"A","weight":1},{"pattern":"ABABA","weight":1}]
            trace = data["boundary"]["pattern"]
            print(data["boundary"], flush=True)
            value = sum(trace.startswith(w, i) for w in ("A", "ABABA") for i in range(len(trace)))
            study["contrast"] = {"trace": trace, "control": "pass", "value": value}
            result = await client.call_tool("design_measurement", {"plan": study})
            assert result.structured_content["status"] == "windows-matched"
            print(result.content[0].text)
            structure = json.loads(Path("docs/structure.json").read_text(encoding="utf-8"))
            for _ in range(5):
                result = await client.call_tool("design_measurement", {"plan": structure})
                data = result.structured_content
                print(result.content[0].text, flush=True)
                if data["status"] == "survived" or data["next"] is None:
                    break
                trace = data["next"]["trace"]
                if trace == "ABAA":
                    assert [p["value"] for p in data["next"]["predictions"]] == [3, 4]
                # Simulate a non-overlapping prefix and suffix condition.
                value = trace.count("A") + int(len(trace) >= 4 and trace.startswith("AB") and trace.endswith("AA"))
                structure["structure"].append({"trace": trace, "control": "pass", "value": value})
            assert data["status"] == "survived" and data["retests"] == 2
            assert data["model"]["kind"] == "ends" and data["model"]["pattern"] == "AB|AA"
            demo = json.loads(Path("docs/discover/demo.json").read_text(encoding="utf-8"))
            rules = await client.call_tool("discover_rules", {"plan": demo})
            assert rules.structured_content["next"] == 6
            print(rules.content[0].text)
            plan = json.loads(Path("docs/explore/alarm.json").read_text(encoding="utf-8"))
            comparison = await client.call_tool("compare_hypotheses", {"plan": plan})
            assert comparison.structured_content["status"] == "open"
            print(comparison.content[0].text)
            result = await client.call_tool("scan_report", {
                "report": "signup: 30%",
                "evidence": "metric,count,total\nsignup,7,20",
            })
            data = result.structured_content
            assert data["status"] == "fail"
            assert data["results"][0]["evidence"]["expectedPercent"] == "35%"
            print(result.content[0].text)
            audit = await client.call_tool("self_audit", {"plan": {
                "cases": [{"id":"valid","text":"Signup 1200 people\nSignup: 8%","evidence":"Signup 1200/15000","expected":"pass"}],
                "mutations": [{"id":"count-edit","text":"Signup 999 people\nSignup: 8%","evidence":"Signup 1200/15000","expected":"fail","mutationType":"unbound-body-count"}],
            }})
            assert audit.structured_content["status"] == "fail"
            assert audit.structured_content["summary"]["missedErrors"] == 1
            print(audit.content[0].text)

asyncio.run(main())
```

## 中文

智能体可以用 [`design_measurement`](#设计新测法) 从有序记录里寻找计数规律，设计下一次检验。也可以调用 [`audit_variables`](variables.md#中文) 检查同一组输入有不同输出时还缺哪些字段。也可以调用 `discover_rules` 为整数数列提出不同规律，调用 `compare_hypotheses` 比较解释、选择下一项检验，也可以调用 `scan_report` 检查报告中的百分比。调用 `self_audit` 可以用冻结的正确对照和故意错误检查检查器本身。六项工具都在本地运行，需要 Node.js 16+ 和包含 `bin/mcp.mjs` 的项目目录，无需安装 npm 依赖。

### 检查器自审

当问题变成“检查器能否发现它应该发现的错误”时，调用 `self_audit`。先独立冻结正确对照和故意错误，再把至少一条 `expected: "pass"` 的正确记录放入 `cases`，把至少一条 `expected: "fail"` 的故意错误放入 `mutations`。只把错误放在 `cases` 里不能完成自审。每条记录使用非敏感的 `text`，可以附带独立的 `evidence`，并填写预期结果和可选的 `mutationType`。

自审只把 `text` 和 `evidence` 传给检查器。`expected`、`mutationType` 和 `baseCase` 不会暴露给 checker。阅读 `summary.missedErrors`、`falseAlarms`、`unavailable` 和 `unresolved`，再判断结果。`summary.missedErrors` 是全部漏检数量，`blindSpots[].missed` 是按变异类别分组的数量。`mutationType` 是提交者提供的标签，如果多个字段可能同时变化，应使用成对对照和独立证据。`blindSpots` 会按类别汇总漏检并建议新的对照。`pass` 只说明提供的对照和变异类别已通过，不能证明底层事实为真。

### 手动连接

客户端以标准输入输出方式启动 `node bin/mcp.mjs`。请按客户端类型选择[上面的 JSON 或 Codex TOML 配置](#connect-a-client)，把 Node 和脚本路径都换成本机绝对路径。用 `node -p "process.execPath"` 查看 Node 路径。Windows 可以直接使用示例中的正斜杠，含空格的路径仍是一个参数。

Codex 的个人配置默认位于 `~/.codex/config.toml`，Windows 下为 `%USERPROFILE%\.codex\config.toml`。已有 `[mcp_servers.falsify]` 时更新原表即可。服务不会自动修改配置。重新加载客户端后，应能看到 `scan_report`、`compare_hypotheses`、`discover_rules`、`audit_variables`、`design_measurement` 和 `self_audit`。直接启动脚本时，终端会静默等待协议消息。

### 设计新测法

把回车、换行、普通字符分别记作 `C`、`L`、`X`。调用 `design_measurement` 时先传入[第一个示例](#design-a-measurement)。两条记录都是一次回车、一次换行，实际读到的换行次数却不同。工具会返回 `need-traces`。从总次数无法还原顺序，需要找回原记录或重新采集。

如果原记录确为 `CL` 和 `LC`，再传第二个示例。返回 `open`，两个最简公式都统计相邻的 `LC`，一个再加 `C` 的次数，另一个再加 `L` 的次数。先记下它们对 `next.trace` 的不同预测，再另行实测并检查对照。每次将对应的 `trace`、`control` 和 `value` 作为一条事件追加到 `events`，重交完整计划。对照通过（`pass`）时须有整数读数。对照失败（`fail`）或未经检查（`unknown`）时可以用 `null` 表示缺失。

工具只设计检验、回放已有读数。搜索范围见[测量说明](measure.md#中文)。在本机运行换行实验请用 `node bin/falsify-skill.mjs --measure breaks`。

#### 挑战测法本身

只有一条最简规律时，保留原计划的 `records` 和 `events`，增加 `"challenge": []` 再提交。工具选出两个长度为 8 的序列。每种符号和相邻符号对出现的次数完全相同，连续三个符号的组合次数有变化。先记下共同预测 `challenge.prediction`，再按 `challenge.nextTrace` 的顺序测量，将包含 `trace`、`control` 和 `value` 的读数依次追加到 `challenge`。

将[示例](measure-challenge.json)作为 `plan`。模拟过程按允许重叠的方式统计 `BB` 和 `BBB` 的次数并相加。当前规律只数 `BB`，两次都预测 2。模拟读数为 2 和 3。按[英文示例](#challenge-the-measurement-method)回放后，顶层 `status` 变为 `family-refuted`。任何只用原有计数的确定性函数都无法区分这两项输入。`prior` 保留挑战前的历史结论，顶层 `next` 为 `null`。

只要一次可信读数与预测不符就可以推翻该规律（`rule-refuted`），要推翻整类测法则需两次可信读数不同。把第二次对照改成 `fail`，结果为 `inconclusive`。两次可信读数都符合预测时返回 `challenge-matched`，仍可能有其他盲区。

### 重新寻找测法

有序记录只含两种符号时，向原计划加入 `"revision":[]`。若已发起配对挑战，先完成两次记录。把[示例](revise.json)作为 `plan` 提交，保留旧的 `records`、`events` 和 `challenge`。新测量按 `next.trace` 的顺序追加到 `revision`，最多 12 次。新搜索的结论见最外层 `status`，原结果保留在 `prior`。只剩一条公式还要重新复测两次。`next.boundary` 可展示范围外的竞争公式。参见[检验边界和操作示例](revise.md#中文)。

### 从错例推导新项

如果有序输入只含两个符号，读数是可靠的整数，且空输入读数为零，可以在原计划中加入 `"expansion":[]`。保留历次尝试和已经完成的配对检验。试用[十三条记录](expand.json)，先记下 `next.prediction`，再测量 `next.trace`，把带有对照结果的读数追加到 `expansion`。工具只规划或回放检验。

通过两次新复测后，可固定计划，再对 `boundary.pattern` 或 `runRival.trace` 进行一次独立测量。把读数放入 `contrast`，分别查看两个解释的结果。两种预测都可能被推翻。详见[完整示例和限制](expand.md#中文)。

### 比较不同结构

给双符号有序计划增加 `"structure":[]`，[示例](structure.json)包含 26 条旧记录。单字校准时还没有预测。之后先记录 `next.predictions`，再测 `next.trace`。把带有对照结果的读数依次追加到 `structure`，保留已有的全部尝试。当前结论看顶层状态，`prior` 只是历史。查看 `memory` 可以核对相同后续输入在两个前缀之后分别产生的增量。详见[候选范围和 UTF-16 实测](structure.md#中文)。

### 发现数列规律

若 `canExpand` 为真，用 `{"expand":"adapt"}` 代替普通扩展可以额外检验增量、上下限和比例。试试前缀 `[7,18,23,30,41,46,53,64,69]`，向后看六项。初始搜索未找到规律，更换描述方式后预测 76，复测次数仍为零。

[搜索范围与证据规则](discover/README.md#中文)说明了如何处理复测。同一来源的多次命中不能算独立复核。即使 `dependencies` 为空，撤回来源仍可能使 `confirmed` 降为零。

1、2、4、8、16 的下一项是什么？把[示例计划](discover/demo.json)放入 `plan`，调用 `discover_rules`。

```json
{"plan":{"version":1,"prefix":[1,2,4,8,16],"horizon":6,"events":[]}}
```

首次返回 `open`。每次翻倍的规则预测 **32**，同样符合前五项的一个多项式预测 **31**。`next` 建议查看第 6 项。`candidates` 为预测期内每组不同的预测保留一个代表公式，`predictions` 以从 1 开始的项号为键，精确整数以字符串返回。`remaining` 列出仍符合证据的规则编号。`witness` 的两个数值说明，放开规则范围后，符合已知数据的数列仍能在下一处取不同的值。

保持前缀和预测期不变，按顺序添加事件，每次都提交完整计划。下面两种假设情景可以分别试跑。

- **检验预测。** 假设可靠的独立来源给出 32，填入 `"events":[{"index":6,"value":"32","source":"s1","control":"pass","independent":true}]`。结果为 `narrowed`，当前搜索范围内只剩一种预测。继续用 `next` 建议的新项复核。
- **修正规则并撤回证据。** 假设第 6 项为 0，两个预测都会落空。将事件里的值改为 0，确认 `canExpand` 为真后，追加一次 `{"expand":true}`。工具扩大搜索范围，用已有的连续项重新拟合。查看 `prior`、`fitThrough` 和 `refitSources`。新拟合的 `confirmed` 从 0 开始，需要新数据检验。如果后来发现来源不可靠，追加 `{"withdraw":"s1"}`。工具重新计算，原来的拟合失去依据，`history` 会记录 `invalid-expansion`。

`unsupported` 表示搜索范围内没有规则符合前缀，`conflict` 表示后续证据排除了所有候选，`indistinguishable` 表示剩余项无法区分候选。`purpose` 为 `distinguish` 时要区分预测，为 `retest` 时要复核预测。`next` 为空表示没有建议的新项。

前缀含 3 至 16 个绝对值不超过 1,000,000,000 的整数，向后预测 1 至 8 项。每个未来项号只能试一次。观测值可用安全整数、最多 60 位且无前导零的十进制整数字符串，缺测时用 `null`。同源数据复用同一非敏感编号。只有独立且对照 `pass` 的有效观测才能排除候选。对照 `fail` 会使该来源失效，未核实时用 `unknown`。服务仅接受内联计划，不执行输入中的代码。

### 比较假设

传感器显示 79。用它再测一次，可能重复同样的误差。要区分“读数准确”和“读数偏低 2 个单位”，可以先写下两种解释对独立仪表读数的预测，再向 `compare_hypotheses` 传入以下参数。

```json
{
  "plan": {
    "version": 1,
    "question": "传感器读数偏低吗？",
    "hypotheses": [
      {"id": "accurate", "label": "读数准确"},
      {"id": "low", "label": "读数偏低 2 个单位"}
    ],
    "tests": [{
      "id": "reference", "label": "用已校准的独立仪表测量",
      "source": "meter", "cost": 2, "independent": true,
      "predictions": {"accurate": [79, 79], "low": [81, 81]}
    }],
    "observations": []
  }
}
```

首次调用返回 `open`，`next` 推荐 `reference`。工具不会执行实验。完成测量并核对对照结果后，请重新提交完整计划。假设测得 81 且对照通过，把 `observations` 改为 `[{"test":"reference","control":"pass","value":[81,81]}]`。结果是 `narrowed`，仅剩 `low`。查看 `history` 可知哪项证据排除了 `accurate`。如果对照失败，将 `control` 改成 `fail` 再算，两个候选都会恢复。服务不保存上次调用的状态。

| 状态 | 下一步 |
|---|---|
| `open` | 查看 `ranking`，评估并执行 `next` 建议的检验。 |
| `narrowed` | 当前计划中只剩一个候选。仍要独立复核，并考虑遗漏的解释。 |
| `conflict` | 没有候选能解释所有可用观测。复核测量并修正假设。 |
| `indistinguishable` | 现有检验已无法进一步区分候选。请增加来源独立且预测不同的检验。 |

以上状态均为正常返回，`isError` 为 `false`。计划无效时 `isError` 为 `true`。请关注 `dependencies` 中的来源编号。单独撤掉其中任一来源的全部证据，就会恢复至少一个已排除的候选。可优先独立复核这些测量。

- 仅传内联的 `plan` 对象，紧凑 JSON 最多 65,536 个 UTF-8 字节。每份计划含 2 至 12 个假设、1 至 32 项检验，每项最多一条观测。编号以英文字母开头，可含英文字母、数字、点、下划线和短横线，最多 32 个字符。
- 每项检验须为全部假设给出预测，统一使用数值闭区间或类别列表。观测值可以是包含测量误差的区间、单个类别，缺测时用 `null`。`ranking` 中的 `guaranteed` 和 `possible` 对应落在剩余预测内的精确结果最少和最多能排除几个候选。有误差的区间可能排除得更少。
- `cost` 取 1 至 1,000,000 的整数。请如实声明检验是否独立于原始证据，同源检验使用相同的 `source`。一旦对照失败，该来源的证据全部失效，包括之前的读数。未核实对照时用 `unknown`。工具无法自行核实这些声明。

还可以把 [alarm.json](explore/alarm.json) 的内容放入 `plan`，比较三项检验。对应的本地命令是 `node bin/falsify-skill.mjs --explore --file docs/explore/alarm.json`。

### 判断阈值与撤回证据

给上面的单项检验计划加上 `"target":{"tests":["reference"],"atLeast":80}`。只选取独立测量**同一时间、同一地点、同一个量**的检验，单位要一致，各项检验对同一假设的数值预测也要相同。区间必须是能同时成立的硬边界。普通置信区间没有这种保证。数值端点和 `atLeast` 的绝对值均不得超过 9,007,199,254,740,991。

工具对所列检验中可采信的测量区间取交集。`target.decision` 为 `reached` 表示所有可能值都达到阈值，`below` 表示全部低于阈值，`unknown` 表示范围跨越阈值或缺少证据，`inconsistent` 表示没有共同取值。单独移除 `target.dependencies` 列出的任一来源，阈值判断就会改变。

- 假设对照通过，测得 `[79.5,81]` 后只剩 `low`，阈值判断仍为 `unknown`。如果精确测得 `[80,80]`，两个候选都被排除，但仍可判断 `reached`。
- 顶层 `next` 推荐能区分解释的检验。阈值判断为 `unknown` 时，即使只剩一个候选，`target.next` 仍可能推荐另一次测量。两项各自在没有建议时返回 `null`。
- 如果后来发现仪表不可靠，保留原来的读数，在 `observations` 末尾追加 `{"withdraw":"meter"}`，再提交完整计划。原读数标记为 `invalid-source`，撤回记录为 `withdrawn`，两个候选恢复，阈值判断变为 `unknown`。请填写来源编号。每个来源只能在已有读数且尚未失效时撤回一次。读数和撤回记录合计最多 64 条。

### 核对报告

报告正文用 `report` 传入，独立计数或逐条记录用 `evidence` 传入。JSON 中的 `\n` 表示换行，`\t` 表示制表符。

```json
{
  "report": "注册：30%",
  "evidence": "指标\t数量\t总数\n注册\t7\t20"
}
```

本例返回 `fail`。报告第 1 行对应计数第 2 行，7/20 应为 **35%**。可在首项 `results[0]` 查看 `line`、`evidence.evidenceLine` 和 `evidence.expectedPercent`。把正文改成“注册：35%”后即可通过。行号从 1 开始，空行和表头也计入。

- 报告已写明计数时，可直接传 `{"report":"注册 7/20（35%）。"}`。按显示的 0 至 6 位小数四舍五入。
- 独立计数支持 CSV、TSV 或每行一个“名称 N/D”。默认要求报告和来源中的指标名称一一对应，区分大小写。若报告也提供了计数，会核对原始分子和分母。
- 可用 `pool` 指定需要重算的合计指标，或用 `records` 对象指定逐条记录的列名。使用其中任一参数时都须提供 `evidence`，否则返回 `incomplete`。
- `requireEvidence` 默认为 `false`。设为 `true` 时，即使报告写明了分子和分母，也要提供独立来源。
- 可选的 `baseline` 用于传入上一份已核准的报告，检查本期是否遗漏指标。
- `report`、`evidence` 和 `baseline` 各自最多 65,536 个 UTF-8 字节。每份报告最多 100 项，包含未核验项。只接受这六个参数，路径和网址会按普通文本处理。

`pass` 表示至少识别一项且全部通过。`fail` 表示百分比或原始计数不符。`incomplete` 表示没有可查项或核验不完整，请查看报告或行内的 `reason`，其他行仍可能有错。三种状态都属于正常工具返回，`isError` 均为 `false`。自动流程应明确检查 `status === "pass"`。工具无法判断是否漏写了指标、正文是否准确或数据是否真实。

### 交付前检查独立证据

交付报告前，可把 `requireEvidence` 设为 JSON 布尔值 `true`。例如，“注册：7/20（35%）”默认可以通过算术检查。要求独立证据时，如果没有提供来源，就会返回 `incomplete`，并列出 `source-required`。可从独立导出的数据中取出 `"evidence": "注册 7/20"` 再核对。数据来源是否独立仍需人工确认。

```json
{
  "report": "注册：35%\n续订：25%",
  "evidence": "注册 7/20\n退款 3/4",
  "requireEvidence": true
}
```

本例返回 `incomplete`，`results` 为空数组。顶层 `gaps` 同时列出两处问题。报告第 2 行的续订没有对应计数（`unknown-id`，`line: 2`），来源第 2 行的退款没有对应报告项（`unused-id`，`evidenceLine: 2`）。先核对两边的名称，补上续订计数，移除导出表里无关的行，再重新核验。

即使没有设置 `requireEvidence`，只要回复中有 `gaps`，也应逐项核对。`missing-id` 提示需要补上指标名。`duplicate-id` 用 `firstLine` 和 `line` 分别标出指标在报告中首次出现和重复出现的行号。部分缺项还会提供列号 `column`。

计数表留空时，`missing-count` 表示缺分子，`missing-total` 表示缺分母，`missing-counts` 表示两者都缺。可用 `line` 和 `evidenceLine` 分别定位报告和来源中的对应行。MCP 的缺项只包含原因代码和位置，回复省略指标名、原文和 CSV 模板。

### 检查两边同时遗漏的指标

如果本期报告和导出表同时漏掉一个指标，两边仍然可能完全相符。把上一份已核准的报告放入 `baseline`，即可检查本期应保留哪些指标。

```json
{
  "baseline": "注册：30%\n续订：25%",
  "report": "注册：35%",
  "evidence": "注册 7/20",
  "requireEvidence": true
}
```

本例返回 `incomplete`。`gaps` 中的 `{"reason":"missing-metric","baselineLine":2}` 指向基准报告第 2 行的续订指标。若本期报告没有任何百分比，基准报告的两行都会被列出。请用本期数据补齐遗漏指标后重新核对。

基准报告的每个百分比须格式有效且有唯一名称。工具提取指标名，不审核上期计算是否正确。核对时按名称精确匹配，区分大小写，允许更新数值和新增指标。上期数据不参与本期计数，传入 `baseline` 也不会自动开启 `requireEvidence`。基准报告为空、无效或超出大小限制时，分别返回 `baseline-empty`、`baseline-invalid` 或 `baseline-too-large`。如有 `baselineLine`，可据此定位。MCP 回复省略基准报告中的名称和数值。

### 核对合计比例

报告可以只写合计，也可以同时列出合计和**全部分组**。独立计数中除合计外的每个指标都算作一个分组，至少需要两组。请先确认各组互不重叠、覆盖完整且统计口径一致，这些条件需要人工核实。为防止重复计数，分组名与合计名仅大小写、空格、下划线或短横线不同时，会提示 `pool-conflict`。

```json
{
  "report": "合计：40%",
  "evidence": "指标,数量,总数\n甲组,1,5\n乙组,7,15",
  "pool": "合计"
}
```

本例通过。分子、分母分别相加，得到 `(1 + 7) / (5 + 15) = 8/20 = 40%`。若直接平均两组百分比，得到的约 33.3% 会核对失败。

在 `results[0].evidence` 中，`expected` 为 `"8/20"`，`expectedPercent` 为 `"40%"`。`pool.parts` 的每一项保留分组计数 `expected` 和来源行号 `evidenceLine`。回复省略分组名和合计指标名。

如果在独立计数末尾追加一行 `合计,2,5`，比例仍是 40%，但原始计数与求和结果不符，返回 `fail`。此时 `pool.supplied` 为 `"2/5"`，`pool.match` 为 `false`，合计的 `evidenceLine` 为 4。只有来源提供合计时才有这三个字段。改成 `合计,8,20` 即可通过。

### 从逐条记录计数

若 `evidence` 的 CSV 或 TSV 每行代表一个样本，可在 `records` 对象中用 `id` 和 `outcome` 分别指定编号列和结果列的表头。编号必须全表唯一，表中不能包含小计或合计行。

```json
{
  "report": "注册：66.7%",
  "evidence": "访问编号,是否注册\nv1,1\nv2,0\nv3,1",
  "records": { "id": "访问编号", "outcome": "是否注册" }
}
```

三次访问中有两次注册。在 `results[0].evidence` 中，`expected` 为 `"2/3"`，`records.lines` 列出全部样本行 `[2, 3, 4]`，`records.positiveLines` 列出注册行 `[2, 4]`。计数来自多条记录，因此没有单独的 `evidenceLine`。不填 `group` 时，报告只能包含一个有名称的百分比，且不能使用 `pool`。

结果值默认为字符串 `"1"` 和 `"0"`。自定义时须同时提供 `yes` 和 `no`，区分大小写。用 `group` 指定分组列后，报告需逐一列出各组的比例，名称要与组名一致。加上 `pool` 后，可只写合计，也可写合计和全部分组。

```json
{
  "report": "合计：40%",
  "evidence": "访问编号,地区,是否注册\nv1,东区,是\nv2,西区,否\nv3,东区,否\nv4,西区,是\nv5,西区,否",
  "records": { "id": "访问编号", "outcome": "是否注册", "group": "地区", "yes": "是", "no": "否" },
  "pool": "合计"
}
```

两组分别为 `1/2` 和 `1/3`，合计 `2/5`。`evidence.pool.parts` 的每一项都用 `records` 保留本组的样本行号和注册行号。编号缺失、编号重复或结果值无法识别时，返回 `incomplete`。即使编号跨组重复，也会用 `evidenceLine` 标出重复行，`firstLine` 标出首次出现的行。

每份表格最多 2,000 条样本、64 列、100 组。每条样本占一行，字段可用双引号包裹，内部的双引号写成 `""`。列名和配置的结果值去掉首尾空白后须非空，最多 128 个 UTF-16 代码单元。组名不能与合计指标名相同，也不能仅有大小写、空格、下划线或短横线的差异。

### 隐私、协议与测试

六项工具只读，不联网、不按参数读取文件、不调用 Lean，也不安装软件。客户端能看到完整参数，也可能将其记录或发送给模型。请只提供获准使用的数据。

`design_measurement` 返回建议测试的序列、预测和检验记录，可能透露原始数据。`audit_variables` 返回字段编号、计数和行号。请用非敏感样例。

`discover_rules` 的回复省略原始前缀和事件值，**会返回推导公式、整数预测、`witness` 数值、规则编号和来源编号**。这些信息可能透露原始数字，甚至足以还原数据。请只使用不敏感的数值和编号。

`compare_hypotheses` 的回复省略问题原文、标签、预测、阈值和观测值，**会返回假设、检验和来源的编号**，以及判断、原因、成本和数量。请使用不含敏感信息的编号。持有计划的人可能从排除记录推断观测结果。提供 `target` 后，即使没有候选保留，回复仍会透露是否达到阈值。

`scan_report` 的回复省略报告原文、指标名、样本编号、列名、结果标签和原始 `input` 字段，**仍会返回计数、百分比、算式和行号**。持有原表的人可通过 `positiveLines` 查出哪些样本符合条件。需要在智能体之外核对时，可使用[离线页面](scan.html)。

每行一条 UTF-8 JSON-RPC 消息，输入每行最多 1 MiB。各版本的 `content[0].text` 都是可读摘要。`2025-11-25` 和 `2025-06-18` 可读取 `result.structuredContent`，`2025-03-26` 和 `2024-11-05` 可将 `result.content[1].text` 解析为 JSON。仅 `2025-03-26` 接受批量消息，每批最多 100 条。

在仓库根目录运行 `node tests/mcp.mjs`，可用真实子进程验证握手、调用、行号、输出范围和异常消息后的恢复。[上方 Python 示例](#test-locally)已用 MCP Python SDK 2.3.0 实测。示例先打印预测，再用 Python 通用换行模式实际读入建议序列。最后打印 `FAIL` 表示正确识别出了报告里的错误百分比。
