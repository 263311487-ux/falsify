// Optional Playwright check. Run after embedding the study into docs/laws.html.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');

async function check(browser,width) {
  const page=await browser.newPage({offline:true,viewport:{width,height:820}});
  const url=pathToFileURL(join(__dirname,'../docs/laws.html')).href;
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message));
  page.on('request',r=>{if(r.url()!==url) issues.push(r.url());});
  page.setDefaultTimeout(3500);
  const layout=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
  try {
    await page.goto(url);
    await layout();
    assert.equal(await page.getAttribute('html','lang'),'zh-CN');
    assert.equal(await page.locator('#cases button').count(),8);
    assert.equal(await page.locator('#chart button').count(),144);
    assert.equal(await page.locator('#chart button.held').count(),80);
    assert.equal(await page.locator('#table tbody tr').count(),3);
    const trial=(await import('../bin/variables-live.mjs')).byteTrial();
    assert.match(await page.textContent('#prediction'),/19.*31.*13/);
    for (const [stage,count] of [['initial',7],['challenge',8],['revision',11],['backslash',12]]) {
      await page.click('[data-audit='+stage+']');
      assert.equal(await page.locator('#bytesTable tbody tr').count(),count);
      assert.deepEqual((await page.locator('#bytesTable tbody tr td:nth-child(3)').allTextContents()).map(Number),
        trial.readings.slice(0,count).map(r=>r.value));
      const expected=trial[stage].result.solutions;
      assert.equal(await page.locator('#outcomes .refuted').count(),expected.filter(s=>s.retest==='refuted').length);
      await layout();
    }
    assert.match(await page.textContent('#outcomes'),/1 \/ 12/);
    await page.click('[data-audit=retest]');
    assert.match(await page.textContent('#finding'),/5 \/ 5/);
    assert.deepEqual((await page.locator('#bytesTable tbody tr.fresh td:nth-child(3)').allTextContents()).map(Number),[7,8,8,8,10]);
    await page.getByRole('button',{name:'M06',exact:true}).click();
    await page.selectOption('#arm','baseline');
    assert.match(await page.textContent('#prediction'),/分不清/);
    for(const arm of ['baseline','skill','chat']) {
      await page.selectOption('#arm',arm);
      for(const k of ['A','B','C']) {
        await page.click('[data-kind='+k+']');
        assert.match(await page.textContent('#score'),new RegExp('^'+k));
      }
      await layout();
    }
    await page.click('#lang');
    await layout();
    assert.equal(await page.getAttribute('html','lang'),'en');
    await page.click('#truth summary');
    await page.click('#records summary');
    const submitted=await page.textContent('#table');
    for(const btn of await page.locator('#cases button').all()) {
      const id=await btn.textContent();
      await page.getByRole('button',{name:id,exact:true}).click();
      const expr=await page.textContent('#answer');
      assert.ok(expr);
      await page.fill('#input',expr);
      await page.press('#input','Enter');
      assert.equal(await page.locator('#chart .wrong').count(),0);
      assert.equal(await page.textContent('#score'),'D　80 / 80');
      assert.ok(await page.isDisabled('#jump'));
      await layout();
    }
    const custom=async text=>{await page.fill('#input',text);await page.press('#input','Enter');};
    await custom('0 - 1');
    assert.equal(await page.locator('#chart .wrong').count(),144);
    await page.click('#jump');
    assert.match(await page.textContent('#readout'),/Predicted -1/);
    const first=page.locator('#chart button').first();
    await first.click();
    await page.keyboard.press('ArrowRight');
    assert.match(await page.textContent('#readout'),/^\(2, 1\)/);
    await page.keyboard.press('ArrowDown');
    assert.match(await page.textContent('#readout'),/^\(2, 2\)/);
    await custom('x // (y - 1)');
    assert.ok(await page.textContent('#problem'));
    await custom('<script>');
    assert.ok(await page.textContent('#problem'));
    assert.equal(await page.textContent('#table'),submitted);
    await page.click('#lang');
    assert.equal(await page.locator('#chart .wrong').count(),144);
    await layout();
    assert.deepEqual(issues,[]);
    console.log('PASS grid, hypotheses, custom laws, localization and offline mode at',width);
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:chromium.executablePath()});
  try {for(const width of [320,360,1280]) await check(browser,width);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
