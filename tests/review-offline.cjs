// Run with an existing Playwright and Chromium installation, no local server.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function test(browser, width) {
  const page = await browser.newPage({ offline: true, viewport: { width, height: 820 } });
  page.setDefaultTimeout(4000);
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('request', r => { if (!r.url().startsWith('file:')) problems.push(r.url()); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
  });
  const report = page.locator('#report');
  const results = page.locator('#results');
  const evidence = page.locator('#evidence');
  const copy = page.locator('#copy');
  const rateClaim = /退款率\s*下降了?\s*20\s*%/;
  const previous = /10\s*\/\s*1,?000|8\s*\/\s*800|(?:1|20)\s*%|退款率\s*下降/;

  async function verify(state) {
    assert.equal(await results.getAttribute('data-state'), state);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    return results.innerText();
  }

  async function checkJump() {
    const source = await report.inputValue();
    const jumps = page.locator('[data-jump]:visible');
    const selections = [];
    for (let i = 0; i < await jumps.count(); i++) {
      await jumps.nth(i).click();
      assert.equal(await report.inputValue(), source);
      const selection = await report.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd));
      assert.ok(selection.trim(), 'Each jump must select source text');
      selections.push(selection);
    }
    assert.ok(selections.some(s => rateClaim.test(s) && !/订单/.test(s)),
      'Expected a jump to the complete refund rate claim, got ' + JSON.stringify(selections));
  }

  async function checkEmpty() {
    assert.equal(await report.inputValue(), '');
    assert.equal(await copy.isDisabled(), true);
    const empty = await verify('incomplete');
    assert.doesNotMatch(empty, previous);
    assert.doesNotMatch(empty, /证据不足/);
    assert.equal(await page.locator('[data-jump]:visible').count(), 0);
    assert.equal(await evidence.isVisible(), false);
    assert.equal(await evidence.textContent(), '');
  }

  try {
    await page.goto(pathToFileURL(join(__dirname, '..', 'docs/review.html')).href);
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    const initial = await verify('incomplete');
    for (const term of ['退款率', '1%', '证据不足', '20%']) assert.ok(initial.includes(term), term);
    await copy.click();
    const summary = await page.evaluate(() => window.copied);
    assert.match(summary, /10\s*\/\s*1,?000/);
    assert.match(summary, /8\s*\/\s*800/);
    assert.match(summary, /20\s*%/);
    await checkJump();
    await page.click('#clear');
    await checkEmpty();

    const count = '上周处理了1000笔订单，退款10笔。本周处理了800笔订单，退款8笔。退款数量下降了20%。';
    const rate = count.replace('退款数量', '退款率');
    await report.fill(count);
    assert.doesNotMatch(await verify('pass'), /证据不足/);
    assert.equal(await copy.isEnabled(), true);
    await page.click('#lang');
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    assert.equal(await report.inputValue(), count);
    await verify('pass');
    await report.fill(rate);
    await verify('fail');
    await page.click('#lang');
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    assert.equal(await report.inputValue(), rate);
    assert.match(await verify('fail'), /退款率/);
    await checkJump();

    // Replacing a report must discard its computations. Markup is just text.
    for (const replacement of ['本周天气晴朗。', '<strong id="review-markup">未知指标</strong>']) {
      await report.fill(replacement);
      assert.doesNotMatch(await verify('incomplete'), previous);
      assert.equal(await page.locator('#review-markup').count(), 0);
      assert.equal(await report.inputValue(), replacement);
    }
    await report.fill(count);
    await verify('pass');
    await page.locator('.tabs button').nth(1).click();
    await verify('pass');
    await page.locator('.tabs button').nth(2).click();
    await verify('fail');
    await page.click('#lang');
    await verify('fail');
    await page.locator('.tabs button').last().click();
    assert.equal(await report.inputValue(),count);
    await verify('pass');
    await page.click('#lang');
    await report.fill('');
    await checkEmpty();

    // The denominator falls while the event count and rate both rise.
    const first = '上周处理了1200笔订单，退款12笔';
    const periods = first + '。本周处理了900笔订单，退款18笔。';
    await report.fill(periods + '订单量下降了25%。订单量减少了300笔。');
    const totals = await verify('pass');
    assert.match(totals, /总量变化 · 吻合/);
    assert.match(totals, /总量差额 · 吻合/);
    const figures = await evidence.innerText();
    assert.match(figures, /总量变化\s*-25%/);
    assert.match(figures, /事件数变化\s*\+50%/);
    assert.match(figures, /比率相对变化\s*\+100%/);
    await page.click('#lang');
    const translated = await verify('pass');
    assert.match(translated, /Total change · Matches/);
    assert.match(translated, /Total difference · Matches/);
    assert.match(await evidence.innerText(), /Total change\s*-25%/);
    await report.fill(periods + '订单量增加了300笔。');
    assert.match(await verify('fail'), /Total difference · Mismatch/);
    await report.fill(periods + '退款数量增加了50%。');
    await verify('pass');
    assert.doesNotMatch(await evidence.innerText(), /Total change|-25%/);

    const half = '上周500次请求，失败40次。本周1000次请求，失败65次。失败率下降';
    await report.fill(half+'2个百分点。');
    assert.match(await verify('pass'), /-1\.5 percentage points.*rounds to -2 percentage points/);
    await report.fill(half+'2.0个百分点。');
    assert.match(await verify('fail'), /-1\.5 percentage points/);
    await page.click('#lang');
    await report.fill(half+'2个百分点。');
    assert.match(await verify('pass'), /-1\.5 个百分点.*舍入为 -2 个百分点/);
    await page.click('#lang');

    // A single source is still useful. Drop the previous comparison and
    // preserve the exact text span even when a report starts with whitespace.
    await report.fill('\n  ' + first + '。');
    await verify('incomplete');
    assert.match(await evidence.innerText(), /Recognized counts/);
    assert.match(await evidence.innerText(), /12\/1200\s*1%/);
    assert.doesNotMatch(await evidence.innerText(), /18\/900|100%|50%/);
    assert.equal(await evidence.locator('.metrics').count(), 0);
    await evidence.locator('[data-jump]').click();
    assert.equal(await report.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), first);
    await copy.click();
    assert.match(await page.evaluate(() => window.copied), /12\/1200/);
    await page.click('#lang');
    assert.match(await evidence.innerText(), /已识别的计数/);
    await report.fill('上周共处理2000次请求，失败100次。本周处理3500次，失败70次。请求失败率下降了3个百分点。');
    await verify('pass');
    assert.match(await evidence.innerText(), /承接前文/);
    await evidence.locator('[data-jump]').nth(1).click();
    assert.equal(await report.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), '本周处理3500次，失败70次');
    await page.click('#lang');
    await verify('pass');
    assert.match(await evidence.innerText(), /carried over/);
    await report.fill('Last week 12 of 1,200 orders were refunded.');
    await verify('incomplete');
    assert.doesNotMatch(await evidence.innerText(), /carried over|70\/3500/);
    await page.click('#clear');
    await checkEmpty();
    // The text verdict stays separate from the finer amounts in the table.
    const old = evidence.locator('#table-old');
    const now = evidence.locator('#table-now');
    const unit = evidence.locator('#table-unit');
    const verdict = evidence.locator('.table-verdict');
    async function table(state, before, after, scale) {
      await verify('incomplete');
      assert.equal(await verdict.getAttribute('data-state'), state);
      assert.deepEqual(await Promise.all([old.inputValue(), now.inputValue(), unit.inputValue()]),
        [before, after, scale]);
      for (const field of [old, now])
        assert.ok(await field.evaluate(el => el.scrollWidth <= el.clientWidth), 'Clipped amount');
      return verdict.innerText();
    }
    async function copied() {
      await copy.click();
      return page.evaluate(() => window.copied);
    }

    await page.locator('[data-t="finance"]').click();
    const financial = await verify('incomplete');
    assert.match(financial, /Text alone is inconclusive/);
    assert.match(financial, /15\.2%/);
    assert.match(financial, /16\.7%/);
    assert.match(await table('pass', '1,200,181', '1,382,818', '3'), /15\.2%.*Matches/);
    assert.match(await copied(), /2018 1,200,181.*2019 1,382,818.*Thousands.*15\.2%.*Matches/);
    await evidence.locator('[data-jump]').first().click();
    assert.equal(await report.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), '$1.2 billion');
    await results.locator('[data-jump]').first().click();
    assert.equal(await report.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), '15.2%');

    await now.fill('1,400,000');
    assert.match(await table('fail', '1,200,181', '1,400,000', '3'), /16\.6%.*Mismatch/);
    const changed = await copied();
    assert.match(changed, /1,400,000.*16\.6%.*Mismatch/);
    assert.doesNotMatch(changed, /1,382,818|Published table|Matches/);
    await page.click('#lang');
    assert.match(await table('fail', '1,200,181', '1,400,000', '3'), /16\.6%.*不符/);
    assert.match(await copied(), /1,400,000.*千.*16\.6%.*不符/);
    await unit.selectOption('0');
    assert.match(await table('skipped', '1,200,181', '1,400,000', '0'), /超出.*舍入范围/);
    const outside = await copied();
    assert.match(outside, /超出.*舍入范围/);
    assert.doesNotMatch(outside, /16\.6%|不符|吻合/);

    await evidence.getByRole('button',{name:'恢复原表金额'}).click();
    await table('pass', '1,200,181', '1,382,818', '3');
    assert.doesNotMatch(await copied(),/1,400,000|16\.6%|超出/);
    await unit.selectOption('9');
    await old.fill('1.21');
    await now.fill('1.39');
    assert.match(await table('skipped','1.21','1.39','9'),/精度仍不足/);
    assert.match(await copied(),/按表格精度计算的范围/);

    // A new report must never inherit the example's table or copied verdict.
    await report.fill('2025年营业收入为120万元，比2024年的100万元增长20%。');
    await table('empty', '', '', '0');
    assert.doesNotMatch(await copied(), /1,200,181|15\.2%|16\.6%|舍入范围。请核对/);
    await old.fill('1,000,052');
    await table('empty', '1,000,052', '', '0');
    await now.fill('1,199,900');
    assert.match(await table('pass', '1,000,052', '1,199,900', '0'), /20%.*吻合/);
    assert.match(await copied(), /2024 1,000,052.*2025 1,199,900.*20%.*吻合/);
    await now.fill('');
    await table('empty', '1,000,052', '', '0');
    assert.doesNotMatch(await copied(), /1,199,900|吻合/);
    await report.fill('2025年营业收入为120.00万元，比2024年的100.00万元增长20%。');
    assert.doesNotMatch(await verify('pass'),/千美元|1,200,181|15\.2%/);
    await report.fill('2025年营业收入为120.00万元，比2024年的100.00万元下降20%。');
    assert.match(await verify('fail'),/不符/);
    await copy.click();
    assert.doesNotMatch(await page.evaluate(() => window.copied),/1,200,181|15\.2%/);
    await page.click('#clear');
    await checkEmpty();
    assert.equal(await verdict.count(), 0);
    await page.goto(pathToFileURL(join(__dirname, '../docs/review.html')).href + '#financials');
    await page.reload();
    assert.match(await verify('incomplete'), /仅凭正文无法确认/);
    assert.match(await table('pass', '1,200,181', '1,382,818', '3'), /原表复算.*15\.2%.*吻合/);
    assert.deepEqual(problems, []);
  } finally { await page.close(); }
  console.log('PASS offline report review at width', width);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  try {
    for (const width of [320, 1280]) await test(browser, width);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
