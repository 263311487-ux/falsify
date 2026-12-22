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
