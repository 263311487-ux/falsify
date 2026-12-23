// Optional native Chromium check. No server or network is needed.
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const { join }=require('node:path');
const { pathToFileURL }=require('node:url');

async function check(browser,width) {
  const page=await browser.newPage({offline:true,viewport:{width,height:820}});
  const url=pathToFileURL(join(__dirname,'../docs/revise.html')).href;
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message));
  page.on('request',r=>{if(r.url()!==url) issues.push(r.url());});
  page.setDefaultTimeout(3500);
  const layout=async()=>{
    assert.equal(await page.isVisible('#error'),false);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
  };
  const click=async(id='primary')=>{await page.click('#'+id);await layout();};
  const read=id=>page.textContent('#'+id);
  const status=()=>page.getAttribute('#stage','data-status');
  const history=()=>page.locator('#history tbody tr').count();
  const marks=()=>page.evaluate(()=>window.readings);
  const forecasts=()=>page.locator('#forecasts strong').allTextContents();
  async function measure(trace,values,reading,keyboard=false) {
    const before=await marks();
    assert.ok(!before.includes(trace));
    assert.equal(await read('trace'),trace);
    assert.equal(await read('answer'),'');
    assert.deepEqual(await forecasts(),values.map(String));
    if(keyboard) {
      await page.focus('#primary');
      await page.keyboard.press('Enter');
      await layout();
    } else await click();
    assert.deepEqual((await marks()).slice(before.length),[trace]);
    assert.equal(await page.textContent('#history tbody tr:last-child td:nth-child(3)'),String(reading));
  }
  async function batch(matched) {
    assert.equal(await status(),'survived');
    assert.match(await read('phase'),/2 \/ 2/);
    assert.equal(await read('trace'),'2⁹ = 512');
    assert.equal(await read('answer'),'');
    assert.equal(await page.locator('#matrix i').count(),512);
    assert.equal(await page.locator('#matrix .hit,#matrix .miss').count(),0);
    const before=await marks();
    assert.ok(before.every(t=>t.length<=8));
    await page.focus('#position');
    await page.keyboard.press('End');
    assert.match(await read('sample'),/512 \/ 512 .*BBBBBBBBB.*—/);
    await page.locator('#matrix i').first().click();
    assert.match(await read('sample'),/^1 \/ 512 .*AAAAAAAAA.*—/);
    assert.deepEqual(await marks(),before);
    await click();
    const reserved=(await marks()).slice(before.length);
    assert.equal(reserved.length,512);
    assert.ok(reserved.every(t=>t.length===9));
    assert.equal(new Set(reserved).size,512);
    assert.equal(await read('trace'),matched+' / 512');
    assert.equal(await page.locator('#matrix .hit').count(),matched);
    assert.equal(await page.locator('#matrix .miss').count(),512-matched);
    if(matched<512) assert.match(await read('sample'),/AAAABBABA.*7.*6/);
    assert.equal(await status(),matched===512?'matched':'refuted');
    assert.equal(await page.isVisible('#primary'),false);
  }
  async function fresh(id) {
    await page.evaluate(()=>{window.readings=[];});
    await click(id);
    assert.equal(await history(),0);
    assert.equal(await read('answer'),'');
    assert.equal(await page.isVisible('#matrix'),false);
    assert.equal((await marks()).length,8);
    assert.deepEqual((await marks()).slice(5),['ABBAAB','AAABBABB','AABAABBB']);
  }
  try {
    // Both native matchAll calls are left intact. Log the first per sensor
    // read, including the archived measurements and every reserved input.
    await page.addInitScript(()=>{
      window.readings=[];
      const original=String.prototype.matchAll;
      String.prototype.matchAll=function(pattern){
        if(pattern?.source==='A'||pattern?.source==='(?=BB)') window.readings.push(String(this));
        return original.call(this,pattern);
      };
    });
    await page.goto(url);
    await layout();
    assert.equal(await page.getAttribute('html','lang'),'zh-CN');
    assert.deepEqual(await marks(),['AB','BA','A','AA','BB','ABBAAB','AAABBABB','AABAABBB']);
    assert.equal(await page.locator('#forecasts i').count(),13);
    assert.deepEqual(await page.locator('#records tbody td').allTextContents(),['3','3','4','4','4','4']);
    await page.click('#earlier summary');
    await page.click('#method summary');
    await layout();
    await measure('ABABAAAA',[5,6,7],7,true);
    assert.match(await read('feedback'),/排除 9 条/);
    await measure('ABABAB',[3,4,5],3);
    await measure('AAAA',[4,5],5);
    assert.equal(await status(),'pending');
    assert.match(await read('phase'),/0 \/ 2/);
    assert.match(await read('legend'),/范围外.*\+A\+AAAA\+AAAAA.*预测 9/);
    await measure('AAAAABAB',[8],8);
    assert.equal(await status(),'pending');
    assert.match(await read('phase'),/1 \/ 2/);
    await measure('ABABBBAA',[4],4);
    await batch(512);
    assert.match(await read('answer'),/\+A\+AAAA/);
    const before=await marks();
    await click('lang');
    assert.equal(await page.getAttribute('html','lang'),'en');
    assert.deepEqual(await marks(),before);
    assert.match(await read('heading'),/512 forecasts matched/);

    await fresh('again');
    assert.equal(await page.getAttribute('#case2','aria-pressed'),'true');
    assert.match(await read('prior'),/readings differ/);
    assert.deepEqual(await page.locator('#records tbody td').allTextContents(),['1','1','2','2','2','3']);
    await measure('ABAABA',[0,1,2],0);
    await measure('BBB',[2,3],3);
    await measure('ABABBBBB',[7],7);
    await measure('BBBBAAAA',[5],5);
    await batch(512);
    assert.match(await read('answer'),/\+BB\+BBB/);

    await fresh('case3');
    await measure('ABABAAAA',[5,6,7],6);
    await measure('BBBBBA',[-1,0,1,2,3],1);
    assert.match(await read('legend'),/Outside.*\+A\+AAAAA.*predicts 7/);
    await measure('AAAAABAB',[6],7);
    assert.equal(await status(),'out-of-family');
    assert.match(await read('feedback'),/predicted 6.*returned 7/);
    assert.match(await read('answer'),/\+A\+AAAAA/);
    assert.equal(await page.isVisible('#primary'),false);

    await fresh('case4');
    await measure('ABABAAAA',[5,6,7],7);
    await measure('ABABAB',[3,4,5],4);
    await measure('AAAAABAB',[6],6);
    await measure('ABABBBAA',[4],4);
    await batch(401);
    assert.match(await read('why'),/AAAABBABA.*predicted 7.*returned 6/);
    assert.match(await read('answer'),/\+A\+ABABA/);
    await fresh('reset');
    const archived=await marks();
    await click('fault');
    assert.match(await read('feedback'),/failed its control/);
    assert.equal(await page.locator('#forecasts i').count(),13);
    assert.equal(await page.isVisible('#fault'),false);
    await click('lang');
    assert.match(await read('feedback'),/对照失败/);
    assert.match(await read('history'),/跳过/);
    assert.deepEqual(await marks(),archived);
    await measure('BBBBAAAA',[3,4,5],4);
    await measure('ABABAB',[1,2,3,4,5],4);
    await measure('AAAAABAB',[6],6);
    await measure('ABBBABAA',[5],4);
    assert.equal(await status(),'out-of-family');
    assert.match(await read('answer'),/事后构造/);
    await fresh('again');
    assert.equal(await page.getAttribute('#case1','aria-pressed'),'true');
    assert.deepEqual(issues,[]);
    console.log('PASS offline native sensors, bilingual revision, controls and holdout at',width);
  } finally {await page.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:chromium.executablePath()});
  try {for(const width of [320,360,768,1280]) await check(browser,width);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
