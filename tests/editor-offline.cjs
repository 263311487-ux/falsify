// Optional UI regression. With Playwright and Chromium available, run
// node tests/editor-offline.cjs from a checkout. No server is needed.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function checkEditor(browser, width) {
  const page = await browser.newPage({ offline: true, viewport: { width, height: 850 } });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (!request.url().startsWith('file:')) errors.push(request.url());
  });
  const click = id => page.click('#' + id);
  const files = { Report: 'report', Counts: 'evidence', Baseline: 'baseline' };
  const pick = (key, data) => page.setInputFiles('#pick' + key, {
    name: key + (key === 'Counts' ? '.csv' : '.md'), mimeType: 'text/plain', buffer: Buffer.from(data),
  });
  async function load(key, text) {
    await pick(key, text);
    await page.waitForFunction(([id, value]) => document.getElementById(id).value === value, [files[key], text]);
  }
  async function status(expected, paused = false) {
    assert.equal(await page.getAttribute('#status', 'data-state'), expected);
    assert.equal(await page.isVisible('#resume'), paused);
    assert.equal(await page.isDisabled('#copyCommand'), paused);
    assert.equal((await page.innerText('#command')).trim() === '', paused);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  const paused = () => status('incomplete', true);
  const values = () => Promise.all(Object.values(files).map(id => page.inputValue('#' + id)));

  try {
    await page.goto(pathToFileURL(join(__dirname, '../docs/scan.html')).href);
    await click('newReport');
    const report = 'paid: 1/2 (50%)', counts = 'metric,count,total\npaid,1,2', prior = 'paid: 45%';
    await load('Report', report);
    await load('Counts', counts);
    await page.click('#baselinePanel summary');
    await load('Baseline', prior);
    await status('pass');

    await pick('Counts', '');
    await page.waitForSelector('#resume');
    await paused();
    assert.deepEqual(await values(), [report, counts, prior]);
    const revised = '# Today\n' + report;
    await load('Report', revised);
    await paused();
    await click('lang');
    await paused();
    await click('baselineExample');
    await status('incomplete');
    assert.equal(await page.locator('#gaps li[data-reason=missing-metric]').count(), 1);
    await click('newReport');
    await paused();
    assert.deepEqual(await values(), [revised, counts, prior]);
    await load('Counts', 'paid 2/4');
    await status('fail');
    await load('Counts', counts);
    await status('pass');

    await pick('Baseline', [255]); // invalid UTF-8
    await page.waitForSelector('#resume');
    await paused();
    await load('Counts', 'paid 1/2');
    await paused();
    // An oversized second file is rejected before any asynchronous read.
    await pick('Report', Buffer.alloc(65537, 65));
    await paused();
    assert.deepEqual(await values(), [revised, 'paid 1/2', prior]);
    await page.fill('#report', report);
    await paused();
    await load('Baseline', 'paid: 60%\nretained: 25%');
    await status('incomplete');
    assert.equal(await page.locator('#gaps [data-target=baseline]').getAttribute('data-line'), '2');
    await load('Baseline', prior);
    await status('pass');

    await pick('Counts', '');
    await page.waitForSelector('#resume');
    await click('resume');
    await status('pass');
    assert.deepEqual(await values(), [report, 'paid 1/2', prior]);
    await page.fill('#evidence', '\t\t');
    await status('incomplete');
    await load('Counts', counts);
    await status('pass');
    // Hold a read open to make a late completion deterministic.
    const delayRead = () => page.evaluate(() => {
      const read = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = function () {
        File.prototype.arrayBuffer = read;
        return new Promise(resolve => { window.finishFile = () => resolve(read.call(this)); });
      };
    });
    const finishRead = () => page.evaluate(async () => {
      window.finishFile();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await delayRead();
    await pick('Counts','paid 1/9');
    assert.equal(await page.getAttribute('#status','data-state'),'incomplete');
    assert.equal(await page.isDisabled('#copyCommand'),true);
    assert.equal(await page.isVisible('#resume'),false);
    await load('Counts','paid 1/2');
    await finishRead();
    await status('pass');
    assert.equal(await page.inputValue('#evidence'),'paid 1/2');

    await delayRead();
    await pick('Baseline','lost: 15%');
    await click('recordsExample');
    await page.fill('#report','Retention: 40%');
    await status('pass');
    assert.match(await page.innerText('#status'),/Sample/);
    assert.equal(await page.isVisible('#sampleWarning'),true);
    await click('newReport');
    await finishRead();
    await paused();
    assert.deepEqual(await values(),[report,'paid 1/2',prior]);
    await click('resume');
    await status('pass');
    assert.doesNotMatch(await page.innerText('#status'),/Sample/);
    assert.deepEqual(errors, []);
    console.log('PASS offline editor, import failures and draft isolation at width', width);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  try {
    for (const width of [320, 1280]) await checkEditor(browser, width);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
