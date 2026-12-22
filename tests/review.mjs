import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reviewReport, renderReview } from '../bin/review.mjs';

const path = file => fileURLToPath(new URL('../' + file, import.meta.url));
const sample = name => readFileSync(path('docs/review/' + name + '.txt'), 'utf8');
const { equal, deepEqual } = assert;
for (const name of ['refunds', 'refunds-en']) {
  const text = sample(name);
  const result = reviewReport(text);
  equal(result.status, 'incomplete');
  deepEqual(result.comparison,{ count:'-20%', rate:'0%', points:'0' });
  deepEqual(result.summary, { passed: 0, failed: 1, skipped: 1 });
  equal(result.checks[0].expected,'0%');
  equal(result.checks[0].matchesCount,true);
  equal(result.checks[1].reason,'inference');
  deepEqual(result.sources.map(r => [r.events,r.total,r.rate]), [['10','1000','1%'],['8','800','1%']]);
  for (const item of [...result.checks,...result.sources]) {
    equal(text.slice(item.start,item.end),item.quote);
    assert.ok(item.quote);
  }
  assert.match(renderReview(result,true),/证据不足/);
}
deepEqual(reviewReport(sample('signups')).comparison, { count:'+80%', rate:'+50%', points:'+2' });
const outcomes = text => reviewReport(text).checks.map(r => [r.kind,r.status,r.expected]);
deepEqual(outcomes(sample('requests')),[['count','pass','-25%'],['points','pass','1']]);
deepEqual(outcomes(sample('signups')),[['rate','fail','50%'],['count','pass','80%']]);
const input = '上周处理了1000笔订单，退款10笔。本周处理了800笔订单，退款8笔。';
const v = s => reviewReport(input+s);
equal(v('退款量下降20%。').status,'pass');
equal(v('退款率下降了20%。').status,'fail');
equal(v('退款率持平。').status,'pass');
equal(v('本周退款率比上周下降了20%。').status,'fail');
equal(v('退款率与上周持平。').status,'pass');
equal(v('退款率上升了0.1个百分点。').checks[0].expected,'0.0');
equal(v('退款率持平，毛利率上升20%。').status,'incomplete');
equal(v('退款率下降20%，所以质量改善。').summary.failed,1);
equal(v('退款数量减少了20%，说明产品质量改善。').status,'incomplete');
equal(v('退款率上升2%。').checks[0].matchesCount,undefined);
const en = 'Last week 10 of 1,000 requests failed. This week 8 of 400 requests failed. ';
deepEqual(outcomes(en+'The failure rate increased by 100%. Failures dropped by 20%.'),
  [['rate','pass','100%'],['count','pass','-20%']]);
equal(reviewReport(en+'The failure rate rose by 1 percentage point.').status,'pass');
equal(reviewReport('This month: 2 refunds out of 100 orders. Last month: 1 refund out of 100 orders. Refund rate doubled.').status,'incomplete');
equal(reviewReport('本月100笔订单，退款2笔。上月100笔订单，退款1笔。退款率上升100%。').status,'pass');
equal(reviewReport('昨日访客100人，注册20人。今日访客150人，注册30人。注册率不变。').status,'pass');
equal(reviewReport('上周100笔订单，退款0笔。本周100笔订单，退款2笔。退款率上升100%。').checks[0].reason,'zero-base');
equal(reviewReport('上周100笔订单，退款0笔。本周100笔订单，退款2笔。退款率上升2个百分点。').status,'pass');
for (const bad of [
  '', input, '退款率下降20%。', '上周处理了1000笔订单，退款10笔。退款率下降20%。',
  input+'失败率下降20%。', input+'订单量上升20个百分点。', input+'退款率下降到20%。',
  input+'退款率下降-20%。', input+'退款率没有下降20%。', input+'退款率下降20%吗？',
  input+'若退款率下降20%。', input+'预计退款量下降20%。',input+'退款量下降20%至30%。',
  input+'退款量下降20%，退款量下降30%或40%。', input+'退款率约下降20%。',
  input+'退款量下降20.0000000%。', input+'退款量同比下降20%。', input+'退款量下降20%（不含海外订单）。',
  input+'上周500笔订单，退款5笔。退款率持平。', input+'上月有800次请求，失败8次。退款率持平。',
  ...['100.0','1 000','1,00','1e3','9'.repeat(31),'-1000','0','2','一千'].map(n=>input.replace('1000',n)+'退款率持平。'),
  ...['上月','本周','上周预计','上周欧洲区'].map(word=>input.replace('上周',word)+'退款率持平。'),
  input.replace('8笔','8元')+'退款数量下降20%。',input.replace('本周','本月')+'退款量下降20%。',
  input.replace('退款8笔','失败8次')+'退款量下降20%。',input.replace('退款10','未退款10')+'退款量下降20%。',
  en+'The failure rate fell to 20%.',en+'The failure rate may have risen by 100%.',
  en+'Did failures drop by 20%?',en+'Failures fell by about 20%.',
  '<b>'+input+'</b>退款率持平。', '7/20 = 35%',
]) equal(reviewReport(bad).status,'incomplete',bad);

