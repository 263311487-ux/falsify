// Run manually with Playwright and Chromium. Exercises the standalone file offline.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function test(browser,width) {
  const url = pathToFileURL(join(__dirname,'../docs/paired.html')).href;
  const page = await browser.newPage({offline:true,viewport:{width,height:820}});
  page.setDefaultTimeout(4000);
  const problems = [];
  page.on('pageerror',e=>problems.push(e.message));
  page.on('request',r=>{ if (r.url()!==url) problems.push(r.url()); });
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if (window.deny) throw Error();
      window.copied = text;
    }}});
    document.execCommand = ()=>false;
  });
  async function layout() {
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width);
  }
  try {
    await page.goto(url);
    assert.equal(await page.getAttribute('html','lang'),'zh-CN');
    const replay = await page.evaluate(()=>bench.replay);
    const count = replay.baseline.first.length;
    const totals = await page.evaluate(()=>Object.fromEntries(Object.entries(bench.replay)
      .map(([k,a])=>[k,bench.score(a.first,a.second).totals])));
    async function report() {
      await layout();
      for (const id of ['skill','chat']) {
        await page.selectOption('#pair',id);
        assert.equal(await page.locator('#lines tbody tr').count(),count);
        const values = await page.locator('.score strong').allTextContents();
        assert.deepEqual(values,['baseline',id].map(arm=>totals[arm].settled+' / '+count));
        let sum = 0;
        for (const opt of ['gain','loss','tie','invalid']) {
          await page.selectOption('#filter',opt);
          sum += await page.locator('#lines tbody tr').count();
        }
        assert.equal(sum,count);
        await page.selectOption('#filter','all');
      }
    }
    await report();
    for (const [arm,id,rule] of [['skill','B13','AeF'],['chat','B02','BCf']]) {
      await page.selectOption('#pair',arm);
      assert.equal(await page.inputValue('#box'),id);
      assert.match(await page.textContent('#delta'),/只有对照组/);
      await page.getByRole('button',{name:rule,exact:true}).click();
      assert.doesNotMatch(await page.textContent('#delta'),/对照组/);
      assert.match(await page.textContent('#delta'),/只有/);
      await page.selectOption('#box','B04');
      assert.match(await page.textContent('#branches'),/对照失败/);
      await page.selectOption('#box','B06');
      assert.match(await page.textContent('#evidence'),/撤回/);
      await page.selectOption('#box','B07');
      assert.equal(await page.locator('#ruleOptions button').count(),8);
      await layout();
    }
    await page.click('#lang');
    await layout();
    await page.click('#own');
    assert.ok(await page.isHidden('#form-chat'));
    await page.check('#chat');
    await layout();
    for (const arm of ['baseline','skill','chat']) {
      await page.click('#copy-'+arm);
      assert.equal(await page.evaluate(()=>window.copied),await page.evaluate(id=>bench.prompt(id),arm));
      await page.fill('#reply-'+arm,JSON.stringify(replay[arm].first));
    }
    await page.evaluate(()=>{ window.deny = true; });
    await page.click('#copy-skill');
    assert.ok(await page.$eval('#prompt-skill',el=>!el.selectionStart && el.selectionEnd===el.value.length));
    await page.fill('#reply-chat','{}');
    await page.click('#advance');
    assert.ok(await page.textContent('#error'));
    await page.click('#replay');
    await page.click('#own');
    assert.equal(await page.inputValue('#reply-chat'),'{}');
    assert.equal(await page.inputValue('#prompt-baseline'),await page.evaluate(()=>bench.prompt('baseline')));
    await page.fill('#reply-chat',JSON.stringify(replay.chat.first));
    await page.click('#advance');
    await layout();
    await page.click('#lang');
    assert.ok(await page.isHidden('#options'));
    for (const arm of ['baseline','skill','chat']) {
      assert.equal(await page.inputValue('#prompt-'+arm),await page.evaluate(id=>bench.follow(bench.replay[id].first),arm));
      assert.equal(await page.inputValue('#reply-'+arm),'');
      await page.fill('#reply-'+arm,JSON.stringify(replay[arm].second));
    }
    await page.click('#advance');
    await report();
    const download = page.waitForEvent('download');
    await page.click('#export');
    const saved = await download;
    assert.equal(saved.suggestedFilename(),'falsify-manual.json');
    const data = JSON.parse(require('node:fs').readFileSync(await saved.path(),'utf8'));
    assert.equal(data.run,'manual');
    assert.equal(data.scenarios.count,72);
    assert.deepEqual(data.scenarios.coverage,{baseline:34,skill:34,chat:34});
    for (const arm of ['baseline','skill','chat']) assert.deepEqual(data.reports[arm].totals,totals[arm]);
    page.once('dialog',d=>d.accept());
    await page.click('#reset');
    assert.ok(await page.isVisible('#options'));
    assert.equal(await page.inputValue('#reply-baseline'),'');
    assert.deepEqual(problems,[]);
  } finally { await page.close(); }
  console.log('PASS offline paired replay, locking, clipboard, scoring and export at width',width);
}

(async()=>{
  const browser = await chromium.launch({headless:true,executablePath:chromium.executablePath()});
  try {
    for (const width of [320,360,1280]) await test(browser,width);
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode = 1; });
