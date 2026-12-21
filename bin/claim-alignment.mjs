// Two small grammars. Only arithmetic rebuilt from the statement reaches Lean.
import { verifyRate, renderRate } from './lean-rate.mjs';

const operators = new Map([
  ['低于', '<'], ['严格低于', '<'], ['lower than', '<'],
  ['不高于', '≤'], ['no higher than', '≤'], ['at most', '≤'],
  ['等于', '='], ['equal to', '='],
  ['不低于', '≥'], ['no lower than', '≥'], ['at least', '≥'],
  ['高于', '>'], ['严格高于', '>'], ['higher than', '>'],
]);
const reverse = { '<': '>', '≤': '≥', '=': '=', '≥': '≤', '>': '<' };
const metric = word => /^(失败|failure|failures)$/i.test(word) ? 'failure' : 'success';
const count = value => BigInt(value).toString();
const ratio = x => x.events + '/' + x.total;
const term = x => x.event + '(' + x.group + ':' + ratio(x) + ')';
const describe = x => term(x.left) + ' ' + x.operator + ' ' + term(x.right);
const unsupported = reason => ({ alignment: 'unsupported', reason });

// Keep each group bound to the original counts even when fractions reduce to the same value.
function observation(text, zh) {
  const rate = zh ? /^([A-Z])组(失败|成功)率为(\d{1,30})\/(\d{1,30})$/ :
    /^group ([a-z]) (failure|success) rate was (\d{1,30})\/(\d{1,30})$/i;
  const request = zh ? /^([A-Z])组有(\d{1,30})次请求，其中(\d{1,30})次(成功|失败)$/ :
    /^group ([a-z]) had (\d{1,30}) (failures?|success(?:es)?) in (\d{1,30}) requests?$/i;
  const m = rate.exec(text);
  if (m) return field(m[1], metric(m[2]), m[3], m[4]);
  const r = request.exec(text);
  if (r) return zh ? field(r[1], metric(r[4]), r[3], r[2]) : field(r[1], metric(r[3]), r[2], r[4]);
}

function field(group, event, events, total) {
  return { group: group.toUpperCase(), event, events: count(events), total: count(total) };
}

function parseStatement(statement) {
  if (typeof statement !== 'string' || statement.length > 512) return unsupported('unsupported-source');
  const text = statement.trim().replace(/[ \t]+/g, ' ');
  const zh = text.includes('组');
  const parts = zh ? text.replace(/。$/, '').split(/。|，(?=[A-Z]组)/) : text.replace(/\.$/, '').split('. ');
  if (parts.length !== 3) return unsupported('unsupported-source');
  const [a,b] = parts.slice(0, 2).map(s => observation(s.trim(), zh));
  const relation = zh ? /^([A-Z])组(成功|失败)率([\u4e00-\u9fff]+)([A-Z])组$/ :
    /^group ([a-z]) (failure|success) rate was ([a-z ]+) group ([a-z])$/i;
  const m = relation.exec(parts[2].trim());
  const operator = operators.get(m?.[3].toLowerCase());
  if (!a || !b || !operator) return unsupported('unsupported-source');
  if (a.event !== b.event || metric(m[2]) !== a.event) return unsupported('inconsistent-event');
  const groups = new Map([[a.group, a], [b.group, b]]);
  const left = groups.get(m[1].toUpperCase()), right = groups.get(m[4].toUpperCase());
  if (!left || !right || left === right) return unsupported('ambiguous-groups');
  if (a.total === '0' || b.total === '0') return unsupported('zero-denominator');
  if ([a,b].some(x => BigInt(x.events) > BigInt(x.total))) return unsupported('events-exceed-total');
  return { left, operator, right };
}

function parseTranslation(text) {
  if (typeof text !== 'string' || text.length > 256) return;
  const m = /^(failure|success)\(([A-Z]):(\d{1,30})\/(\d{1,30})\) *(<=|>=|[<=>≤≥]) *(failure|success)\(([A-Z]):(\d{1,30})\/(\d{1,30})\)$/.exec(text.trim());
  if (!m) return;
  return {
    left: field(m[2], m[1], m[3], m[4]),
    operator: m[5].replace('<=', '≤').replace('>=', '≥'),
    right: field(m[7], m[6], m[8], m[9]),
  };
}

export function align(statement, translation) {
  const original = parseStatement(statement);
  if (original.reason) return original;
  const normalized = describe(original);
  const candidate = parseTranslation(translation);
  if (!candidate) return { ...unsupported('unsupported-candidate'), normalized };
  const mirrored = original.left.group === candidate.right.group && original.right.group === candidate.left.group;
  const comparison = mirrored
    ? { left: candidate.right, right: candidate.left, operator: reverse[candidate.operator] }
    : candidate;
  const differences = [];
  for (const side of ['left', 'right']) {
    for (const key of ['group', 'event', 'events', 'total']) {
      if (original[side][key] !== comparison[side][key]) differences.push(side + '.' + key);
    }
  }
  if (original.operator !== comparison.operator) differences.push('operator');
  const details = { normalized, mirrored, differences };
  if (differences.length) return { ...details, alignment: 'mismatch', reason: 'mismatch' };
  return { ...details, alignment: 'matched',
    arithmetic: ratio(original.left) + ' ' + original.operator + ' ' + ratio(original.right) };
}

export function verifyStatement(statement, translation, run) {
  const alignment = align(statement, translation);
  const details = { statement, translation, ...alignment };
  if (alignment.alignment !== 'matched') return { ...details, checked: false, verdict: 'deferred' };
  return { ...details, ...verifyRate(alignment.arithmetic, run) };
}

const fields = { group: '组名', event: '指标', events: '分子', total: '分母' };
const problems = {
  'unsupported-source': '原句超出支持范围，请核对模板、限定词和计数。',
  'unsupported-candidate': '译式须保留组名、指标和原始计数，例如 failure(A:8/800) < failure(B:10/1000)。',
  'inconsistent-event': '原句中的指标不一致。',
  'ambiguous-groups': '组名重复、缺失或指向同一组。',
  'zero-denominator': '分母必须大于零。',
  'events-exceed-total': '事件数不能超过总数。',
};

export function renderStatement(r) {
  const zh = r.statement.includes('组');
  const lines = [];
  if (r.normalized) lines.push((zh ? '原句对应 · ' : 'From statement · ') + r.normalized);
  if (r.alignment === 'matched') {
    lines.push(zh ? '组名、指标、计数和比较关系一致。' : 'Groups, metrics, counts and comparison match.');
    // Arithmetic sent to the backend uses symbols only. Keep the source language for display.
    lines.push(renderRate(r, zh));
  } else {
    if (r.alignment === 'mismatch') {
      const labels = r.differences.map(key => {
        if (!zh) return key;
        if (key === 'operator') return '比较关系';
        const [side, name] = key.split('.');
        return (side === 'left' ? '左侧' : '右侧') + fields[name];
      });
      lines.push((zh ? '译式不符 · ' : 'Mismatch · ') + labels.join(zh ? '、' : ', '));
    } else lines.push(zh ? problems[r.reason] : r.reason);
    lines.push(zh ? '暂缓判断，未调用 Lean。' : 'Deferred. Lean was not invoked.');
  }
  return lines.join('\n');
}
