// falsify-core — rule-based falsification coach (no LLM).
// Shared by the falsify CLI (falsify-skill) and usable by any script.
// This is a heuristic template, NOT a judgment engine. The full protocol lives in SKILL.md.

export const RED_FLAGS = [
  "显然", "明显", "肯定", "一定", "就是", "毫无疑问", "明摆着", "不用说", "大家都知道", "不可能",
  "obviously", "certainly", "definitely", "surely", "clearly", "of course", "no doubt",
  "always", "never", "guaranteed", "best", "fastest", "the only",
];
export const OBS_WORDS = [
  "快", "慢", "延迟", "崩溃", "错误", "报错", "响应", "耗时", "成本", "收入", "数量", "涨", "跌",
  "%", "秒", "分钟", "小时", "天", "次", "并发", "用户", "吞吐", "内存", "CPU",
  "fast", "slow", "latency", "crash", "error", "seconds", "percent", "users", "memory", "cpu", "ms", "gb",
];
export const INCIDENT_WORDS = ["事故", "宕机", "崩溃", "服务中断", "服务不可用", "紧急", "degrad", "outage", "down", "incident"];
export const NUDGE_WORDS = ["大概", "约", "粗略", "估算", "差不多", "ballpark", "rough", "roughly", "approximately", "about how much"];
export const SIMPLE_WORDS = ["几点", "现在时间", "天气", "是谁", "哪年", "what time", "weather", "who is"];
const HIGH_STAKES = [
  "medication", "medications", "medicine", "medicines", "dose", "doses", "dosage", "dosages", "medical", "security", "production", "prod",
  "药物", "用药", "吃药", "服药", "剂量", "医疗", "安全", "生产", "线上",
];

// English keywords match whole words; Chinese keywords remain substring hints.
function mentions(text, word) {
  // These short hints also appear in unrelated words or phrases.
  if (word === "约") return /约\s*(?:为|需|有|要|在)?\s*(?:\d|[零一二两三四五六七八九十百千万亿几]|多少|多久|多大)/.test(text);
  if (word === "down") return /\b(?:is|are|went|gone|still|currently|service|site|server|system|api|production|prod|app|website|network|database)\s+down\b|^down[!.? ]*$/i.test(text);
  if (word === "ms" || word === "gb") return new RegExp("(?:\\b|\\d)" + word + "\\b", "i").test(text);
  if (/^[a-z ]+$/i.test(word)) {
    const pattern = word === "degrad" ? "degrad[a-z]*" : word;
    return new RegExp("\\b" + pattern + "\\b", "i").test(text);
  }
  return text.includes(word);
}

function langOf(text) {
  return /[\u4e00-\u9fff]/.test(text) ? "zh" : "en";
}

// ANSI escapes carry no meaning for matching, and an escape such as "\u001b[31m"
// ends in a word character that defeats \b boundaries. Strip them before matching only.
function stripAnsi(text) {
  return text.replace(/\u001b\[[0-9;?]*[ -\/]*[@-~]/g, "");
}

export function modeRoute(text) {
  const t = stripAnsi(text).toLowerCase();
  const estimate = NUDGE_WORDS.some(w => mentions(t, w));
  const highStakes = HIGH_STAKES.some(w => mentions(t, w));
  // Production context alone is not an active failure. An explicit incident
  // still takes priority even when the question asks for a recovery estimate.
  if (INCIDENT_WORDS.some(w => mentions(t, w)))
    return {
      mode: "Incident（事故）",
      zh: "线上事故 → 比较可逆缓解与等待的风险后先稳住，再证伪效果。协议禁止在事故里先跑完整分析。",
      en: "Live incident → compare the harm of waiting with a reversible mitigation, then stabilize, then verify. The protocol forbids running the full analysis mid-incident.",
    };
  if (estimate && !highStakes)
    return {
      mode: "Nudge（估算）",
      zh: "低风险估算 → 先说明估算结果和关键假设，必要时追问一到三个关键问题。",
      en: "Low-stakes estimate → give the estimate and its main assumption, then ask one to three focused questions if useful.",
    };
  if (!highStakes && SIMPLE_WORDS.some(w => mentions(t, w)))
    return {
      mode: "Simple（简单）",
      zh: "简单事实问题 → 直接答，协议不触发。",
      en: "Simple factual question → answer directly, protocol does not fire.",
    };
  return {
    mode: "Depth（深度）",
    zh: "建议先核验证据。若缺少关键条件，请先一次问清。",
    en: "Check the evidence first. If key inputs are missing, ask for them together.",
  };
}

export function checkClaim(text) {
  const lang = langOf(text);
  const t = stripAnsi(text).toLowerCase();
  const flags = RED_FLAGS.filter(w => mentions(t, w));
  const obs = OBS_WORDS.filter(w => mentions(t, w));
  const route = modeRoute(text);
  const short = text.trim().length < 12;
  const checks = [
    { key: "axiomatize", done: false },
    { key: "hypothesize", done: false },
    { key: "adversarialize", done: false },
    { key: "verify", done: false },
    { key: "converge", done: false },
  ];
  const missing = checks.filter(c => !c.done).length;

  return {
    lang,
    claim: text,
    redFlags: flags,
    observableMentions: obs,
    route: route.mode,
    routeNoteZh: route.zh,
    routeNoteEn: route.en,
    isShort: short,
    stagesApplicable: route.mode.startsWith("Depth"),
    // Legacy placeholders for JSON consumers. No completion check is performed.
    fiveStages: checks,
    missingCount: missing,
  };
}
