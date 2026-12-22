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
deepEqual(outcomes(sample('requests')),[['total','pass','-50%'],['count','pass','-25%'],['points','pass','1']]);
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
// Totals and event counts can move in opposite directions.
const traffic = 'Last week 10 of 100 requests failed. This week 8 of 200 requests failed. ';
deepEqual(outcomes(traffic+'Total requests were up 100% from last week. Failed requests fell 20%. The failure rate was 60% lower this week. The failure rate fell by 6 percentage points. We had 2 fewer failures. We had 100 more requests.'), [
  ['total','pass','100%'],['count','pass','-20%'],['rate','pass','-60%'],
  ['points','pass','-6'],['absolute','pass','-2'],['total-absolute','pass','100'],
]);
equal(reviewReport(traffic+'The number of requests fell 20%.').status,'fail');
equal(reviewReport(traffic+'The number of requests rose 100%.').comparison.total,'+100%');
equal(reviewReport(traffic+'Requests were unchanged.').status,'fail');
equal(reviewReport(traffic+'Failures rose by 100%.').checks[0].matchesTotal,true);
equal(reviewReport(traffic+'The failure rate fell by 20%.').checks[0].matchesCount,true);
equal(reviewReport(traffic+'Orders rose by 100%.').status,'incomplete');
// Fractions name exact relative changes. Both counts shrink together here.
const fifth = 'Last week 10 of 100 requests failed. This week 8 of 80 requests failed. ';
const wordReport = fifth + '\r\nThe failure rate fell by a fifth. Failures fell by one fifth. Requests fell by one-fifth.';
const words = reviewReport(wordReport);
deepEqual(outcomes(wordReport),[['rate','fail','0%'],['count','pass','-20%'],['total','pass','-20%']]);
const incorrect = words.checks[0];
equal(incorrect.fraction,'-1/5');
equal(incorrect.claimed,'-20%');
equal(incorrect.matchesCount,true);
equal(incorrect.matchesTotal,true);
equal(incorrect.line,2);
equal(wordReport.slice(incorrect.start,incorrect.end),'The failure rate fell by a fifth');
assert.match(renderReview(words,false),/-1\/5 \(-20%\).*Calculated 0%.*equal/);
for (const [amount,percent,forms,zh] of [
  [4,20,['a fifth','one fifth','one-fifth'],'五分之一'],
  [5,25,['a quarter','one quarter','one-quarter'],'四分之一'],
  [10,50,['half','one half','one-half'],'一半'],
]) {
  for (const [sign,verb,change] of [[1,'rose','上升了'],[-1,'fell','下降了']]) {
    const now = 20 + sign*amount;
    const facts = 'Last week 20 of 100 visitors registered. This week '+now+' of 100 visitors registered. ';
    for (const form of forms) {
      const claim = 'The registration rate '+verb+' by '+form+'.';
      deepEqual(outcomes(facts+claim),[['rate','pass',sign*percent+'%']],claim);
      equal(reviewReport(facts+claim.replace(verb,sign > 0 ? 'fell' : 'rose')).status,'fail',claim);
    }
    const text = '上周100笔订单，退款20笔。本周100笔订单，退款'+now+'笔。\r\n本周退款率比上周'+change+zh+'。退款量'+change+zh+'。';
    deepEqual(outcomes(text),[['rate','pass',sign*percent+'%'],['count','pass',sign*percent+'%']],text);
    const row = reviewReport(text).checks[0];
    equal(text.slice(row.start,row.end),'本周退款率比上周'+change+zh);
    equal(row.line,2);
    equal(reviewReport('上周20笔订单，退款1笔。本周'+now+'笔订单，退款1笔。订单量'+change+zh+'。').status,'pass');
  }
}
const closeFifth = '上周1000次请求，失败500次。本周1000次请求，失败402次。';
const near = reviewReport(closeFifth+'失败率下降了五分之一。失败率下降了20%。');
deepEqual(near.checks.map(c=>[c.status,c.expected,c.beforeRounding]),[
  ['fail','-19.6%',undefined],['pass','-20%','-19.6%'],
]);
equal(near.checks[0].matchesCount,undefined);
assert.match(renderReview(near,true),/五分之一.*-1\/5.*复算为 -19\.6%/);
const huge = 10n**29n;
const tinyError = reviewReport('Last week 1 of '+(5n*huge)+' requests failed. This week 1 of '+(4n*huge+1n)+' requests failed. Requests fell by a fifth.');
equal(tinyError.status,'fail');
equal(tinyError.checks[0].expected,'≈-20%');
deepEqual(outcomes('上周100笔订单，退款0笔。本周150笔订单，退款2笔。退款量上升了一半。退款率上升了一半。订单量上升了一半。'),
  [['count','skipped',undefined],['rate','skipped',undefined],['total','pass','50%']]);
