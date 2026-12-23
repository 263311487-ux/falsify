// Run with an existing Playwright and Chromium installation, no local server.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function test(browser, width, scanReport) {
  const url = pathToFileURL(join(__dirname, '../docs/trial.html')).href;
  const page = await browser.newPage({ offline: true, viewport: { width, height: 820 } });
  page.setDefaultTimeout(4000);
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') problems.push(msg.text()); });
  page.on('request', r => { if (r.url() !== url) problems.push(r.url()); });

  async function checkWidth() {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Horizontal overflow at width ' + width);
  }
  const first = new Map();
  const other = status => status === 'pass' ? 'fail' : 'pass';
  const decisions = (row, answer) =>
    [answer, row.expected, row.review, row.before, scanReport(row.input).status];

  async function question(row) {
    assert.equal(await page.textContent('#question'), row.input);
    assert.ok(await page.isVisible('#choices'));
    assert.ok(await page.isHidden('#answers'));
    assert.equal(await page.textContent('#decisions'), '');
    assert.equal(await page.textContent('#note'), '');
    assert.ok(await page.isHidden('#report'));
    assert.equal(await page.textContent('#results'), '');
    await checkWidth();
  }
  async function reveal(row, answer, lang) {
    assert.ok(await page.isHidden('#choices'));
    assert.ok(await page.isVisible('#answers'));
    assert.equal(await page.textContent('#question'), row.input);
    assert.equal(await page.textContent('#note'), row.note[lang]);
    assert.deepEqual(await page.locator('#decisions dd').evaluateAll(all => all.map(el => el.dataset.value)),
      decisions(row, answer));
    await checkWidth();
  }
  async function score(rows) {
    const eligible = rows.filter(row => first.has(row.id) && row.expected === row.review);
    const matched = eligible.filter(row => first.get(row.id) === row.expected);
    for (const [id, count] of Object.entries({
      total: rows.length, answered: first.size, matched: matched.length, eligible: eligible.length,
    })) assert.equal(await page.textContent('#' + id), String(count), id);
  }
  async function report(rows, lang) {
    assert.ok(await page.isVisible('#report'));
    assert.equal(await page.getAttribute('#all', 'aria-expanded'), 'true');
    const entries = await page.locator('#results [data-id]').evaluateAll(all => all.map(el => [
      el.dataset.id, el.querySelector('code').textContent, el.querySelector('small').textContent,
      Array.from(el.querySelectorAll('dd'), dd => dd.dataset.value),
    ]));
    assert.deepEqual(entries, rows.map(row => [
      row.id, row.input, row.note[lang], decisions(row, first.get(row.id) || 'missing'),
    ]));
    await score(rows);
    await checkWidth();
  }

  try {
    await page.goto(url);
    const rows = JSON.parse(await page.textContent('#cases'));
    assert.ok(rows.length);
    const [start, second] = rows;
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    await question(start);
    await score(rows);
    await page.click('#' + start.expected);
    first.set(start.id, start.expected);
    await reveal(start, start.expected, 'zh');
    await page.click('#lang');
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    await reveal(start, start.expected, 'en');
    await score(rows);

    if (second) {
      await page.click('#next');
      await question(second);
    }
    // Opening the report closes the first attempt, even on unanswered cases.
    await page.click('#all');
    await report(rows, 'en');
    await page.click('#lang');
    await report(rows, 'zh');
    await page.click('#all');
    assert.ok(await page.isHidden('#report'));
    assert.ok(await page.isHidden('#choices'));
    await page.click('#all');
    await page.click('#replay');
    await question(start);
    await page.click('#' + other(start.expected));
    await reveal(start, other(start.expected), 'zh');
    await score(rows);
    if (second) {
      await page.click('#next');
      await question(second);
      await page.click('#' + second.expected);
      await reveal(second, second.expected, 'zh');
      await score(rows);
    }
    // The public summary keeps only the original attempts, including blanks.
    await page.click('#all');
    await report(rows, 'zh');
    assert.deepEqual(problems, []);
  } finally { await page.close(); }
  console.log('PASS offline independent judgments and replay at width', width);
}

(async () => {
  const { scanReport } = await import('../bin/scan.mjs');
  const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  try {
    for (const width of [320, 1280]) await test(browser, width, scanReport);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
