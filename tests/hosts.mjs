// Isolated CLI checks. No installed host, network or real home directory needed.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync,
  symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hosts, prompts, snippet } from '../bin/hosts.mjs';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const cli = join(root,'bin','falsify-skill.mjs');
const server = join(root,'bin','mcp.mjs');
const base = realpathSync(tmpdir());
const temp = mkdtempSync(join(base,'falsify hosts '));
const home = join(temp,'private home'), cwd = join(temp,'test project');
const project = join(temp,'other 项目');
const windows = process.platform === 'win32';
const winPaths = {hermes:'AppData/Local/hermes/skills/falsify',devin:'AppData/Roaming/devin/skills/falsify'};
function run(args, status=0, overrides={}) {
  const env = {HOME:home, USERPROFILE:home, NO_COLOR:'1', ...overrides};
  const r = spawnSync(process.execPath, [cli, ...args], {
    cwd, env, encoding:'utf8', timeout:10000, windowsHide:true,
  });
  if (r.error) throw r.error;
  assert.equal(r.status, status, JSON.stringify(args)+' '+r.stderr+' '+r.stdout);
  if (status === 0) assert.equal(r.stderr, '');
  return r.stdout.trim();
}
function check(id, args, scope, destination, status, env) {
  const exit = args.includes('--check') && status !== 'current' ? 2 : 0;
  const r = JSON.parse(run(['--host',id,...args,'--json'],exit,env));
  assert.deepEqual([r.host,r.scope,r.destination,r.status], [id,scope,destination,status]);
  assert.equal(r.hostInvoked,false);
  assert.ok(r.files.includes('SKILL.md'));
}

// Round-trip paths as data, including backslashes and quotes on every OS.
function config(kind, output, node, path) {
  if (kind === 'toml') {
    const [header, command, args] = output.split('\n');
    assert.equal(header,'[mcp_servers.falsify]');
    assert.equal(JSON.parse(command.replace(/^command = /,'')),node);
    assert.deepEqual(JSON.parse(args.replace(/^args = /,'')),[path]);
    return;
  }
  const r = JSON.parse(output);
  if (kind === 'opencode' || kind === 'opencode-v1') {
    const item = kind === 'opencode' ? r.mcp.servers.falsify : r.mcp.falsify;
    assert.equal(item.type,'local');
    assert.deepEqual(item.command,[node,path]);
  } else {
    const item = kind === 'vscode' ? r.servers.falsify : r.mcpServers.falsify;
    assert.deepEqual(item,{type:'stdio',command:node,args:[path]});
  }
}

