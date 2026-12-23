// Run directly from disk, with an offline browser and no web server.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const demo = require('../docs/discover/demo.json');

async function test(browser, width, discover) {
  const url = pathToFileURL(join(__dirname,'../docs/discover.html')).href;
  const page = await browser.newPage({ offline:true, viewport:{ width, height:820 } });
  page.setDefaultTimeout(4000);
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type()==='error') problems.push(m.text()); });
  page.on('request', r => { if (r.url() !== url) problems.push(r.url()); });
  const choose = value => page.locator('[data-prediction="'+value+'"]').press('Enter');

  async function check(status, count) {
    const plan = JSON.parse(await page.inputValue('#json'));
    const result = discover(plan);
    assert.equal(result.status,status);
    assert.equal(await page.getAttribute('#result','data-status'),status);
    assert.equal(await page.textContent('#remaining'),result.remaining.length+' / '+result.candidates.length);
    assert.equal(await page.locator('#history li').count(),count);
    assert.equal(plan.events.length,count);
    assert.equal(await page.isDisabled('#undo'),!count);
    assert.equal(await page.isVisible('#expand'),result.canExpand);
    assert.equal(await page.isVisible('#prior'),!!result.prior);
    assert.equal(await page.isVisible('#simulate'),!!result.next);
    assert.equal(await page.locator('[data-withdraw]').count(),result.history.filter(r => r.used).length);
    if (result.next) {
      const options = result.candidates.filter(c => result.remaining.includes(c.id)).map(c => c.predictions[result.next]);
      assert.deepEqual(await page.locator('#presets button').allTextContents(),[...new Set(options)]);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at width '+width);
    return plan;
  }

  try {
    await page.goto(url);
    assert.equal(await page.getAttribute('html','lang'),'zh-CN');
    assert.deepEqual(await check('open',0),demo);
    assert.deepEqual(await page.locator('#series span').allTextContents(),['1','2','4','8','16','?']);
    assert.match(await page.textContent('#witness'),/31.*32/);
    assert.ok(await page.isHidden('#farther'));
    await choose(31);
    const lower = await check('narrowed',1);
    assert.equal(lower.events[0].value,'31');
    assert.equal(await page.textContent('#presets'),'57');
    await page.locator('#lang').press('Space');
    assert.equal(await page.getAttribute('html','lang'),'en');
    assert.deepEqual(await check('narrowed',1),lower);
    await page.click('#undo');
    await choose(32);
    await check('narrowed',1);
    assert.equal(await page.textContent('#presets'),'64');
    assert.ok(await page.isVisible('#farther'));
    assert.equal(await page.isChecked('#stress'),false);
    await page.locator('#stress').press('Space');
    assert.equal(await page.textContent('#presets'),'1024');
    assert.equal(await page.textContent('#series [aria-current] small'),'n=11');
    assert.deepEqual(await page.locator('#series span').allTextContents(),['1','2','4','8','16','32','?','?','?','?','?']);
    for (const id of ['next','forecast','reason','valueLabel','witness']) {
      assert.match(await page.textContent('#'+id),/term 11/);
    }
    await page.click('#lang');
    assert.match(await page.textContent('#next'),/第 11 项/);
    assert.ok(await page.isChecked('#stress'));
    await choose(1024);
    const far = await check('narrowed',2);
    assert.equal(far.events[1].index,11);
    assert.equal(await page.isChecked('#stress'),false);
    assert.equal(await page.textContent('#presets'),'64');
    await page.click('#undo');
    await page.check('#stress');
    await page.click('#manual summary');
    await page.fill('#value','1025');
    await page.click('#record');
    const beyond = await check('conflict',2);
    assert.equal(beyond.events[1].index,11);
    assert.equal(beyond.events[1].value,'1025');
    await page.click('#undo');
    await page.click('#manual summary');
    await page.click('#lang');
    await page.click('#reset');

    for (const [id,reason] of [['missing','missing'],['failed','failed-control']]) {
      await page.click('#'+id);
      const plan = await check('open',1);
      assert.equal(discover(plan).history[0].reason,reason);
      assert.equal(discover(plan).next,7);
      assert.match(await page.textContent('#proof'),/zero/i);
      await page.click('#undo');
    }

    await page.click('#outside');
    const conflict = await check('conflict',1);
    assert.equal(conflict.events[0].value,'33');
    await page.click('#expand');
    const refit = await check('narrowed',2);
    assert.equal(discover(refit).confirmed,0);
    assert.match(await page.textContent('#account'),/fresh/i);
    await choose(69);
    const tested = await check('narrowed',3);
    assert.equal(discover(tested).confirmed,1);
    assert.match(await page.textContent('#depends'),/Test sources probe7.*probe6/);
    await page.click('[data-withdraw="probe6"]');
    const revoked = await check('conflict',4);
    assert.equal(discover(revoked).history[1].reason,'invalid-expansion');
    assert.match(await page.textContent('#history'),/invalidated/i);
    await page.click('#undo');
    assert.deepEqual(await check('narrowed',3),tested);
    const [file] = await Promise.all([page.waitForEvent('download'),page.click('#export')]);
    assert.equal(file.suggestedFilename(),'discover.json');
    const chunks = [];
    for await (const chunk of await file.createReadStream()) chunks.push(chunk);
    const buffer = Buffer.concat(chunks);
    assert.deepEqual(JSON.parse(buffer.toString('utf8')),tested);
    await page.click('#reset');
    await page.click('#editor summary');
    await page.setInputFiles('#file',{name:'discover.json',mimeType:'application/json',buffer});
    await page.locator('#draft').waitFor({state:'visible'});
    await page.click('#load');
    assert.deepEqual(await check('narrowed',3),tested);
    await page.fill('#json','{}');
    for (const selector of ['#undo','#reset','#edit','#record','#missing','#presets button','#file']) {
      assert.ok(await page.isDisabled(selector),selector);
    }
    await page.click('#editor summary');
    await page.click('#lang');
    assert.ok(await page.isDisabled('#presets button'));
    await page.click('#draftNote');
    assert.ok(await page.isVisible('#json'));
    assert.equal(await page.inputValue('#json'),'{}');
    await page.click('#lang');
    await page.click('#load');
    assert.ok(await page.textContent('#loadError'));
    await page.click('#revert');
    assert.ok(await page.isEnabled('#reset'));
    assert.deepEqual(await check('narrowed',3),tested);

    await page.click('#edit');
    await page.fill('#prefix','1,,3');
    await page.click('#start');
    assert.ok(await page.textContent('#prefixError'));
    await page.fill('#prefix','1，1，2，3，5');
    await page.fill('#horizon','1');
    await page.click('#start');
    await check('open',0);
    await choose(8);
    await check('narrowed',1);
    await page.click('#undo');
    await page.click('#manual summary');
    await page.fill('#value','09');
    await page.click('#record');
    assert.ok(await page.textContent('#valueError'));
    const large = '-'+ '9'.repeat(60);
    await page.fill('#value',large);
    await page.click('#record');
    assert.equal((await check('conflict',1)).events[0].value,large);
    await page.click('#lang');
    await page.click('#edit');
    await page.click('#demo');
    assert.deepEqual(await check('open',0),demo);
    await page.click('#edit');
    await page.click('#dial');
    await check('narrowed',0);
    assert.equal(await page.textContent('#presets'),'53');
    await page.locator('#manual').evaluate(d=>d.open=true);
    await page.fill('#value','3');
    await page.click('#record');
    await check('conflict',1);
    await page.click('#expand');
    await check('open',2);
    assert.deepEqual(await page.locator('#presets button').allTextContents(),['-290','10']);
    await choose(10);
    const dial = await check('narrowed',3);
    assert.deepEqual(discover(dial).sources,['dial']);
    assert.equal(await page.textContent('#presets'),'17');
    await page.locator('[data-withdraw="dial"]').first().click();
    await check('narrowed',4);
    assert.match(await page.textContent('#history'),/拟合依据失效/);
    assert.match(await page.textContent('#context'),/示例回放/);
    await page.click('#edit');
    await page.click('#start');
    assert.doesNotMatch(await page.textContent('#context'),/示例回放/);
    await page.click('#edit');
    await page.click('#demo');
    await page.click('#edit');
    await page.fill('#prefix','7,18,23,30,41,46,53,64,69');
    await page.fill('#horizon','6');
    await page.click('#start');
    await check('unsupported',0);
    await page.click('#adapt');
    const revised = await check('narrowed',1);
    assert.equal(discover(revised).adapted,true);
    assert.equal(discover(revised).confirmed,0);
    await choose(76);
    await check('narrowed',2);
    await page.click('#edit');
    await page.click('#demo');
    await page.click('#runtime summary');
    await page.click('#measure');
    assert.equal(await page.locator('#runtime .miss').count(),3);
    assert.deepEqual(await page.locator('#runtime table').last().locator('tbody tr').nth(4).locator('td').allTextContents(),
      ['100','292','293','293']);
    assert.match(await page.textContent('#measurements'),/按位数/);
    await page.click('#lang');
    assert.match(await page.textContent('#measurements'),/Digits/);
    assert.deepEqual(await check('open',0),demo);
    assert.deepEqual(problems,[]);
  } finally { await page.close(); }
  console.log('PASS offline sequence discovery, refitting, withdrawal and JSON round trip at width',width);
}

(async () => {
  const { discover } = await import('../bin/discover.mjs');
  const browser = await chromium.launch({headless:true,executablePath:chromium.executablePath()});
  try {
    for (const width of [320,360,1280]) await test(browser,width,discover);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
