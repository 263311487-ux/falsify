// Optional browser check. Requires Playwright and Chromium on the test machine.
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const { join }=require('node:path');
const { pathToFileURL }=require('node:url');

async function check(browser,width) {
  const page=await browser.newPage({offline:true,viewport:{width,height:820}});
  const url=pathToFileURL(join(__dirname,'../docs/structure.html')).href;
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message));
  page.on('request',r=>{if(r.url()!==url) issues.push(r.url());});
  page.setDefaultTimeout(5000);
  const layout=async()=>{
    assert.equal(await page.isVisible('#error'),false);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
  };
  const click=async(selector)=>{await page.click(selector);await layout();};
  const read=id=>page.textContent('#'+id);
  const status=()=>page.getAttribute('#stage','data-status');
  const readings=()=>page.evaluate(()=>window.readings);
  async function finish(expected) {
    await click('#fast');
    assert.equal(await status(),'survived');
    assert.match(await read('phase'),/2 \/ 2/);
    assert.equal(await read('score'),'2¹² = 4096');
    assert.equal(await read('answer'),'');
    const before=await readings();
    assert.ok(before.every(t=>t.length<=10));
    await page.focus('#position');
    await page.keyboard.press('End');
    assert.match(await read('sample'),/4096 \/ 4096 .*BBBBBBBBBBBB.*—/);
    await click('#map');
    assert.match(await read('sample'),/—/);
    assert.deepEqual(await readings(),before);
    await click('#primary');
    const reserved=(await readings()).slice(before.length);
    assert.equal(reserved.length,4096);
    assert.ok(reserved.every(t=>t.length===12));
    assert.equal(new Set(reserved).size,4096);
    assert.equal(await read('score'),expected+' / 4096');
    assert.equal(await status(),expected===4096?'matched':'refuted');
    assert.equal(await page.isVisible('#primary'),false);
    assert.ok(await read('answer'));
  }
  async function fresh(selector) {
    await page.evaluate(()=>{window.readings=[];});
    await click(selector);
    assert.equal(await read('answer'),'');
    assert.equal(await page.isVisible('#forecast'),false);
  }
  try {
    await page.goto(url);
    await layout();
    assert.equal(await page.getAttribute('html','lang'),'zh-CN');
    // Wrap only the instruments. Computing predictions and changing the display
    // must never cause an unplanned reading.
    await page.evaluate(()=>{
      window.readings=[];
      instruments.forEach((fn,i)=>{instruments[i]=trace=>{window.readings.push(trace);return fn(trace);};});
    });
    await fresh('#reset');
    assert.deepEqual(await readings(),[]);
    await click('#journal summary');
    assert.equal(await page.locator('#log tbody tr').count(),26);
    await click('#method summary');
    await page.focus('#primary');
    await page.keyboard.press('Enter');
    await layout();
    assert.deepEqual(await readings(),['B']);
    assert.equal(await status(),'open');
    assert.equal(await read('total'),'2');
    assert.match(await read('prediction'),/ABAA → 3/);
    await click('[data-family=position]');
    assert.match(await read('prediction'),/ABAA → 4/);
    await click('#groups summary');
    assert.match(await read('choices'),/window\(ABAABBBAA\)/);
    await click('#primary');
    assert.equal(await status(),'pending');
    assert.deepEqual(await readings(),['B','ABAA']);
    await click('#fault');
    assert.match(await read('feedback'),/对照失败/);
    assert.deepEqual(await readings(),['B','ABAA']);
    await finish(4096);
    assert.match(await read('why'),/278/);
    assert.match(await read('answer'),/AB.*AA/);
    const before=await readings();
    await click('#lang');
    assert.equal(await page.getAttribute('html','lang'),'en');
    assert.deepEqual(await readings(),before);
    assert.match(await read('heading'),/4,096 forecasts matched/);
    await fresh('#again');
    await click('#primary');
    await click('#primary');
    assert.equal(await page.locator('#grid button:enabled').count(),4);
    await click('[data-family=state]');
    assert.match(await read('detail'),/switch/);
    assert.match(await read('prediction'),/BABBAA → 3/);
    await finish(4096);
    assert.match(await read('answer'),/switch/);
    await fresh('#again');
    await finish(4096);
    assert.match(await read('answer'),/Multiply/);
    await fresh('#again');
    await finish(4095);
    assert.match(await read('sample'),/AAAAAAAAAAAA.*12.*13/);
    assert.match(await read('why'),/ten letters/);
    await click('#lang');
    assert.match(await read('heading'),/撤回/);
    await fresh('#again');
    await click('#fault');
    assert.equal(await status(),'blocked');
    assert.equal(await page.isVisible('#forecast'),false);
    assert.equal(await page.isVisible('#fast'),false);
    assert.deepEqual(await readings(),[]);
    await fresh('#reset');
    assert.equal(await status(),'calibrating');
    assert.deepEqual(issues,[]);
    console.log('PASS offline structure lab, model inspection, controls, frozen forecasts and reveal at',width);
  } finally {await page.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:chromium.executablePath()});
  try {for(const width of [320,360,768,1280]) await check(browser,width);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