for (const input of ['上周订单1000笔退款。本周订单500笔退款。退款率持平。',
  '上周订单1,000笔退款。本周订单1,000笔退款。退款率持平。',
  '上周订单1 000笔退款。本周订单1 000笔退款。退款率持平。',
  '上周处理了1000笔订单，退款人数10。本周处理了800笔订单，退款8笔。退款率持平。',
  '上周处理了1000笔订单，退款10笔。本周处理了800笔订单，退款8笔。退款率同比持平。',
  '上周1,000笔订单退款。本周800笔订单退款。退款率下降20%。',
  '上周订单1000，退款10。本周订单800，退款8。上周退款率下降20%。'])
  equal(reviewReport(input).status,'incomplete',input);
const tiny = 'Last week 1,000 orders, 500 refunds. This week 1,000 orders, 501 refunds. ';
equal(reviewReport(tiny+'The refund rate dropped by 0%.').status,'fail');
equal(reviewReport(tiny+'The refund rate rose by 0%.').status,'pass');
equal(reviewReport(tiny+'This week, the refund rate rose by 0.2%.').status,'pass');
equal(reviewReport(tiny+'Compared with last week, the refund rate rose by 0.2%.').status,'pass');
equal(reviewReport(tiny+'Compared with last month, the refund rate rose by 0.2%.').status,'incomplete');
equal(reviewReport(tiny+'So the refund rate fell by 20%.').status,'fail');
equal(reviewReport('Last week, we refunded 10 of 1,000 orders. This week, we had 8 refunds out of 800 orders. Refunds fell 20%, but the refund rate was unchanged.').status,'pass');
equal(v('本周，退款率环比持平。').status,'pass');
equal(v('与上周相比，退款量下降20%，但退款率持平。').status,'pass');
equal(v('因此退款率下降了20%。').status,'fail');
equal(v('退款率上升0%。').status,'fail');
equal(v('退款率提高了20%至30%。').status,'incomplete');

equal(reviewReport('上周收到1000笔订单，退款10笔。本周完成800笔订单，退款8笔。退款率持平。').status,'incomplete');
equal(reviewReport('本周50名访客，10人注册。上周100名访客，5人注册。注册人数多了5人。').status,'pass');
equal(reviewReport('本周50名访客，10人注册。上周100名访客，5人注册。注册人数多了5笔。').status,'incomplete');
equal(reviewReport(en+'We had 3 fewer failures this week.').status,'fail');
equal(reviewReport(en+'We had 2 fewer failures this week than last week.').status,'pass');
equal(reviewReport(en+'We had 2 fewer failures last week.').status,'incomplete');
equal(reviewReport(en+'The failure rate went up by 100% month over month.').status,'incomplete');
const unicode = '\uFEFF上周处理了1000笔订单，退款10笔。\r\n本周处理了800笔订单，退款8笔。\r\n退款率下降20%。';
const located = reviewReport(unicode);
equal(located.status,'fail');
equal(located.checks[0].line,3);
equal(located.sources[1].line,2);
equal(reviewReport(Buffer.from([255])).reason,'invalid-utf8');
equal(reviewReport('甲'.repeat(22000)).reason,'document-too-large');
equal(reviewReport('x。'.repeat(500)).status,'incomplete');
function run(args,exit,stdin='') {
  const proc=spawnSync(process.execPath,[path('bin/falsify-skill.mjs'),'--review',...args],
    { input:stdin, encoding:'utf8', timeout:8000 });
  equal(proc.status,exit,proc.stderr || proc.stdout);
  return proc;
}
deepEqual(JSON.parse(run(['--json'],2,sample('refunds')).stdout),reviewReport(sample('refunds')));
equal(JSON.parse(run(['--file',path('docs/review/requests.txt'),'--json'],0).stdout).summary.passed,2);
assert.match(run([input+'退款率下降20%'],1).stdout,/10\/1000.*1%/);
assert.match(run(['--help'],0).stdout,/--review/);
equal(JSON.parse(run(['--json','--file',path('docs/review/absent')],2).stdout).reason,'document-unreadable');
for (const flags of [['--scan'],['--change'],['--check'],['--review'],['--lean'],['--evidence','x'],
  ['--baseline','x'],['--require-evidence'],['--file','x','claim'],['--demo'],['--install'],['--version']]) {
  const proc=run(flags,1);
  equal(proc.stdout,'');
  assert.ok(proc.stderr);
}
console.log('PASS report extraction, exact changes, abstentions, source spans and CLI');