deepEqual(outcomes(en+'The failure rate rose by half a percentage point.'),[['points','fail','1.0']]);
for (const claim of [
  'Failures fell to a fifth.', 'Failures fell a fifth.', 'Failures fell by nearly a fifth.',
  'Failuresfell by a fifth.', 'Failures fell by a fifth by count.', 'Failures fell by a fifth last week.',
  'Failures fell by a fifth or more.', 'Failures fell by a fifth to a quarter.',
  'Failures fell by one fifth percent.', 'Failures fell by a fifth of a request.',
  'Failures fell by a fifth on mobile.', 'Failures did not fall by a fifth.',
  'Failures fell by a third.', 'Failures fell by a fifth compared with last month.',
  'The API request failure rate fell by half.', 'The failure rate fell by half percent.',
  '失败次数下降到了五分之一。','失败次数约下降了五分之一。','失败次数下降了约五分之一。',
  '失败次数下降了五分之一到四分之一。','失败次数下降了五分之一倍。','失败率下降了五分之一个百分点。',
  '失败率下降了一半（仅限移动端）。','失败率并未下降一半。','请求总数下降了四分之一条。',
]) {
  const result = reviewReport(fifth+claim);
  equal(result.status,'incomplete',claim);
  equal(result.summary.failed+result.summary.passed,0,claim);
}
const totals = '上周100笔订单，退款0笔。本周150笔订单，退款3笔。';
deepEqual(outcomes(totals+'订单总量增长50%。订单数增加50笔。退款率增长10%。'),
  [['total','pass','50%'],['total-absolute','pass','50'],['rate','skipped',undefined]]);
