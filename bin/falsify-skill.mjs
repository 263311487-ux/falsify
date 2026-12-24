#!/usr/bin/env node
// falsify-skill — install the falsify skill AND coach claims through the protocol.
//   falsify-skill                    → interactive: paste a claim, get the five-stage check
//   falsify-skill "<claim>"          → analyze one claim
//   falsify-skill --json "<claim>"   → machine-readable analysis
//   falsify-skill --install          → install SKILL.md into agent skill directories
//   falsify-skill --check           → check an assertion or marked report on stdin
//   falsify-skill --demo             → run through the built-in examples

import { readFileSync } from "node:fs";
import { runHost, installLegacy } from "./host-cli.mjs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { checkClaim } from "./falsify-core.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));

const NO_COLOR = Object.prototype.hasOwnProperty.call(process.env, "NO_COLOR") || !process.stdout.isTTY || process.argv.includes("--no-color");
const C = NO_COLOR
  ? { reset: "", dim: "", red: "", green: "", yellow: "", cyan: "", bold: "" }
  : { reset: "\x1b[0m", dim: "\x1b[2m", red: "\x1b[31m", green: "\x1b[32m", yellow: "\x1b[33m", cyan: "\x1b[36m", bold: "\x1b[1m" };

const STAGES = {
  axiomatize: {
    zh: "事实 · 哪些有原始记录？哪些仍是假设或转述？",
    en: "Facts · Which claims have records? Which are assumptions or hearsay?",
  },
  hypothesize: {
    zh: "预测 · 在什么条件下应观察到什么？先写下拒绝条件。",
    en: "Prediction · What should happen under which conditions? Set a rejection rule first.",
  },
  adversarialize: {
    zh: "反证 · 最强的其他解释是什么？哪项观测能区分两者？如果记录完全相同，什么隐情会改变决策？",
    en: "Challenge · What is the strongest alternative? Which observation would distinguish it? Could the same record call for a different action?",
  },
  verify: {
    zh: "验证 · 记录测试或来源和实际观测。能抓住已知错误、放过正确对照吗？独立复核前先隐藏答案。",
    en: "Verification · Record the test or source and result. Can it catch a known error and preserve a valid control? Withhold answers until independent review.",
  },
  converge: {
    zh: "结论 · 依据证据选择保留、修订或暂缓判断。保留失败记录，用新证据复测。",
    en: "Decision · Keep, revise or defer the claim. Preserve failures and retest with fresh evidence.",
  },
};

function install() {
  try { installLegacy(); }
  catch (e) { console.error("Installation failed: " + e.message); process.exitCode = 1; }
}

function render(r) {
  const zh = r.lang === "zh";
  const L = (z, e) => (zh ? z : e);
  const claim = r.claim.trim();
  const lines = [];

  // header
  lines.push(`${C.bold}falsify — ${L("证伪教练", "falsification coach")}${C.reset}`);
  lines.push(`${C.dim}${L("没有可证伪的假设，就没有结论。", "No verdict without a falsifiable hypothesis.")}${C.reset}`);
  lines.push(C.dim + "─".repeat(48) + C.reset);

  lines.push(`${C.cyan}${r.route}${C.reset} · ${zh ? r.routeNoteZh : r.routeNoteEn}`);
  if (!r.stagesApplicable) {
    lines.push(L("请核对实际情境。关键词提示无法替你作答。", "Check the context. Keyword hints cannot answer the question for you."));
    return lines.join("\n");
  }

  const chars = Array.from(claim);
  const cut = chars.length > 70 ? chars.slice(0, 67).join("") + "…" : claim;
  lines.push(`\n${L("待核查", "Claim")} · ${C.bold}${cut}${C.reset}`);
  if (r.redFlags.length) {
    lines.push(`${C.yellow}${L("绝对化用词", "Certainty cues")} · ${r.redFlags.join(" / ")}${C.reset}`);
  }
  if (r.observableMentions.length) {
    lines.push(`${L("观测线索", "Measurement cues")} · ${r.observableMentions.join(" / ")}`);
  }

  lines.push(`\n${C.bold}${L("五项核验问题", "Five checks")}${C.reset}`);
  for (const [index, stage] of r.fiveStages.entries()) {
    lines.push(`${index + 1}. ${STAGES[stage.key][r.lang]}`);
  }
  lines.push("\n" + L(
    "测试未运行。教练只提供核验提示，未查证事实或评分。",
    "Tests not run. This coach provides prompts only. It has not checked facts or assigned a score.",
  ));
  return lines.join("\n");
}

