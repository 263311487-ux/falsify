// Optional Playwright check. Run after syncing the standalone page.
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
const { join }=require('node:path');
const { pathToFileURL }=require('node:url');

async function check(browser,width) {
  const page=await browser.newPage({offline:true,viewport:{width,height:820}});
  const url=pathToFileURL(join(__dirname,'../docs/measure.html')).href;
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message));
  page.on('request',r=>{if(r.url()!==url) issues.push(r.url());});
  page.setDefaultTimeout(3500);
  const layout=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
  const click=async(id='primary')=>{await page.click('#'+id);await layout();};
  const read=id=>page.textContent('#'+id);
  const values=()=>page.locator('#forecasts b').allTextContents();
  const rows=()=>page.locator('#history tbody tr').count();
  const marks=()=>page.evaluate(()=>window.readings);
  const raw=trace=>trace.replace(/C/g,'\r').replace(/L/g,'\n').replace(/X/g,'x');
  try {
    // Observe writes to the real browser instrument without changing its reads.
    await page.addInitScript(()=>{
      const proto=HTMLTextAreaElement.prototype;
      const original=Object.getOwnPropertyDescriptor(proto,'value');
      window.readings=[];
      Object.defineProperty(proto,'value',{...original,set(value){
        window.readings.push(value);
        original.set.call(this,value);
      }});
    });
    await page.goto(url);
    await layout();
    assert.equal(await page.getAttribute('html','lang'),'zh-CN');
    assert.deepEqual(await page.locator('#records .tape').allTextContents(),['C×1L×1X×0','C×1L×1X×0']);
    assert.deepEqual(await page.locator('.output strong').allTextContents(),['1','2']);
    assert.equal(await page.isVisible('#play'),false);
    const initial=await marks();
    assert.deepEqual(initial.slice(-2),[raw('CL'),raw('LC')]);
    await click();
    assert.deepEqual(await page.locator('#records .tape').allTextContents(),['CL','LC']);
    assert.match(await read('calibration'),/故障/);
    assert.deepEqual(await marks(),initial);
    await page.click('#instrument summary');
    assert.match(await read('scope'),/XXCXX/);
    await page.click('#method summary');
    await layout();
    const trials=[
      ['C',['0','1'],'1'],
      ['CCXL',['2'],'3'],
      ['LXL',['0','1','2'],'2'],
      ['L',['1'],'1']
    ];
    for (const [i,[trace,predictions,observed]] of trials.entries()) {
      assert.equal(await read('trace'),trace);
      assert.deepEqual(await values(),predictions);
      assert.equal(await rows(),i);
      const previous=await marks();
      assert.ok(!previous.includes(raw(trace)));
      await click();
      assert.equal((await marks())[previous.length],raw(trace));
      assert.equal(await rows(),i+1);
      assert.equal(await page.textContent('#history tbody tr:last-child td:nth-child(3)'),observed);
      if (i===1) assert.match(await read('feedback'),/\+C\+LC.*2.*推翻/);
      if (i===2) assert.match(await read('why'),/复测/);
    }
    assert.equal(await read('trace'),'3⁶ = 729');
    assert.equal((await marks()).filter(s=>s.length===6).length,0);
    await click();
    assert.equal(await read('trace'),'729 / 729');
    assert.equal(await page.isVisible('#primary'),false);
    assert.equal(new Set((await marks()).filter(s=>s.length===6)).size,729);
    await click('lang');
    assert.equal(await page.getAttribute('html','lang'),'en');
    assert.match(await read('heading'),/matched/);
    await click('reset');
    assert.equal(await rows(),0);
    assert.equal(await page.isVisible('#journal'),false);
    await page.focus('#primary');
    await page.keyboard.press('Enter');
    assert.equal(await read('trace'),'C');
    const before=await read('stat');
    await click('fault');
    assert.match(await read('feedback'),/failed calibration/);
    assert.equal(await read('stat'),before);
    assert.equal(await read('trace'),'L');
    assert.equal(await page.isVisible('#fault'),false);
    assert.match(await read('history'),/skipped/);
    await click('lang');
    assert.match(await read('feedback'),/对照失败/);
    await click('lang');
    for (const trace of ['L','CCXC','X']) {
      assert.equal(await read('trace'),trace);
      await click();
    }
    await click();
    assert.equal(await read('trace'),'729 / 729');
    assert.equal(await page.textContent('#preview code'),'+C+L-CL');
    // The second experiment uses a synthetic source, independent of textarea.
    const browserReads=await marks();
    const result=()=>page.getAttribute('#pairResult','data-status');
    const shown=()=>page.locator('#pairTape strong').allTextContents();
    const counts=()=>page.locator('#pairCounts tbody tr').evaluateAll(rows=>
      rows.map(row=>Array.from(row.querySelectorAll('td'),e=>Number(e.textContent))));
    assert.deepEqual(await page.locator('#pairTape .tape').allTextContents(),['AAABBABB','AABAABBB']);
    assert.deepEqual(await counts(),[[4,4,2,2,1,2],[4,4,2,2,1,2]]);
    assert.equal(await page.locator('#pairTape .hit').count(),3);
    assert.match(await read('pairTask'),/\+BBB\+BB.*retained \+BB.*predicts 2/);
    assert.deepEqual(await shown(),['—','—']);
    await page.click('#pairMethod summary');
    assert.match(await read('pairHistory'),/ABBAAB.*predicted 1.*returned 1/);
    await click('pairRead');
    assert.equal(await result(),'challenge-pending');
    assert.deepEqual(await shown(),['2','—']);
    await click('lang');
    assert.deepEqual(await shown(),['2','—']);
    await click('pairRead');
    assert.deepEqual(await shown(),['2','3']);
    assert.equal(await result(),'family-refuted');
    assert.match(await read('pairResult'),/所有确定性公式/);
    assert.equal(await page.isVisible('#pairRead'),false);
    await click('pairReset');
    assert.deepEqual(await shown(),['—','—']);
    await click('quads');
    assert.match(await read('pairTask'),/\+AAAA\+A.*留下了 \+A.*4/);
    assert.equal(await page.locator('#pairTape .hit').count(),0);
    await click('pairRead');
    await click('pairRead');
    assert.equal(await result(),'challenge-matched');
    assert.deepEqual(await shown(),['4','4']);
    await click('pairRead');
    assert.match(await read('pairResult'),/AAAAAAAA.*8.*13/);
    assert.match(await read('pairLimits'),/416.*144.*272/);
    await click('lang');
    assert.match(await read('pairResult'),/five overlapping/);
    assert.equal(await read('trace'),'729 / 729');
    assert.deepEqual(await marks(),browserReads);
    await click('reset');
    assert.equal(await result(),'challenge-pending');
    assert.deepEqual(await shown(),['—','—']);
    assert.equal(await page.getAttribute('#triples','aria-pressed'),'true');
    assert.deepEqual(issues,[]);
    console.log('PASS browser line readings, fixed forecasts, fault, retest, matched pairs and offline mode at',width);
  } finally {await page.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:chromium.executablePath()});
  try {for (const width of [320,360,768,1280]) await check(browser,width);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
