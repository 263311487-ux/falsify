// Use installed Playwright + Chromium. Run the shipped HTML directly from disk.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const alarm = require('../docs/explore/alarm.json');

async function test(browser, width, explore, challenge) {
  const url = pathToFileURL(join(__dirname, '../docs/explore.html')).href;
  const page = await browser.newPage({ offline: true, viewport: { width, height: 820 } });
  page.setDefaultTimeout(4000);
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') problems.push(msg.text()); });
  page.on('request', r => { if (r.url() !== url) problems.push(r.url()); });

  async function check(state, ids, count) {
    const plan = JSON.parse(await page.inputValue('#json'));
    const result = explore(plan);
    assert.equal(result.status, state);
    assert.deepEqual(result.remaining, ids);
    assert.equal(await page.getAttribute('#result', 'data-status'), state);
    assert.equal(await page.textContent('#remaining'), ids.length + ' / ' + plan.hypotheses.length);
    assert.equal(await page.locator('#history li').count(), count);
    assert.equal(plan.observations.length, count);
    assert.equal(await page.isDisabled('#undo'), !count);
    assert.equal(!!await page.textContent('#depends'), !!result.dependencies.length);
    assert.equal(await page.isVisible('#target'), !!result.target);
    if (result.target) {
      assert.equal(await page.getAttribute('#target', 'data-decision'), result.target.decision);
      assert.equal(!!await page.textContent('#targetDependencies'), !!result.target.dependencies.length);
      assert.equal(!!await page.textContent('#targetNext'), !!result.target.next && result.target.next !== result.next);
    }
    assert.equal(await page.locator('#history [data-withdraw]').count(), result.history.filter(row => row.used).length);
    assert.deepEqual(await page.locator('#tests button').evaluateAll(all => all.map(b => b.dataset.test)),
      result.ranking.map(t => t.id));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Horizontal overflow at width ' + width);
    return plan;
  }
  const preset = key => page.click('[data-preset="' + key + '"]');
  const selected = () => page.getAttribute('#tests [aria-pressed=true]', 'data-test');
  const both = ['accurate', 'low'];
  try {
    await page.goto(url);
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    assert.deepEqual(await check('open', both, 0), alarm);
    assert.equal(await selected(), 'reference');
    assert.equal(await page.textContent('#checkCount'), '');
    assert.deepEqual(await page.locator('#predictions strong').allTextContents(), ['79°C','81°C']);

    await page.locator('[data-test="reread"]').press('Enter');
    assert.deepEqual(await page.locator('#predictions strong').allTextContents(), ['79°C','79°C']);
    await page.locator('[data-preset="low"]').press('Space');
    await check('open', both, 1);
    assert.match(await page.textContent('#account'), /同源/);
    await page.click('#lang');
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    assert.match(await page.textContent('#account'), /shared source/i);
    await check('open', both, 1);
    await page.click('#reset');

    for (const [key, status, ids, reason, decision] of [
      ['low', 'narrowed', ['accurate'], 'used', 'below'],
      ['high', 'narrowed', ['low'], 'used', 'reached'],
      ['ambiguous', 'open', both, 'used', 'unknown'],
      ['outside', 'conflict', [], 'used', 'reached'],
      ['blocked', 'open', both, 'missing', 'unknown'],
      ['failed', 'open', both, 'failed-control', 'unknown'],
    ]) {
      await preset(key);
      const plan = await check(status, ids, 1);
      assert.equal(explore(plan).history[0].reason, reason);
      assert.equal(await page.getAttribute('#target', 'data-decision'), decision);
      if (key === 'outside') {
        assert.match(await page.textContent('#answer'), /at or above 80°C/i);
        assert.match(await page.textContent('#basis'), /83, 84/);
      }
      assert.equal(await selected(), 'repeat');
      await page.click('#undo');
      await check('open', both, 0);
    }
    await preset('high');
    assert.match(await page.textContent('#depends'), /Reference probe/);
    await page.locator('[data-withdraw="probe"]').press('Enter');
    const withdrawn = await check('open', both, 2);
    assert.deepEqual(withdrawn.observations.at(-1), {withdraw:'probe'});
    assert.match(await page.textContent('#account'), /withdrawn/i);
    assert.match(await page.locator('#history li').first().innerText(), /source withdrawn/i);
    assert.equal(await page.getAttribute('#target', 'data-decision'), 'unknown');
    await page.click('#undo');
    await check('narrowed', ['low'], 1);
    assert.equal(await page.getAttribute('#target', 'data-decision'), 'reached');
    await preset('high');
    await check('narrowed', ['low'], 2);
    assert.equal(await page.textContent('#depends'), '');
    await page.click('#undo');
    await preset('low');
    const conflict = await check('conflict', [], 2);
    assert.equal(await page.getAttribute('#target', 'data-decision'), 'inconsistent');
    await page.click('[data-withdraw="probe"]');
    await check('narrowed', ['accurate'], 3);
    assert.equal(await page.getAttribute('#target', 'data-decision'), 'below');
    await page.click('#undo');
    assert.deepEqual(await check('conflict', [], 2), conflict);
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
    assert.equal(file.suggestedFilename(), 'plan.json');
    const chunks = [];
    for await (const chunk of await file.createReadStream()) chunks.push(chunk);
    const buffer = Buffer.concat(chunks);
    assert.deepEqual(JSON.parse(buffer.toString('utf8')), conflict);

    await page.click('#reset');
    await page.click('#editor summary');
    await page.setInputFiles('#file', { name:'plan.json', mimeType:'application/json', buffer });
    await page.locator('#draft').waitFor({ state: 'visible' });
    await page.click('#load');
    assert.deepEqual(await check('conflict', [], 2), conflict);
    await page.fill('#json', '{');
    await page.click('#load');
    assert.ok(await page.textContent('#error'));
    assert.equal(await page.getAttribute('#result', 'data-status'), 'conflict');
    await page.click('#revert');
    await check('conflict', [], 2);
    await page.click('#fresh');
    assert.deepEqual(await check('open', both, 0), alarm);

    // A later failed control retracts the first inference from the same source.
    const custom = {
      version: 1, question: 'Can <b>one source</b> mislead us?',
      hypotheses: [{id:'a',label:'North'}, {id:'b',label:'South'}],
      tests: ['first','second'].map((id,i) => ({
        id, label: id, source:'station', independent:true, cost:i+1,
        predictions:{a:['N','NE'],b:['S']},
      })),
      observations: [],
    };
    await page.fill('#json', JSON.stringify(custom));
    await page.click('#load');
    assert.equal(await page.textContent('#question'), custom.question);
    assert.ok(await page.isHidden('#twins'));
    assert.ok(await page.isHidden('#presets'));
    await page.fill('#category', 'S');
    await page.selectOption('#control', 'pass');
    await page.click('#record');
    await check('narrowed', ['b'], 1);
    await page.selectOption('#control', 'fail');
    await page.click('#missing');
    await check('indistinguishable', ['a','b'], 2);
    assert.match(await page.locator('#history li').first().innerText(), /failed control/i);
    await page.click('#undo');
    await check('narrowed', ['b'], 1);

    // A test may answer the measurement question without differentiating the models.
    const bound = {
      id:'thermometer', label:'Direct measurement', source:'meter', independent:true,
      cost: 1, predictions:{a:[0,10],b:[0,10]},
    };
    const direct = {
      ...custom, tests:[custom.tests[0],bound],
      target:{tests:[bound.id], atLeast:5},
    };
    await page.fill('#json', JSON.stringify(direct));
    await page.click('#load');
    await check('open', ['a','b'], 0);
    assert.equal(await selected(), 'first');
    assert.match(await page.textContent('#targetNext'), /Direct measurement/);
    await page.fill('#category', 'N');
    await page.selectOption('#control', 'pass');
    await page.click('#record');
    await check('narrowed', ['a'], 1);
    assert.equal(await selected(), 'thermometer');
    assert.equal(await page.getAttribute('#target', 'data-decision'), 'unknown');
    await page.fill('#lo', '5');
    await page.fill('#hi', '6');
    await page.selectOption('#control', 'pass');
    await page.click('#record');
    await check('narrowed', ['a'], 2);
    assert.equal(await page.getAttribute('#target', 'data-decision'), 'reached');
    assert.match(await page.textContent('#depends'), /station/);
    assert.match(await page.textContent('#targetDependencies'), /meter/);

    // Audit the original predictions even when the current evidence has narrowed them.
    assert.equal(await page.textContent('#checkCount'), '');
    await page.locator('#challenge summary').press('Enter');
    await page.locator('#pairs li').first().waitFor();
    assert.equal(await page.textContent('#pairCount'), '1');
    assert.equal(await page.textContent('#singleCount'), '1');
    assert.equal(await page.textContent('#checkCount'), String(challenge(direct).checks));
    assert.match(await page.textContent('#pairs'), /North \(a\).*South \(b\)/);
    await check('narrowed', ['a'], 2);

    // A and B coincide, C overlaps both, and only one source separates D.
    const audit = {
      ...custom, hypotheses: [...custom.hypotheses, {id:'c',label:'East'}, {id:'d',label:'West'}],
      tests: [
        {...custom.tests[0], predictions:{a:[0,2],b:[0,2],c:[1,3],d:[4,5]}},
        {...custom.tests[1], source:'copy', independent:false, predictions:{a:[0,0],b:[1,1],c:[2,2],d:[3,3]}},
      ],
    };
    await page.fill('#json', JSON.stringify(audit));
    await page.click('#load');
    await check('open', ['a','b','c','d'], 0);
    assert.equal(await page.textContent('#auditError'), '');
    assert.equal(await page.textContent('#checkCount'), String(challenge(audit).checks));
    assert.equal(await page.textContent('#failureCount'), '0');
    assert.equal(await page.textContent('#pairCount'), '6');
    assert.equal(await page.textContent('#singleCount'), '3');
    assert.equal(await page.textContent('#partialCount'), '2');
    assert.equal(await page.textContent('#blindCount'), '1');
    assert.equal(await page.locator('#pairs li').count(), 6);
    assert.match(await page.textContent('#auditShared'), /second/);
    assert.doesNotMatch(await page.textContent('#pairs'), /second/);
    assert.match(await page.textContent('#pairs [data-kind=blind]'), /North.*South/);
    assert.match(await page.textContent('#pairs'), /Partial overlap.*first/);
    assert.match(await page.textContent('#pairs'), /one source.*station/);
    await page.click('#demo');
    await page.click('#lang');
    assert.equal(await page.textContent('#singleCount'), '0');
    assert.equal(await page.textContent('#pairCount'), '1');
    assert.match(await page.textContent('#auditShared'), /同源.*reread/);
    assert.match(await page.textContent('#pairs'), /reference.*repeat/);
    assert.deepEqual(await check('open', both, 0), alarm);
    assert.deepEqual(problems, []);
  } finally { await page.close(); }
  console.log('PASS offline exploration, retraction and JSON round trip at width', width);
}

(async () => {
  const { explore, challenge } = await import('../bin/explore.mjs');
  const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  try {
    for (const width of [320, 360, 1280]) await test(browser, width, explore, challenge);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