equal(reviewReport(totals+'订单量上升50个百分点。').status,'incomplete');
equal(reviewReport(totals+'订单量多50人。').status,'incomplete');
equal(reviewReport(totals+'订单总数减少50笔。').status,'fail');
assert.match(renderReview(reviewReport(totals+'订单量增长50%。'),true),/订单.*100.*150/);
equal(reviewReport('上月访客100人，注册0人。本月访客150人，注册0人。访客人数增加50人。').status,'pass');
for (const text of [
  traffic+'Compared with last month, we had 2 fewer failures this week than last week.',
  traffic+'Compared with last week, we had 100 more requests this week than last week.',
  traffic+'We had 100 more requests last month than last week.',
  traffic+'Total requests increased by 100% last month.',
  traffic+'Requests rose by 100 percentage points.',
  traffic+'The number of requests that failed rose by 100%.',
  traffic+'The number of requests did not rise by 100%.',
  traffic+'Requests increased to 100%.',
  traffic+'Requests rose by 100% on mobile.',
  traffic+'Total API requests increased by 100%.',
  traffic+'We think these counts are unreliable. The failure rate fell 60%.',
  '上周100次请求，失败10次。本周200次API请求，失败8次。请求量增加100%。',
  '上周订单量100笔，退款10笔。本周订单量降至200笔，退款8笔。订单量上升100%。',
  '上周订单量增至100笔，退款10笔。本周订单量200笔，退款8笔。订单量上升100%。',
  'Compared with last week, we had 200 orders and 8 refunds. This week we had 100 orders and 10 refunds. Orders fell by 50%.',
  traffic+'We think these are simulated figures, the failure rate fell by 60%.',
  'Last week we received 100 orders and had 10 refunds. This week we processed 80 orders and had 8 refunds. Refunds dropped by 20%.',
  '上周收到订单1000笔，退款10笔。本周完成订单800笔，退款8笔。退款率持平。',
  '上周收到1000笔订单，退款10笔。本周完成了共计800笔订单，退款8笔。退款率持平。',
  '上周100次请求，失败10次。本周200次请求，失败8次。因此本周与上周的口径不同，失败率下降60%。',
  '上周100笔订单，10笔订单发生退款。本周200笔订单，8笔订单发生退款。退款次数下降20%。',
  '上周共处理2000次请求，失败100次。本周发起3500次，失败70次。请求失败率下降了3个百分点。',
  '上周共处理2000次请求，失败100次。本月处理3500次，失败70次。请求失败率下降了3个百分点。',
  '上周2000次请求，失败100次。本周处理3500次，失败70次。请求失败率下降了3个百分点。',
  '上周共处理2000次请求，失败100次。本周处理3500笔，失败70次。请求失败率下降了3个百分点。',
  'Last week 10 of 100 visitors registered. This week 8 of 200 failed. The failure rate fell 60%.',
]) {
  const data = reviewReport(text);
  equal(data.status,'incomplete',text);
  equal(data.summary.passed+data.summary.failed,0,text);
}
equal(reviewReport('Last week 100 API requests and 10 failures. This week 200 API requests and 8 failures. Total API requests increased by 100%.').status,'pass');
equal(reviewReport('Last week we processed 100 orders and had 10 refunds. This week we received 8 refunds in 200 orders. Refunds dropped by 20%.').sources[1].basis,undefined);
equal(v('这说明退款率不变。').status,'pass');
const shorthand = '上周共处理2000次请求，失败100次。本周处理3500次，失败70次。请求失败率下降了3个百分点。';
const brief = reviewReport(shorthand);
equal(brief.status,'pass');
equal(brief.sources[1].inherited,true);
assert.match(renderReview(brief,true),/承接|沿用/);
for (const text of [
  'We recorded 25 failures across 500 requests last week and 30 failures across 600 requests this week. Requests grew 20%.',
  'We refunded 10 orders out of 500 last week and 9 out of 600 this week. Refunds dropped 10%.',
  'Last week, 20 out of 500 requests failed. This week, 15 out of 600 failed. Failures fell 25%.',
  '服务上周收到5000次请求，失败50次；本周收到6000次请求，失败90次。请求量较上周增加了20%。',
  '上周有80次请求失败，共发出1000次请求；本周有60次请求失败，共发出1200次请求。失败率下降了3个百分点。',
  '上周到访的2400人中有120人注册，本周到访的2000人中有90人注册。注册人数环比减少25%。',
]) {
  const data = reviewReport(text);
  equal(data.status,'pass',text);
  for (const row of [...data.sources,...data.checks]) equal(text.slice(row.start,row.end),row.quote);
}
const smallRate = '上周1000000000次请求，失败1次。本周1000000000次请求，失败2次。失败率增长100%。';
assert.doesNotMatch(renderReview(reviewReport(smallRate),true),/≈0% 变为 ≈0%/);
// An exact 1.5 pp change matches an integer 2 only after rounding.
const round = '上周500次请求，失败40次。本周1000次请求，失败65次。';
const rounded = reviewReport(round+'失败率下降2个百分点。');
equal(rounded.status,'pass');
equal(rounded.checks[0].beforeRounding,'-1.5');
assert.match(renderReview(rounded,true),/-1\.5 个百分点.*舍入.*-2 个百分点/);
assert.match(renderReview(rounded,false),/-1\.5 percentage points.*round.*-2 percentage points/);
equal(reviewReport(round+'失败率下降2.0个百分点。').status,'fail');
equal(reviewReport(round+'失败率下降1.5个百分点。').checks[0].beforeRounding,undefined);
equal(reviewReport('上周3笔订单，退款1笔。本周4笔订单，退款1笔。订单数上升33%。').checks[0].beforeRounding,'≈33.33333333%');
for (const claim of [
  'The failure rate fell 60% from last month to this month.',
  'The failure rate fell 60% from last month to this week.',
  "Last week's failure rate was 60% lower than this week's.",
  "This week's failure rate was 60% lower than last month's.",
  'We had 20% fewer failures last month than last week.',
  'We had 20% fewer failures this week on mobile.',
  'We had 20% fewer failures than last week in May.',
  'Failed requests rose by 20% by value.',
  'The failure rate dropped 60% by count.',
]) equal(reviewReport(traffic+claim).status,'incomplete',claim);
for (const claim of [
  '失败率相对下降了1.5个百分点。','失败率相对减少2次。','从上月到本周，失败率下降2个百分点。',
  '从本周到上周，失败率下降2个百分点。','失败率上周下降2个百分点。','按相对变化计算，失败率下降2个百分点。',
  '本周失败率上周下降2个百分点。','失败率本周比上月下降2个百分点。',
]) equal(reviewReport(round+claim).status,'incomplete',claim);
for (const claim of [
  'The failure rate fell 60% from last week to this week.',
  "This week’s failure rate was 60% lower than last week’s.",
  'We had 20% fewer failures this week than last week.',
  'There were 100% more requests this week.',
  'Failures were down 20% by count this week.',
]) equal(reviewReport(traffic+claim).status,'pass',claim);
for (const claim of ['从上周到本周，失败率相对下降18.75%。','按相对变化计算，失败率下降18.75%。','请求量本周比上周多100%。'])
  equal(reviewReport(round+claim).status,'pass',claim);
