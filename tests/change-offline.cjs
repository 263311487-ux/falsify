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
  await page.goto(pathToFileURL(join(__dirname, '..', 'docs/change.html')).href);
  async function verify(state, expected) {
    assert.equal(await page.getAttribute('#result', 'data-state'), state);
    assert.equal(await page.textContent('#expected'), expected);
    assert.equal(await page.isVisible('#replay'), !!expected);
    assert.equal(await page.isVisible('#fix'), state === 'fail');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (!expected) assert.equal(await page.textContent('#command'), '');
  }
  for (const language of ['zh-CN','en']) {
    assert.equal(await page.getAttribute('html','lang'), language);
    await page.locator('.samples button').first().click();
    await verify('fail','-60.71%');
    await page.click('#copy');
    assert.equal(await page.evaluate(() => window.copied), 'node bin/falsify-skill.mjs --change "28,000 -> 11,000 = 154.55%"');
    await page.click('#swap');
    await verify('pass','154.55%');
    assert.match(await page.innerText('#note'),/相反|reversed/);
    assert.equal(await page.innerText('#order'),'2018 · 28,000 → 2019 · 11,000');
    assert.match(await page.innerText('#coordinate'),/82.*5/);
    await page.locator('.samples button').nth(1).click();
    await verify('fail','112.50%');
    assert.match(await page.innerText('#coordinate'),/70.*5/);
    await page.click('#fix');
    await verify('pass','112.50%');
    await page.locator('.samples button').nth(2).click();
    await verify('fail','6.667%');
    assert.match(await page.innerText('#coordinate'),/3.*4/);
    assert.match(await page.innerText('#points'), /^0\.25 /);
    for (const input of ['0%','4','1,2%','', '3% -> 4% = 0%']) {
      await page.fill('#old',input);
      await verify('skipped','');
      assert.equal(await page.isVisible('#reference'),false);
      assert.equal(await page.isVisible('#points'), false);
    }
    await page.fill('#old','0.000000000001%');
    await page.fill('#new','9'.repeat(30) + '%');
    await page.click('#fix');
    await verify('pass','9'.repeat(29) + '8' + '9'.repeat(12) + '00.000%');
    await page.click('#lang');
  }
  assert.deepEqual(problems,[]);
  await page.close();
  console.log('PASS offline percentage changes at width', width);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  try {
    for (const width of [320, 1280]) await test(browser,width);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
