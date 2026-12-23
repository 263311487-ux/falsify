// Optional browser check. Run with Playwright and its Chromium already available.
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const { join }=require('node:path');
const { pathToFileURL }=require('node:url');

async function check(browser,width) {
  const page=await browser.newPage({offline:true,viewport:{width,height:820}});
  const url=pathToFileURL(join(__dirname,'../docs/expand.html')).href;
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message));
  page.on('request',r=>{if(r.url()!==url) issues.push(r.url());});
  page.setDefaultTimeout(3500);
  const layout=async()=>{
    assert.equal(await page.isVisible('#error'),false);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
  };
  const click=async(selector)=>{await page.click(selector);await layout();};
  const read=id=>page.textContent('#'+id);
  const status=()=>page.getAttribute('#stage','data-status');
  const marks=()=>page.evaluate(()=>window.readings);
  async function end(finalCount) {
    await click('#fast');
    assert.equal(await status(),'survived');
    assert.match(await read('phase'),/2 \/ 2/);
    assert.equal(await read('score'),'2¹¹ = 2048');
    assert.equal(await page.locator('#coverage i.observed').count(),32);
    assert.match(await read('boundary'),/AAAAAAAAAAA.*11.*12/);
    assert.equal(await read('answer'),'');
    const before=await marks();
    assert.ok(before.every(t=>t.length<=10));
    await page.focus('#position');
    await page.keyboard.press('End');
    assert.match(await read('sample'),/2048 \/ 2048 .*BBBBBBBBBBB.*—/);
    assert.deepEqual(await marks(),before);
    await click('#primary');
    const reserved=(await marks()).slice(before.length);
    assert.equal(reserved.length,2048);
    assert.ok(reserved.every(t=>t.length===11));
    assert.equal(new Set(reserved).size,2048);
    assert.equal(await read('score'),finalCount+' / 2048');
    assert.match(await read('boundary'),finalCount===2048?/排除|refutes/:/支持|supports/);
    assert.equal(await status(),finalCount===2048?'matched':'refuted');
    assert.equal(await page.isVisible('#primary'),false);
  }
  async function fresh(selector) {
    await page.evaluate(()=>{window.readings=[];});
    await click(selector);
    assert.equal(await read('answer'),'');
    assert.equal(await page.isVisible('#forecast'),false);
  }
  try {
    // Every synthetic instrument counts As with this look-up once per reading.
    await page.addInitScript(()=>{
      window.readings=[];
      const original=String.prototype.matchAll;
      String.prototype.matchAll=function(pattern){
        if(pattern?.source==='A') window.readings.push(String(this));
        return original.call(this,pattern);
      };
    });
    await page.goto(url);
    await layout();
    assert.equal(await page.getAttribute('html','lang'),'zh-CN');
    assert.equal((await marks()).length,13);
    await click('#journal summary');
    await click('#method summary');
    const trace=await read('trace');
    assert.equal(await read('answer'),'');
    await page.focus('#primary');
    await page.keyboard.press('Enter');
    await layout();
    assert.equal((await marks()).at(-1),trace);
    await end(2048);
    await click('#terms button:last-child');
    assert.equal(await read('target'),'ABABA');
    assert.equal(await read('equation'),'4 − 2 − 2 + 1 = 1');
    assert.match(await read('answer'),/\+A\+ABABA/);
    const before=await marks();
    await click('#lang');
    assert.equal(await page.getAttribute('html','lang'),'en');
    assert.deepEqual(await marks(),before);
    assert.match(await read('heading'),/2,048 forecasts matched/);
    await fresh('#again');
    await end(2048);
    assert.match(await read('answer'),/2×AAAABA−3×BBBABBB/);
    await click('#terms button:last-child');
    assert.equal(await read('target'),'BBBABBB');
    assert.match(await read('equation'),/= -3$/);
    await fresh('#samples button:last-child');
    await end(2047);
    assert.match(await read('sample'),/AAAAAAAAAAA.*11.*12/);
    assert.match(await read('why'),/ten letters/);
    await click('#lang');
    assert.match(await read('heading'),/撤回/);
    await fresh('#again');
    const archived=await marks();
    await click('#fault');
    assert.match(await read('feedback'),/对照失败/);
    assert.deepEqual(await marks(),archived);
    await click('#fast');
    assert.equal(await status(),'blocked');
    assert.match(await read('why'),/BABA.*对照失败/);
    assert.equal(await page.isVisible('#forecast'),false);
    await fresh('#reset');
    assert.deepEqual(await marks(),archived);
    assert.deepEqual(issues,[]);
    console.log('PASS offline expansion, signed terms, holdout, language switch and controls at',width);
  } finally {await page.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:chromium.executablePath()});
  try {for(const width of [320,360,768,1280]) await check(browser,width);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