equal(reviewReport(traffic+"That puts this week's failure rate 60% below last week's rate.").status,'pass');
equal(reviewReport(traffic+"That puts this week's failure rate 60% below last month's rate.").status,'incomplete');
equal(reviewReport(traffic+"This week's failure rate was 60% below last week's signup rate.").status,'incomplete');
equal(reviewReport(traffic+"This week's failure rate was 60% below last week's rate from last week.").status,'incomplete');
// Explicit units and periods are required for each comparison.
for (const claim of ['Failures fell by 2 this week.', 'Requests rose by 100.', 'The number of requests grew by 100 this week.'])
  equal(reviewReport(traffic+claim).status,'pass',claim);
equal(reviewReport(traffic+'The number of requests was exactly the same both weeks.').status,'fail');
equal(reviewReport(traffic+'The number of requests was the same both days.').status,'incomplete');
equal(reviewReport(traffic+'The failure rate dropped by 6.').status,'incomplete');
equal(reviewReport(traffic+'Failures dropped by 2.0.').status,'incomplete');
equal(reviewReport(traffic+'Failures fell 2.').status,'incomplete');
equal(reviewReport(traffic+'The number of requests increased by 100 last week.').status,'incomplete');
equal(reviewReport(traffic+'Total requests were unchanged in both months.').status,'incomplete');
equal(reviewReport(traffic+'The number of requests was exactly the same both weeks from last month.').status,'incomplete');
equal(reviewReport('上月来了100名访客，注册10人。本月来了120名访客，注册12人。注册率持平。').status,'pass');
equal(reviewReport('上月来了100名新访客，注册10人。本月来了120名访客，注册12人。注册率持平。').status,'incomplete');
const api = 'Last week our API processed 1000 requests, 10 failed. ';
equal(reviewReport(api+'This week the site processed 800 requests, 16 failed. The failure rate rose by 100%.').status,'incomplete');
equal(reviewReport(api+'This week our API processed 800 requests, 16 failed. The API request failure rate rose by 100%.').status,'pass');
const repeated = reviewReport(api+'This week it processed 800 requests, 16 failed. The API request failure rate rose by 100%.');
equal(repeated.status,'pass');
equal(repeated.sources[1].inherited,true);
equal(reviewReport('上周 API 请求 1000 次，失败 10 次。本周 API 请求 800 次，失败 8 次。失败率持平。').status,'pass');
equal(reviewReport('Last week, 10 of 1,000 orders were refunded. Compared with 8 of 800 orders this week, there were 20% fewer refunds.').status,'incomplete');
equal(reviewReport('Last week, 10 of 1,000 orders were refunded, compared with 8 of 800 orders this week. There were 20% fewer refunds.').status,'pass');
equal(reviewReport('上周收到1000笔订单，退款50笔。本周完成800笔订单，退款40笔。退款率持平。').reason,'basis');
assert.match(renderReview(reviewReport(en+'The failure rate rose by 1 percentage point.'),false),/Calculated 1 percentage point\n/);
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
equal(JSON.parse(run(['--file',path('docs/review/requests.txt'),'--json'],0).stdout).summary.passed,3);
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
