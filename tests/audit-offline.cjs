// Run with an existing Playwright and Chromium installation, no local server.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function test(browser, width, audit) {
  const page = await browser.newPage({ offline: true, viewport: { width, height: 820 } });
  page.setDefaultTimeout(4000);
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') problems.push(msg.text()); });
  page.on('request', r => { if (!r.url().startsWith('file:')) problems.push(r.url()); });

  async function checkWidth() {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Horizontal overflow at width ' + width);
  }

  async function mutations() {
    const { mutationStudy, mutationPlan } = await import('../bin/mutate.mjs');
    assert.ok(await page.isVisible('#mutations'));
    assert.equal(await page.isVisible('#counts'),false);
    assert.equal(await page.getAttribute('#witness','data-variant'),'fifth');
    assert.equal(await page.textContent('#mutation-score'),'1/5 → 5/5');
    for (const limit of [0,4,8,18,27,32]) {
      await page.locator('#budget').fill(String(limit));
      const study = mutationStudy(undefined,limit);
      assert.equal(await page.textContent('#mutation-error'),'');
      assert.equal(await page.textContent('#mutation-after'),study.after+'/5');
      assert.equal(await page.textContent('#budget-value'),String(limit));
      const buttons = page.locator('#variants button');
      assert.deepEqual(await buttons.evaluateAll(all=>all.map(b=>[b.dataset.variant,b.dataset.replay,Number(b.dataset.steps)])),
        study.variants.map(v=>[v.id,v.replay,v.steps]));
      if (limit === 0 || limit === 32) {
        for (const v of study.variants) {
          await page.click('[data-variant="'+v.id+'"][aria-controls=witness]');
          assert.equal(await page.getAttribute('#witness','data-variant'),v.id);
          assert.equal(await page.textContent('#witness-input'),v.witness?.input || '');
          assert.equal(await page.getAttribute('#witness-class','data-classification'),v.witness?.classification || '');
          assert.equal(await page.isVisible('#witness-data'),!!v.witness);
          if (v.witness?.evidence) assert.ok((await page.textContent('#witness-evidence')).includes(v.witness.evidence));
          await checkWidth();
        }
        const [download] = await Promise.all([page.waitForEvent('download'),page.click('#download-plan')]);
        assert.equal(download.suggestedFilename(),'falsify-audit.json');
        const chunks=[];
        for await (const chunk of await download.createReadStream()) chunks.push(chunk);
        assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString('utf8')),mutationPlan(study));
      }
    }
    await page.locator('#budget').press('Home');
    await page.locator('#budget').press('ArrowRight');
    await page.click('#lang');
    assert.equal(await page.inputValue('#budget'),'1');
    assert.equal(await page.textContent('#mutation-after'),'1/5');
    assert.equal(await page.getAttribute('#witness','data-variant'),'fifth');
    await checkWidth();
    await page.click('#lang');
    await page.click('#tab-counts');
    assert.ok(await page.isVisible('#counts'));
  }

  async function verify(events, total, factor, percent) {
    const original = events + '/' + total;
    const changed = events * factor + '/' + total * factor;
    assert.deepEqual(await page.locator('.tools input').evaluateAll(fields => fields.map(f => f.value)),
      [events, total, factor].map(String));
    assert.equal(await page.locator('input[aria-invalid=true]').count(), 0);
    assert.equal(await page.textContent('#error'), '');
    assert.ok(await page.isVisible('#results'));
    assert.equal(await page.textContent('#original'), original);
    assert.equal(await page.textContent('#changed'), changed);
    assert.equal(await page.textContent('#percent'), percent);
    const trials = await page.locator('#trials td:visible').evaluateAll(cells => cells.map(cell => [
      cell.parentElement.dataset.method, cell.dataset.sample, cell.dataset.classification,
      cell.querySelector('code')?.textContent ?? null,
    ]));
    assert.deepEqual(trials, [
      ['arithmetic', 'original', 'accepted', null],
      ['arithmetic', 'changed', 'missed', null],
      ['independent', 'original', 'accepted', original],
      ['independent', 'changed', 'detected', original],
      ['copied', 'original', 'accepted', original],
      ['copied', 'changed', 'missed', changed],
    ]);
    assert.match(await page.innerText('#conclusion'), /漏掉|missed/);
    await checkWidth();
  }

  async function checkDetails() {
    assert.ok((await page.innerText('#scope')).includes(String(audit.controls.length)));
    assert.match(await page.innerText('#shortcut'), /27.*48/);
    assert.equal(await page.locator('#controls .entry:visible').count(), audit.controls.length);
    assert.deepEqual(await page.locator('#summary dd:visible').allTextContents(),
      Object.values(audit.summary).map(String));
    // Wording challenges are extra. Compare every rendered row with the CLI.
    for (const [id, rows] of [['controls', audit.controls], ['wording', audit.probes.wording.controls]]) {
      const shown = await page.locator('#' + id + ' .entry:visible').evaluateAll(entries => entries.map(el => [
        el.dataset.id, el.querySelector('[data-classification]').dataset.classification,
        el.querySelector('code').textContent,
      ]));
      assert.deepEqual(shown.map(([key, outcome]) => [key, outcome]), rows.map(r => [r.id, r.classification]));
      rows.forEach((row, i) => assert.ok(shown[i][2].includes(row.input), row.id));
    }
    assert.match(await page.innerText('#wording'), /a fifth/);
    await checkWidth();
  }

  try {
    await page.goto(pathToFileURL(join(__dirname, '..', 'docs/audit.html')).href);
    await mutations();
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    await verify(8, 100, 2, '8%');
    await page.fill('#events', '13');
    await page.fill('#total', '37');
    await page.fill('#factor', '3');
    await verify(13, 37, 3, '35.135135%');
    await page.click('#tab-mutations');
    assert.equal(await page.inputValue('#budget'),'1');
    await page.click('#tab-counts');
    await verify(13, 37, 3, '35.135135%');
    await page.click('#audit summary');
    await checkDetails();
    await page.click('#lang');
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    assert.match(await page.innerText('#trials'), /Detected/);
    await verify(13, 37, 3, '35.135135%');
    await checkDetails();

    await page.fill('#total', '1000000');
    await page.fill('#events', '1000000');
    await page.fill('#factor', '100');
    await verify(1000000, 1000000, 100, '100%');
    await page.click('#lang');
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    assert.match(await page.innerText('#trials'), /检出/);
    await verify(1000000, 1000000, 100, '100%');
    await page.fill('#events', '0');
    await verify(0, 1000000, 100, '0%');
    await page.fill('#total', '1');
    await verify(0, 1, 100, '0%');
    await page.click('#reset');
    await verify(8, 100, 2, '8%');

    // Start from a valid result each time. Hiding old counts alone is insufficient.
    for (const [field, bad] of [
      ['events', ['101', '', '-1', '1.5', '1e1', '8x']],
      ['total', ['0', '1000001', '', '-1', '10.5', '1e2']],
      ['factor', ['1', '101', '', '-2', '2.5', '1e1']],
    ]) {
      for (const value of bad) {
        await page.fill('#' + field, value);
        assert.equal(await page.getAttribute('#' + field, 'aria-invalid'), 'true', field + '=' + value);
        assert.match(await page.innerText('#error'), /\S/);
        assert.equal(await page.isVisible('#results'), false);
        for (const id of ['original', 'changed', 'percent', 'trials', 'conclusion'])
          assert.equal(await page.textContent('#' + id), '', 'Stale ' + id);
        await checkWidth();
        await page.click('#reset');
        await verify(8, 100, 2, '8%');
      }
    }
    assert.deepEqual(problems, []);
  } finally { await page.close(); }
  console.log('PASS offline checker audit at width', width);
}

(async () => {
  const { runAudit } = await import('../bin/audit.mjs');
  const audit = runAudit();
  const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  try {
    for (const width of [320, 1280]) await test(browser, width, audit);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
