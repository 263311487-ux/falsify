// Generate assets/falsify-demo.svg from the installed CLI entry point.
// Usage: node scripts/generate-demo-svg.mjs > /dev/null (writes assets/falsify-demo.svg)
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const out = join(__dirname, "..", "assets", "falsify-demo.svg");

const claim = "接口延迟升到 200ms，显然是缓存失效了。";
const cli = join(__dirname, "..", "bin", "falsify-skill.mjs");

// terminal palette
const P = {
  bg: "#0d1117", win: "#161b22", border: "#30363d",
  dotR: "#ff5f57", dotY: "#febc2e", dotG: "#28c840",
  title: "#8b949e", prompt: "#3fb950", cmd: "#e6edf3", quote: "#79c0ff",
  red: "#f85149", green: "#3fb950", yellow: "#d29922", cyan: "#58a6ff",
  gray: "#8b949e", white: "#e6edf3", dim: "#6e7681",
};

const lines = [];

lines.push({ t: "$ node bin/falsify-skill.mjs " + JSON.stringify(claim), c: "cmdline" });
lines.push({});
const output = execFileSync(process.execPath, [cli, "--no-color", claim], { encoding: "utf8" });
for (const t of output.trimEnd().split(/\r?\n/)) {
  const c = t.startsWith("Depth") ? "cyan" : t.startsWith("绝对化") ? "redbold" :
    t.startsWith("测试未运行") ? "gray" : t === "五项核验问题" ? "bold" : "plain";
  lines.push({ t, c });
}

// measure width: CJK = 2 units, ASCII = 1 unit
const unit = (ch) => (ch.charCodeAt(0) > 0x2e7f ? 2 : 1);
const lineUnits = (s) => [...s].reduce((a, c) => a + unit(c), 0);
const maxW = Math.max(...lines.filter(l => l.t).map(l => lineUnits(l.t)), 50);
const CHAR_W = 7.6; // px per ASCII unit at font-size 13
const fontPx = 13;
const lineH = 19;
const padX = 22;
const winTop = 34;
const topPad = 26;
const width = Math.round(padX * 2 + maxW * CHAR_W + 20);
const height = Math.round(winTop + topPad + lines.reduce((h, l) => h + (l.t ? lineH : 6), 0) + 26);

const color = (c) =>
  c === "cmdline" ? P.cmd :
  c === "bold" ? P.white :
  c === "dim" ? P.dim :
  c === "line" ? P.border :
  c === "redbold" ? P.red :
  c === "gray" ? P.gray :
  c === "cyan" ? P.cyan :
  c === "white" ? P.white :
  c === "plain" ? P.white : P.white;

function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

let y = winTop + topPad;
const body = [];
for (const l of lines) {
  if (!l.t) { y += 6; continue; }
  const t = esc(l.t);
  let fill = color(l.c);
  let weight = l.c === "bold" || l.c === "redbold" ? "600" : "400";
  // cmdline: green prompt + white command
  if (l.c === "cmdline") {
    const dollar = esc("$ ");
    const rest = esc(l.t.slice(2));
    body.push(`  <text x="${padX}" y="${y}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="${fontPx}" fill="${P.prompt}" font-weight="600">${dollar}</text>`);
    body.push(`  <text x="${padX + 15}" y="${y}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="${fontPx}" fill="${P.white}">${rest}</text>`);
  } else {
    body.push(`  <text x="${padX}" y="${y}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="${fontPx}" fill="${fill}" font-weight="${weight}">${t}</text>`);
  }
  y += lineH;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="falsify terminal demo">
  <rect width="${width}" height="${height}" fill="${P.bg}"/>
  <!-- window chrome -->
  <rect x="0" y="0" width="${width}" height="${winTop}" fill="${P.win}"/>
  <circle cx="16" cy="17" r="6" fill="${P.dotR}"/>
  <circle cx="34" cy="17" r="6" fill="${P.dotY}"/>
  <circle cx="52" cy="17" r="6" fill="${P.dotG}"/>
  <text x="${width / 2}" y="22" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="12" fill="${P.title}">falsify — zsh</text>
  ${body.join("\n")}
</svg>
`;

writeFileSync(out, svg, "utf-8");
console.log("wrote", out, `${width}x${height}`);