try {
  for (const dir of [home,cwd,project]) mkdirSync(dir);
  const help = run(['--help']);
  for (const flag of ['--hosts','--host','--user','--project','--mcp','--prompt'])
    assert.ok(help.includes(flag),flag);
  assert.deepEqual(JSON.parse(run(['--hosts','--json'])),hosts);
  assert.equal(new Set(hosts.map(h => h.id)).size,hosts.length);
  const listing = run(['--hosts']);
  for (const {id,kind,project:local,user} of hosts) {
    assert.ok(listing.includes(id),id);
    for (const lang of ['en','zh'])
      assert.equal(run(['--host',id,'--prompt',lang]),prompts[lang]);
    if (kind) {
      config(kind,run(['--host',id,'--mcp']),process.execPath,server);
      const node = 'C:\\Program Files\\Node "二"\\node.exe', path = '/two words/"test"/mcp.mjs';
      config(kind,snippet(kind,node,path),node,path);
    } else run(['--host',id,'--mcp'],1);
    if (local) check(id,[],'project',join(cwd,local),'missing');
    else run(['--host',id,'--install'],1);
    if (user) check(id,['--user'],'user',join(home,(windows && winPaths[id]) || user),'missing');
    else run(['--host',id,'--user','--install'],1);
  }

  for (const [id,key] of Object.entries({
    codex:'CODEX_HOME', hermes:'HERMES_HOME', claude:'CLAUDE_CONFIG_DIR', copilot:'COPILOT_HOME',
    vscode:'COPILOT_HOME',
  })) {
    const dir = join(home,'custom '+id);
    check(id,['--user'],'user',join(dir,'skills','falsify'),'missing',{[key]:dir});
    run(['--host',id,'--user','--install'],1,{[key]:'relative'});
  }
  const custom = join(home,'custom config');
  for (const id of ['opencode','opencode-v1'])
    check(id,['--user'],'user',join(custom,'opencode','skills','falsify'),'missing',{XDG_CONFIG_HOME:custom});
  if (windows) for (const [id,key] of [['devin','APPDATA'],['hermes','LOCALAPPDATA']])
    check(id,['--user'],'user',join(custom,id,'skills','falsify'),'missing',{[key]:custom});
  run(['--host','hermes','--user','--install'],1,{HERMES_DATA_DIR_SUFFIX:'custom'});
  assert.match(run(['--host','codex']),/No files written/);
  for (const args of [
    ['--hosts','--install'], ['--host'], ['--host','unknown','--install'],
    ['--host','unknown','--prompt','en'], ['--host','chat','--prompt','fr'],
    ...[['--project'], ['--project','nonexistent','--install'], ['--user','--project',project], ['--install','--check'],
      ['--mcp','--install'], ['--prompt','zh','--user'], ['--json','--mcp'],
      ['--prompt','en','--json'], ['--unknown','--install'], ['--install','extra']]
      .map(args => ['--host','codex',...args]),
  ]) run(args,1);
  for (const dir of [home,cwd,project]) assert.deepEqual(readdirSync(dir),[]);

  const userDest = join(custom,'skills','falsify');
  const override = {CODEX_HOME:custom};
  check('codex',['--user','--install'],'user',userDest,'installed',override);
  check('codex',['--user','--check'],'user',userDest,'current',override);
  assert.deepEqual(readdirSync(custom),['skills']);

  const dest = join(project,'.agents','skills','falsify');
  const scope = ['--project',project];
  check('codex',[...scope,'--check'],'project',dest,'missing');
  assert.deepEqual(readdirSync(project),[]);
  check('codex',[...scope,'--install'],'project',dest,'installed');
  check('codex',[...scope,'--check'],'project',dest,'current');
  run(['--host','codex',...scope,'--install'],1);
  for (const file of ['SKILL.md',...['references','templates'].flatMap(dir =>
    readdirSync(join(root,dir)).map(name => join(dir,name)))])
    assert.deepEqual(readFileSync(join(dest,file)),readFileSync(join(root,file)),file);

  const conflict = join(home,'.claude','skills','falsify');
  mkdirSync(conflict,{recursive:true});
  writeFileSync(join(conflict,'SKILL.md'),'local changes',{flag:'wx'});
  check('claude',['--user'],'user',conflict,'different');
  check('claude',['--user','--check'],'user',conflict,'different');
  run(['--host','claude','--user','--install'],1);
  assert.deepEqual(readdirSync(conflict),['SKILL.md']);
  assert.equal(readFileSync(join(conflict,'SKILL.md'),'utf8'),'local changes');

  const outside = join(temp,'unrelated');
  mkdirSync(outside);
  symlinkSync(outside,join(cwd,'.agents'),windows ? 'junction' : 'dir');
  writeFileSync(join(cwd,'.claude'),'regular file',{flag:'wx'});
  for (const id of ['codex','claude']) for (const flags of [[],['--check'],['--install']])
    run(['--host',id,...flags],1);
  assert.deepEqual(readdirSync(outside),[]);
  assert.equal(readFileSync(join(cwd,'.claude'),'utf8'),'regular file');
  console.log('Host CLI verified for '+hosts.length+' profiles, isolated installs, conflicts and snippets.');
} finally {
  if (process.env.FALSIFY_KEEP_HOST_TEST !== '1') {
    assert.equal(dirname(realpathSync(temp)),base);
    rmSync(temp,{recursive:true,force:true});
  }
}