async function interactive() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log(`${C.bold}falsify — ${C.reset}${C.dim}${"证伪教练。贴一句你正准备下的结论，回车开始。"}${C.reset}\n`);
  const ask = () => new Promise(res => rl.question(`${C.cyan}> ${C.reset}`, res));
  let first = true;
  for (;;) {
    const text = first ? await ask() : await ask();
    first = false;
    const t = text.trim();
    if (!t) { rl.close(); break; }
    if (t === "q" || t === "quit" || t === "exit") { rl.close(); break; }
    if (t === "install") { install(); continue; }
    console.log("\n" + render(checkClaim(t)) + "\n");
  }
}

const HELP = `Usage: falsify-skill [--json] [--no-color] [--] <claim>
       falsify-skill --hosts [--json]
       falsify-skill --host ID [--project PATH | --user] [--install | --check] [--json]
       falsify-skill --host ID --mcp | --prompt zh|en
       falsify-skill --probe [--json]
       falsify-skill --measure (breaks | decode | segments | utf16 | --file PLAN.json) [--json]
       falsify-skill --variables (bytes | --file PLAN.json) [--json]
       falsify-skill --discover [--file PLAN.json | "1,2,4,8,16"] [--json] [--far]
       falsify-skill --discover bytes [--json] | template | append PLAN EVENT
       falsify-skill --explore [--file PLAN.json] [--json]
       falsify-skill --explore template | challenge PLAN | freeze PLAN | append SNAPSHOT OBSERVATION
       falsify-skill --explore revise SNAPSHOT FRESH_PLAN
       falsify-skill --trial [--json]
       falsify-skill --trial seal PLAN | questions PLAN | form SHEET | observe SHEET | record SHEET
       falsify-skill --trial score PLAN SEAL OBSERVATIONS REVIEW
       falsify-skill --audit [--json] [--file PLAN.json]
       falsify-skill --self-audit --file PLAN.json [--json]
       falsify-skill --mutate [--steps N] [--json | --plan] [--file PLAN.json]
       falsify-skill --review [--json] [--file PATH | <report>]
       falsify-skill --scan [--json] [--lean] [--file PATH | <report>]
       falsify-skill --change [--json] [--file PATH | <change>]
       falsify-skill --check [--json] [--lean] [--file PATH | <comparison>]

  Omit the text to read stdin. Use -- before text that looks like an option.
  With no mode, the coach suggests checks. It does not verify a claim.

  --discover Generate competing rules from 3–16 integer observations.
             Use --far for a distant retest after a match when forecasts agree.
             0 one forecast group with a match since fit, 1 conflict or error,
             2 unresolved or untested. See docs/discover/README.md.
  --explore  Compare rival predictions and choose a distinguishing observation.
             Exit 0 for a single survivor with any requested threshold resolved,
             1 for conflict or invalid input, 2 otherwise. Use --file - for stdin.
             Challenge runs synthetic checks and compares all initial rival pairs.
             Freeze, append and revise emit snapshots. See docs/explore/README.md.
  --trial    Replay the public study, or separate questions, observations and review.
             Keep the plan and seal private. Use - for one UTF-8 JSON input on stdin.
             Individual stages emit JSON. See docs/trial/README.md.
  --mutate   Test your controls against deliberate faults and search for counterexamples.
             --steps N limits each search to 0–32 pairs (default 32).
             Use 0 to measure the input plan alone.
             --plan prints the revised controls for --audit. --json prints the study.
             Supply a local plan via --file or stdin. Empty stdin selects built-ins.
             Exit 0 when all applicable faults are exposed, 2 if unresolved,
             1 on a wrong original verdict or invalid input. See docs/audit/mutations.md.
  --audit    Challenge the checkers with known errors and valid controls.
             With --file or piped JSON, score a custom plan or recorded observations.
             Empty stdin without --file runs the built-in controls.
             Exit 0 for controls met, 1 for a contradiction, 2 for incomplete.
             Extra probes are reported separately. See docs/audit/README.md.
  --review   Compare counts and rates or check one annual financial change.
             falsify-skill --review --file docs/review/refunds-en.txt
             See docs/review/README.md for supported English and Chinese.
  --scan     Check displayed percentages in prose and Markdown tables.
             falsify-skill --scan "7/20 (35%)"
             For a percentage without counts, supply a separate source.
             falsify-skill --scan --file report.md --evidence counts.csv
             See docs/scan.md for supported formats.
  --check    Compare rates or check marked comparisons in a report.
             falsify-skill --check "8/800 = 10/1000"
             See docs/report.md for supported formats.
  --change   Check relative changes, one per line. See docs/finance/README.md.
             falsify-skill --change "28,000 -> 11,000 = 154.55%"
             This example fails (exit 1). The change is -60.71%.
  --file PATH  Read a local audit plan or report instead of stdin.
             For --mutate or --audit, --file - requires a nonempty piped plan.
  --evidence FILE  Match named metrics to CSV, TSV or plain text counts.
  --baseline FILE  Require every named metric from a previous report in --scan. Previous values are ignored.
  --require-evidence  Require independent evidence for every --scan claim, even with counts in the report.
  --records --id COLUMN --outcome COLUMN  Count individual CSV/TSV rows with --scan --evidence FILE.
             Optional --group COLUMN, --yes VALUE --no VALUE (default 1 and 0). See docs/records/README.md.
  --pool NAME  Recompute one named total from all other groups in --scan --evidence FILE.
  --lean     Check rates or channel totals with local Lean 4. Supports --json.
             See docs/cohorts.md for tables and docs/thresholds.md for common shares.
             See docs/weights.md for minimum shares across 2-6 channels.
  --against <statement>  Check a labeled translation against the original text before --lean.
  --demo     Local examples, no API key
  --hosts    List supported skill locations, stdio formats and evidence levels.
  --host     Preview one destination. Defaults to the current project.
             --check compares the files (2 if different or missing).
             --mcp prints a snippet without editing the client. --prompt prints text.
  --measure  Design counting rules from ordered traces and suggest a new test.
             Use breaks for a line reader, decode for URL decoding with revision,
             segments for graphemes, utf16 for byte alignment or --file - for an inline plan.
             Add "structure":[] to test position, global and state rules. See docs/structure.md.
             Add "expansion":[] to derive weighted terms. See docs/expand.md.
             Exit 0 for a completed search. See docs/measure.md.
  --variables Find equal inputs with different exact outputs. Retest minimal
             field sets on new data. Use --file - for stdin. Exit 0 for a
             completed audit, even on conflict. See docs/variables.md.
  --probe    Test six bundled tools locally. No AI client or model is invoked.
  --install  With --host, install only there. Alone, install to both legacy user
             locations for Codex and Claude Code. Existing destinations are preserved.
  -v, --version  Print the installed package version
  -h, --help     Show this help

  For --scan, --change, --review and --check, exit codes are 0 passed, 1 failed, 2 incomplete.
  Invalid arguments exit 1 and write to stderr. Standalone --lean exits 0
  for both proved and refuted claims. Use --check to flag false comparisons.`;
