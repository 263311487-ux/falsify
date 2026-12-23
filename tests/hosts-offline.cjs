// Load the guide directly from disk. No installed clients or system clipboard required.
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function test(browser,width,hosts,prompts,snippet) {
  const url = pathToFileURL(join(__dirname,'../docs/hosts.html')).href;
  const page = await browser.newPage({offline:true,viewport:{width,height:820}});
  page.setDefaultTimeout(4000);
  const problems = [];
  page.on('pageerror',e => problems.push(e.message));
  page.on('console',m => { if (m.type()==='error') problems.push(m.text()); });
  page.on('request',r => { if (r.url() !== url) problems.push(r.url()); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'clipboard',{value:{
      writeText:async text => {
        if (window.deny) throw Error('Copy unavailable');
        window.copied = text;
      }
    }});
    document.execCommand = command => {
      if (command !== 'copy' || !window.legacy) return false;
      window.copied = window.getSelection().toString();
      return true;
    };
  });

  async function layout() {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),'Overflow at width '+width);
  }
  async function copy(id) {
    await page.evaluate(() => { window.copied = null; });
    await page.locator('[data-copy="'+id+'"]').press('Enter');
    assert.equal(await page.evaluate(() => window.copied),await page.textContent('#'+id));
    assert.equal(await page.locator('.feedback:not(:empty)').count(),1);
    await layout();
  }
  async function commands(host,scope) {
    await page.check('#'+scope);
    const base = 'node bin/falsify-skill.mjs --host ' + host.id +
      (scope==='user' ? ' --user' : scope==='other' ? ' --project "/path/to/project"' : '');
    for (const [id,flag] of [['preview',''],['install',' --install'],['check',' --check']]) {
      assert.equal(await page.textContent('#'+id),base+flag);
    }
    const roots = {codex:'CODEX_HOME/skills/falsify',hermes:'HERMES_HOME/skills/falsify'};
    const destination = scope==='user' ? roots[host.id] || '~/'+host.user : (scope==='other' ? '/path/to/project/' : './')+host.project;
    if (host.id==='hermes') assert.match(await page.textContent('#scopeNote'),scope==='user' ? /LOCALAPPDATA/ : /trusted Git/);
    assert.equal(await page.textContent('#destination'),destination);
    await layout();
  }

  try {
    await page.goto(url);
    assert.equal(await page.getAttribute('html','lang'),'zh-CN');
    assert.equal(await page.inputValue('#host'),'codex');
    assert.deepEqual(await page.locator('#host option').evaluateAll(all=>all.map(o=>o.value)),hosts.map(h=>h.id));
    assert.equal(await page.textContent('#prompt'),prompts.zh);
    for (const id of ['prompt','preview','install','check','probe','generate']) await copy(id);
    await page.check('#other');
    await page.click('#lang');
    assert.equal(await page.getAttribute('html','lang'),'en');
    assert.ok(await page.isChecked('#other'));
    assert.equal(await page.textContent('#prompt'),prompts.en);
    await copy('prompt');
    await copy('preview');

    // Some file:// contexts deny both copy APIs. Leave the full text selected.
    await page.evaluate(() => { window.deny = true; window.legacy = true; });
    await copy('prompt');
    await page.evaluate(() => { window.legacy = false; });
    await page.click('[data-copy="install"]');
    assert.equal(await page.evaluate(() => window.getSelection().toString()),await page.textContent('#install'));
    assert.match(await page.textContent('.feedback.manual'),/selected/i);
    await page.evaluate(() => { window.deny = false; });

    for (const host of hosts) {
      await page.selectOption('#host',host.id);
      assert.equal(await page.getAttribute('#proof','data-evidence'),host.evidence);
      assert.ok(await page.textContent('#evidence'));
      assert.equal(await page.isVisible('#skill'),!!(host.project || host.user));
      assert.equal(await page.isVisible('#mcp'),!!host.kind);
      assert.equal(await page.isVisible('#project'),!!host.project);
      assert.equal(await page.isVisible('#other'),!!host.project);
      assert.equal(await page.isVisible('#user'),!!host.user);
      if (host.project) {
        assert.ok(await page.isChecked('#project'));
        await commands(host,'project');
        await commands(host,'other');
      }
      if (host.user) await commands(host,'user');
      if (host.kind) {
        assert.equal(await page.textContent('#config'),host.config);
        assert.equal(await page.textContent('#generate'),'node bin/falsify-skill.mjs --host '+host.id+' --mcp');
        assert.equal(await page.textContent('#probe'),'node bin/falsify-skill.mjs --probe');
        assert.equal(await page.textContent('#snippet'),snippet(host.kind,'/path/to/node','/path/to/falsify/bin/mcp.mjs'));
      }
      await layout();
      await page.click('#lang');
      await layout();
      await page.click('#lang');
    }

    await page.selectOption('#host','chat');
    assert.ok(await page.isHidden('#local'));
    assert.match(await page.textContent('#evidence'),/ChatGPT.*Gemini.*Claude.*DeepSeek/);
    await page.click('#chatCli summary');
    for (const lang of ['en','zh']) {
      assert.equal(await page.textContent('#chatCommand'),'node bin/falsify-skill.mjs --host chat --prompt '+lang);
      assert.equal(await page.textContent('#prompt'),prompts[lang]);
      await copy('chatCommand');
      await copy('prompt');
      await page.click('#lang');
    }
    assert.deepEqual(problems,[]);
  } finally { await page.close(); }
  console.log('PASS offline guide, '+hosts.length+' hosts, project and user scopes, clipboard fallback at width',width);
}

(async () => {
  const { hosts, prompts, snippet } = await import('../bin/hosts.mjs');
  const browser = await chromium.launch({headless:true,executablePath:chromium.executablePath()});
  try {
    for (const width of [320,360,1280]) await test(browser,width,hosts,prompts,snippet);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
