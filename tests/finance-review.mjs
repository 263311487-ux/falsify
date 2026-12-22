import { refineFinance } from '../bin/finance-review.mjs';
import assert from 'node:assert/strict';
import { reviewReport, renderReview } from '../bin/review.mjs';

const example = 'Net sales of $1.4 billion in fiscal year 2019 increased 15.2% from $1.2 billion in fiscal year 2018.';
const check = (text, status) => {
  const result = reviewReport(text);
  assert.equal(result.status,status,text);
  if (result.finance) {
    for (const r of [...result.sources,...result.checks]) {
      assert.equal(text.slice(r.start,r.end),r.quote,text);
      assert.equal(r.line,text.slice(0,r.start).split(/\r\n?|\n/).length);
    }
    assert.equal(result.checks.length,1);
    assert.equal(result.sources.length,2);
    assert.equal(result.comparison,undefined);
  }
  return result;
};
const coarse = check(example,'incomplete');
assert.equal(coarse.finance.status,'skipped');
assert.equal(coarse.finance.expected,'16.7%');
assert.equal(coarse.finance.claimed,'15.2%');
assert.equal(coarse.finance.old.value,'1200000000');
assert.equal(coarse.finance.old.step,'100000000');
assert.equal(coarse.finance.low,'8%');
assert.equal(coarse.finance.high,'≈26.08695652%');
assert.equal(coarse.checks[0].reason,'precision');
assert.match(renderReview(coarse,true),/15\.2%.*16\.7%/s);
assert.match(renderReview(coarse,false),/precision/i);
assert.doesNotMatch(renderReview(coarse,true),/可改写为/);
const exact = example.replace('1.4 billion','1,382,818,000').replace('1.2 billion','1,200,181,000');
assert.equal(check(exact,'pass').finance.expected,'15.2%');
assert.equal(check(exact.replace('15.2%','16.7%'),'fail').finance.expected,'15.2%');
check(example.replace('15.2%','26.2%'),'fail');
check(example.replace('15.2%','26.1%'),'incomplete');
check(example.replace('15.2%','8.0%'),'incomplete');
check(example.replace('increased','decreased'),'fail');
check(example.replace('15.2%','16.7%'),'incomplete');
const sample = 'Sales increased by 59% from $207.0 million in 2018 to $328.8 million in 2019.';
check(' \r\n'+sample.replace(' to ','\r\n to '),'pass');
check(sample.replace('59%','59.0%'),'fail');
check(sample.replace('59%','58.8%'),'incomplete');
const chinese = '2019年净销售额为14亿美元，较2018年的12亿美元增长15.2%。';
assert.equal(check(chinese,'incomplete').finance.expected,'16.7%');
check('2025年营业收入为120.00万元，比2024年的100.00万元增长20%。','pass');
check('2025年营业收入为120.00万元，比2024年的100.00万元下降20%。','fail');
check('营业收入从2023年的120.00万元降至2024年的96.00万元，下降20%。','pass');
check('营业收入从2023年的120.00万元增至2024年的96.00万元，下降20%。','incomplete');
check('Net income increased by $20.0 million, or 20%, from $100.0 million in 2020 to $120.0 million in 2021.','pass');
check('Revenue increased by 20% in 2021 to $120.0 million from $100.0 million in 2020.','pass');
check('Revenue in 2021 was $120.0 million, an increase of 20% from $100.0 million in 2020.','pass');
check('Revenue in 2021 was $120.0 million, an increase of $3.0 million, or 20%, from $100.0 million in 2020.','incomplete');
check('Revenue in 2021 was $120.0 million, an increase of $20.0 million, or 20%, from profit of $100.0 million in 2020.','incomplete');
check('Revenue increased 20% from $100.0 million for the year ended June 1, 2020 to $120.0 million for the year ended June 30, 2021.','incomplete');
check(sample.replace('59%','59 percent'),'pass');
check(sample.replace('59%','59 %'),'pass');
assert.equal(check(chinese.replace('增长15.2%','同比增长 15.2％'),'incomplete').finance.claimed,'15.2%');
check('营业收入从2023年的120.00万元降至2024年的96.00万元，同比下降20％。','pass');
check('2024年营业收入为100.00万元，2025年营业收入为120.00万元，同比增长20％。','pass');
check('2024年营业收入为100.00万元，2025年为120.00万元，同比增长25%。','fail');
const denied = check(sample.replace('increased','never increased'),'incomplete');
assert.equal(denied.reason,'annual');
assert.match(renderReview(denied,true),/保留原文的限定条件/);
assert.doesNotMatch(renderReview(denied,false),/total and event count/);
const onDates = (a,b) => 'Sales increased by 20% from $100.0 million '+a+' to $120.0 million '+b+'.';
const ended = date => 'for the year ended '+date;
check(onDates(ended('February 29, 2016'),ended('FEBRUARY 29, 2020')),'pass');
check(onDates(ended('June 01, 2020'),ended('june  1, 2021')),'pass');
check('During 2019, TCE revenues increased by $8,426, or 2.6%, to $335,133 from $326,707 in 2018.','pass');
for (const bad of [
  onDates('in 2020',ended('June 30, 2021')),
  onDates(ended('June 30, 2020'),'in 2021'),
  onDates(ended('June 0, 2020'),ended('June 0, 2021')),
  onDates(ended('February 30, 2020'),ended('February 30, 2021')),
  onDates(ended('February 29, 2020'),ended('February 29, 2021')),
  onDates(ended('February 29, 1900'),ended('February 29, 1904')),
  '2024年营业收入为100.00万元，2025年净利润为120.00万元，同比增长20%。',
  '2023年营业收入为100.00万元，2025年为120.00万元，同比增长20%。',
  chinese.replace('2018','2017').replace('增长','同比增长'),
  ...['Average selling price of wheat never','The indicative rates presented by Acme never',
      'NOT sales','MAY sales','IF sales','FORECAST sales','LESS sales','Projected sales','Sales: NO sales',
      'Sales Sales never','Revenues from non-corporate customers'].map(name => sample.replace('Sales',name)),
  ...['a change in reporting scope','higher sales while last year excludes taxes','restating the prior year',
      'the new fiscal year end','preliminary estimates','a provisional adjustment']
    .map(words => sample.slice(0,-1)+', primarily reflecting '+words+'.'),
  'Sales did not increase by 59% from $207.0 million in 2018 to $328.8 million in 2019.',
  'If '+sample, 'Projected '+sample, 'We expect '+sample, 'The report denies that '+sample,
  sample.replace('2019','2017'),sample.replace('2018','2019'),sample.replace('2018','Q2 2018'),
  sample.replace('2018','2018 excluding returns'),sample.replace('59%','approximately 59%'),
  sample.replace('207.0','0.0'),sample.replace('207.0','20,7.0'),sample.replace('207.0','207 0'),
  sample.replace('207.0','-207.0'),sample.replace('207.0','2e7'),sample.replace('207.0','207.0000000000000'),
  sample.replace('$328','€328'),sample.replace('328.8 million','328.8 million per share'),
  sample.replace('million in 2018','million per share in 2018'),sample.replace('59%','59 percentage points'),
  sample.replace('59%','59.0000000%'),sample.replace('59%','-59%'),sample.replace('increased','increased to'),
  sample.replace('to $328','to sales of $328'),sample.replace('to $328','to profit of $328'),
  sample.replace('to $328','to at least $328'),sample.replace('2019.','2019?'),
  sample+' Sales fell 5%.',sample+' But the amounts are estimates.',sample+'\n'+sample,
  chinese.replace('12亿美元','12亿元'),chinese.replace('增长','预计增长'),
  'Sales in 2019 were $50 million, an increase of $1 million, or 2%, compared to 2018.',
]) {
  const r=check(bad,'incomplete');
  assert.equal(r.finance,undefined,bad);
  assert.equal(r.summary.passed+r.summary.failed,0,bad);
}
// Table amounts have their own precision. They must refine the displayed
// levels before resolving a rounded percent. A correct ratio alone is insufficient.
const recheck = (a,b,power) => refineFinance(coarse.finance,a,b,power);
const table = recheck('1,200,181','1,382,818',3);
assert.equal(table.status,'pass');
assert.equal(table.expected,'15.2%');
assert.equal(table.old.value,'1200181000');
assert.equal(table.now.value,'1382818000');
assert.equal(recheck('1,200,181','1,400,000',3).status,'fail');
assert.equal(recheck('1,200,181','1,382,818',0).reason,'outside');
assert.equal(recheck('1.2','1.4',9).reason,'not-finer');
assert.equal(recheck('1.21','1.39',9).status,'skipped');
assert.equal(recheck('1,200,181','1,450,000',3).reason,'outside');
for (const value of ['','0','1.2e6','+1,200,181','1,200,18','$1200181','12 00181','１２００１８１'])
  assert.equal(recheck(value,'1382818',3).reason,'amount-format');
for (const power of [-2,'3',3.1,100000]) assert.equal(recheck('1','2',power).reason,'amount-format');
assert.equal(refineFinance(check(chinese,'incomplete').finance,'1,200,181','1,382,818',3).status,'pass');
assert.equal(coarse.status,'incomplete');
assert.equal(coarse.finance.expected,'16.7%');
console.log('PASS annual change sentences, rounding, source spans, units and abstentions');