async function readStdin(byteLimit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > byteLimit) break;
  }
  return Buffer.concat(chunks);
}

async function main() {
  const flags = new Set(), words = [];
  let literal = false, statement, evidencePath, reportPath, poolName, baselinePath, steps;
  const mapping = {};
  const args = process.argv.slice(2);
  if (args[0] === "--host" || args[0] === "--hosts") return runHost(args);
  if (args[0] === "--measure") {
    if (args.length===2 && ["--help","-h"].includes(args[1])) return console.log(HELP);
    const {runMeasure} = await import("./measure-cli.mjs");
    return runMeasure(args.slice(1), readStdin);
  }
  if (args[0] === "--variables") {
    if (args.length===2 && ["--help","-h"].includes(args[1])) return console.log(HELP);
    const {runVariables} = await import("./variables-cli.mjs");
    return runVariables(args.slice(1), readStdin);
  }
  if (args[0] === "--probe") {
    const {runProbe} = await import("./probe.mjs");
    return runProbe(args.slice(1));
  }
  if (args[0] === "--self-audit") {
    const { runSelfAudit, renderSelfAudit } = await import("./self-audit.mjs");
    const { scanReport } = await import("./scan.mjs");
    const { byteLimit, readLocalFile } = await import("./evidence.mjs");
    let file, json = false;
    if (args.length === 2 && ["--help", "-h"].includes(args[1])) return console.log(HELP);
    for (let i = 1; i < args.length; i++) {
      if (args[i] === "--json" && !json) json = true;
      else if (args[i] === "--file" && file === undefined && args[i + 1]) file = args[++i];
      else throw Error("invalid --self-audit arguments");
    }
    let input = "";
    if (file !== undefined && file !== "-") input = readLocalFile(file, 'document');
    else if (file === "-" || !process.stdin.isTTY) input = await readStdin(byteLimit);
    else throw Error("--self-audit requires --file or piped JSON");
    if (input?.reason || !Buffer.isBuffer(input) || input.length > byteLimit)
      throw Error("Cannot read the self-audit plan. Use local UTF-8 JSON up to 65,536 bytes.");
    try { input = new TextDecoder("utf-8", { fatal:true }).decode(input); }
    catch { throw Error("Invalid UTF-8 self-audit plan."); }
    if (!input.trim()) throw Error("empty self-audit plan");
    let plan;
    try { plan = JSON.parse(input); } catch { throw Error("invalid self-audit JSON"); }
    if (!plan || typeof plan !== "object" || Array.isArray(plan) ||
        Object.keys(plan).some(key => !["cases", "mutations"].includes(key)) ||
        !Array.isArray(plan.cases) || !Array.isArray(plan.mutations))
      throw Error("self-audit JSON requires cases and mutations arrays");
    const result = runSelfAudit({ ...plan, checker: (text, evidence) => {
      const report = scanReport(text, undefined, evidence);
      if (report.status === 'incomplete') return 'abstain';
      return report.status;
    }});
    console.log(json ? JSON.stringify(result, null, 2) : renderSelfAudit(result));
    process.exitCode = result.status === 'pass' ? 0 : result.status === 'fail' ? 1 : 2;
    return;
  }
  if (args[0] === "--discover") {
    if (args.length === 2 && ["--help","-h"].includes(args[1])) return console.log(HELP);
    const {runDiscover} = await import("./discover-cli.mjs");
    return runDiscover(args.slice(1), readStdin);
  }
  if (args[0] === "--explore") {
    if (args.length === 2 && ["--help","-h"].includes(args[1])) return console.log(HELP);
    const {runExplore} = await import("./explore-cli.mjs");
    return runExplore(args.slice(1), readStdin);
  }
  if (args[0] === "--trial") {
    if (args.length === 2 && ["--help","-h"].includes(args[1])) return console.log(HELP);
    const {runTrial} = await import("./trial-cli.mjs");
    return runTrial(args.slice(1),readStdin);
  }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!literal && arg === "--steps") {
      if (steps !== undefined || !/^(?:[0-9]|[12]\d|3[0-2])$/.test(args[i+1]))
        throw new Error("--steps requires one integer from 0 to 32");
      steps = Number(args[++i]);
      continue;
    }
    if (!literal && arg === "--file") {
      if (reportPath !== undefined || !args[i + 1]?.trim() || args[i + 1].startsWith("--"))
        throw new Error("--file requires one file path");
      reportPath = args[++i];
      continue;
    }
    if (!literal && arg === "--baseline") {
      if (baselinePath !== undefined || !args[i+1]?.trim() || args[i+1].startsWith("--"))
        throw new Error("--baseline requires one reference report path");
      baselinePath = args[++i];
      continue;
    }
    if (!literal && arg === "--evidence") {
      if (evidencePath !== undefined || !args[i + 1]?.trim() || args[i + 1].startsWith("--"))
        throw new Error("--evidence requires one file path");
      evidencePath = args[++i];
      continue;
    }
    if (!literal && ["--id", "--outcome", "--group", "--yes", "--no"].includes(arg)) {
      const key = arg.slice(2);
      if (mapping[key] !== undefined || !args[i + 1]?.trim() || args[i + 1].startsWith("--"))
        throw new Error(arg + " requires one value");
      mapping[key] = args[++i];
      continue;
    }
    if (!literal && arg === "--require-evidence") {
      if (flags.has(arg)) throw new Error("Use --require-evidence once");
      flags.add(arg);
      continue;
    }
    if (!literal && arg === "--records") {
      if (flags.has(arg)) throw new Error("Use --records once");
      flags.add(arg);
      continue;
    }
    if (!literal && arg === "--pool") {
      if (poolName !== undefined || !args[i + 1]?.trim() || args[i + 1].startsWith("--"))
        throw new Error("--pool requires one total metric name");
      poolName = args[++i];
      continue;
    }
    if (!literal && arg === "--against") {
      if (statement !== undefined || !args[i + 1]?.trim() || args[i + 1].startsWith("--"))
        throw new Error("--against requires one nonempty statement");
      statement = args[++i];
      continue;
    }
    if (arg === "--" && !literal) { literal = true; continue; }
    if (!literal && (arg === "-h" || arg === "-v")) {
      flags.add(arg === "-h" ? "--help" : "--version");
      continue;
    }
    // A mistyped flag must not become prose and silently drop a requested check.
    // Keep negative numbers and Markdown bullets as text. -- escapes literal flags.
    if (!literal && /^(?:-|[–—−－]{1,2})[A-Za-z]/.test(arg))
      throw new Error("Unknown option: " + arg + ". Use two hyphens for long options or -- before literal text.");
    if (!literal && arg.startsWith("--")) {
      if (!["--help", "--version", "--json", "--install", "--demo", "--no-color", "--lean", "--check", "--scan", "--change", "--review", "--audit", "--mutate", "--plan"].includes(arg)) throw new Error("Unknown option: " + arg);
      if ((arg === "--change" || arg === "--review" || arg === "--audit") && flags.has(arg)) throw new Error("Use " + arg + " once");
      flags.add(arg);
    } else words.push(arg);
  }
  const scan = flags.has("--scan");
  const change = flags.has("--change");
  const review = flags.has("--review");
  const audit = flags.has("--audit");
  const mutate = flags.has("--mutate");
  if (!mutate && (flags.has("--plan") || steps !== undefined))
    throw new Error("--steps and --plan require --mutate");
  const checking = audit || mutate || scan || change || review || flags.has("--check");
  if ([mutate, audit, scan, change, review, flags.has("--check")].filter(Boolean).length > 1)
    throw new Error("Choose only one of --mutate, --audit, --scan, --check, --review or --change");
  if ((change || review) && (flags.has("--lean") || evidencePath !== undefined))
    throw new Error((change ? "--change" : "--review") + " does not accept --lean or --evidence");
  if (flags.has("--help") || flags.has("--version")) {
    const help = flags.has("--help");
    const allowed = help ? ["--help", "--scan", "--check", "--change", "--review", "--audit", "--mutate", "--no-color"] : ["--version", "--no-color"];
    // Only bare flags can request information. Reject positional text, files
    // and all operations before printing anything or returning a successful exit.
    if (args.length !== flags.size || [...flags].some(flag => !allowed.includes(flag)))
      throw new Error(help ? "Use --help alone or with --mutate, --audit, --scan, --change, --review or --check" : "Use --version alone");
    console.log(help ? HELP : JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf8")).version);
    return;
  }
  if (audit || mutate) {
    const options = ["--audit", "--mutate", "--json", "--no-color", "--plan"];
    const n = flags.size + (reportPath === undefined ? 0 : 2) + (steps === undefined ? 0 : 2);
    if (args.length !== n || [...flags].some(f => !options.includes(f)) ||
        (flags.has("--plan") && flags.has("--json")))
      throw new Error("Check --help for valid audit and mutation options");
    const { runAudit, renderAudit } = await import("./audit.mjs");
    const { byteLimit, readLocalFile } = await import("./evidence.mjs");
    const raw = reportPath !== undefined && reportPath !== "-" ? readLocalFile(reportPath, "document") :
      process.stdin.isTTY ? undefined : await readStdin(byteLimit);
    if (reportPath === "-" && !raw?.length) throw new Error("Expected a nonempty audit plan on stdin.");
    let plan;
    if (reportPath !== undefined || raw?.length) {
      if (raw.reason || raw.length > byteLimit)
        throw new Error("Cannot read the audit plan. Use local UTF-8 JSON up to 65,536 bytes.");
      try {
        plan = JSON.parse(new TextDecoder("utf-8", { fatal:true }).decode(raw));
      } catch { throw new Error("Invalid UTF-8 or JSON in audit plan."); }
    }
    const mode = mutate ? await import("./mutate.mjs") : null;
    const report = mutate ? mode.mutationStudy(plan,steps) : runAudit(plan);
    process.exitCode = { pass:0, fail:1, incomplete:2 }[report.status];
    if (flags.has("--plan")) {
      if (report.reason || report.variants.some(r => r.problem)) {
        console.error("Original controls need review. Run --mutate without --plan.");
        return;
      }
      if (report.status !== "pass")
        console.error("Partial plan. Some faults are still undetected. Check with --mutate --steps 0.");
      const data = JSON.stringify(mode.mutationPlan(report));
      if (Buffer.byteLength(data+"\n") > byteLimit) throw new Error("Plan exceeds 65,536 bytes.");
      console.log(data);
    } else console.log(flags.has("--json") ? JSON.stringify(report,null,2) :
      mutate ? mode.renderMutations(report) : renderAudit(report));
    return;
  }
  if (baselinePath !== undefined && !scan) throw new Error("--baseline requires --scan");
  const requireEvidence = flags.has("--require-evidence");
  if (requireEvidence && !scan) throw new Error("--require-evidence requires --scan");
  const records = flags.has("--records") ? mapping : undefined;
  if (records) {
    const { recordMapping } = await import("./records.mjs");
    if (!scan || evidencePath === undefined) throw new Error("--records requires --scan and --evidence FILE");
    if (!recordMapping(records))
      throw new Error("--records requires distinct --id and --outcome columns, optional --group and paired, distinct --yes and --no values (1–128 characters each)");
    if (poolName !== undefined && !records.group) throw new Error("--pool requires --group with --records");
  } else if (Object.keys(mapping).length) throw new Error("Column and outcome options require --records");
  if (poolName !== undefined && (!scan || evidencePath === undefined))
    throw new Error("--pool requires --scan and --evidence FILE");
  if (reportPath !== undefined && (!checking || words.length))
    throw new Error("--file requires --scan, --change, --review or --check without a positional claim");
  if (evidencePath !== undefined && !checking) throw new Error("--evidence requires --check or --scan");
  if (statement !== undefined && !flags.has("--lean")) throw new Error("--against requires --lean");
  const modes = ["--json", "--install", "--demo"].filter(f => flags.has(f));
  if (checking && (statement !== undefined || modes.some(f => f !== "--json")))
    throw new Error("--scan, --change, --review and --check cannot be combined with --against, --install or --demo");
  if (flags.has("--lean") && modes.some(f => f !== "--json")) throw new Error("--lean accepts only --json and --no-color");
  if (modes.length > 1) throw new Error("Choose only one of --json, --install, --demo");
  if (modes.some(f => f !== "--json") && words.length) throw new Error("This option does not accept a claim");
  if (flags.has("--install")) { install(); return; }
  if (flags.has("--demo")) {
    for (const claim of ["接口延迟升到 200ms，显然是缓存失效了。", "The new feature is definitely working", "API 肯定能扛住 10 万并发请求。"]) console.log(render(checkClaim(claim)));
    return;
  }
  if (checking) {
    const { byteLimit, readEvidence, readLocalFile } = await import("./evidence.mjs");
    const mode = review ? await import("./review.mjs") : change ? await import("./change.mjs") :
      scan ? await import("./scan.mjs") : await import("./report.mjs");
    let text = words.join(" ");
    if (reportPath !== undefined) text = readLocalFile(reportPath, 'document');
    else if (!words.length && !process.stdin.isTTY) text = await readStdin(byteLimit);
    const lean = flags.has("--lean") ? await import("./lean-rate.mjs") : undefined;
    const evidence = evidencePath === undefined ? undefined : readEvidence(evidencePath);
    const baseline = baselinePath === undefined ? undefined : readLocalFile(baselinePath, 'baseline');
    const report = review ? mode.reviewReport(text) : change ? mode.checkChanges(text) :
      scan ? mode.scanReport(text, lean?.verifyDisplay, evidence, poolName, records, requireEvidence, baseline) :
      mode.checkReport(text, lean?.verifyRate, evidence);
    const render = review ? mode.renderReview : change ? mode.renderChanges : scan ? mode.renderScan : mode.renderReport;
    const zh = text.length <= byteLimit && /[\u4e00-\u9fff]/.test(text);
    console.log(flags.has("--json") ? JSON.stringify(report, null, 2) : render(report, zh));
    process.exitCode = { pass: 0, fail: 1, incomplete: 2 }[report.status];
    return;
  }
  let claim = words.join(" ").trim();
  if (!words.length && !process.stdin.isTTY) claim = readFileSync(0, "utf8").trim();
  if (!claim) {
    if (flags.has("--lean") || flags.has("--json") || !process.stdin.isTTY) throw new Error("empty input: provide a claim as an argument or on stdin");
    await interactive(); return;
  }
  if (statement !== undefined) {
    const { verifyStatement, renderStatement } = await import("./claim-alignment.mjs");
    const report = verifyStatement(statement, claim);
    console.log(flags.has("--json") ? JSON.stringify(report, null, 2) : renderStatement(report));
    process.exitCode = report.checked ? 0 : 2;
    return;
  }
  if (flags.has("--lean")) {
    const { verifyRate, renderRate } = await import("./lean-rate.mjs");
    const report = verifyRate(claim);
    console.log(flags.has("--json") ? JSON.stringify(report, null, 2) : renderRate(report));
    process.exitCode = report.checked ? 0 : 2;
    return;
  }
  const result = checkClaim(claim);
  console.log(flags.has("--json") ? JSON.stringify(result, null, 2) : render(result));
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
