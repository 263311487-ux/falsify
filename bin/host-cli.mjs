// One host and one scope per request. Never rewrite a host config.
import { constants, copyFileSync, lstatSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hosts, prompts, snippet } from './hosts.mjs';

const source = fileURLToPath(new URL('../',import.meta.url));
const server = join(source,'bin','mcp.mjs');
const usage = 'Use --hosts [--json] or --host ID [--user | --project PATH] [--install | --check] [--json] | --mcp | --prompt zh|en';

function userDirectory(host) {
  const env = process.env;
  const override = {
    codex:env.CODEX_HOME, claude:env.CLAUDE_CONFIG_DIR, hermes:env.HERMES_HOME,
    vscode:env.COPILOT_HOME, copilot:env.COPILOT_HOME
  }[host.id];
  if (override) {
    if (!isAbsolute(override)) throw Error('Use an absolute host home path');
    return join(override,'skills','falsify');
  }
  if (host.id==='hermes') {
    if (env.HERMES_DATA_DIR_SUFFIX) throw Error('Set HERMES_HOME to the absolute active profile directory');
    if (process.platform==='win32') {
      const local = env.LOCALAPPDATA || join(homedir(),'AppData','Local');
      if (!isAbsolute(local)) throw Error('Use an absolute LOCALAPPDATA path');
      return join(local,'hermes','skills','falsify');
    }
  }
  if (host.id==='devin' && process.platform==='win32') {
    const roaming = env.APPDATA || join(homedir(),'AppData','Roaming');
    if (!isAbsolute(roaming)) throw Error('Use an absolute APPDATA path');
    return join(roaming,'devin','skills','falsify');
  }
  if (host.id.startsWith('opencode') && env.XDG_CONFIG_HOME) {
    if (!isAbsolute(env.XDG_CONFIG_HOME)) throw Error('Use an absolute XDG_CONFIG_HOME path');
    return join(env.XDG_CONFIG_HOME,'opencode','skills','falsify');
  }
  return join(homedir(),host.user);
}

function stat(path) {
  try { return lstatSync(path); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
}

// Follow no links in the destination chain. Fail closed on an unexpected
// file type. Only compare the expected skill resources, never client settings.
function directories(path) {
  const chain = [];
  for (let current=path; current!==dirname(current); current=dirname(current)) chain.unshift(current);
  for (const item of chain) {
    const s = stat(item);
    if (!s) return false;
    if (s.isSymbolicLink()) throw Error('symlink destination: ' + item);
    if (!s.isDirectory()) throw Error('non-directory destination ancestor: ' + item);
  }
  return true;
}

function resources() {
  const files = ['SKILL.md'];
  function add(folder) {
    const path = join(source,folder);
    if (!lstatSync(path).isDirectory()) throw Error('Invalid resource directory');
    for (const entry of readdirSync(path,{withFileTypes:true})) {
      const name = join(folder,entry.name);
      if (entry.isDirectory()) add(name);
      else if (entry.isFile() && name.endsWith('.md')) files.push(name);
      else throw Error('Unexpected skill resource: ' + name);
    }
  }
  for (const folder of ['references','templates']) add(folder);
  for (const name of files)
    if (!lstatSync(join(source,name)).isFile()) throw Error('Invalid resource: ' + name);
  return files;
}

function sameFiles(destination,files) {
  return files.every(name => {
    const path = join(destination,name);
    if (!directories(dirname(path))) return false;
    const s = stat(path);
    if (s?.isSymbolicLink()) throw Error('symlink destination: ' + path);
    if (!s?.isFile()) return false;
    const data = readFileSync(join(source,name));
    return s.size === data.length && data.equals(readFileSync(path));
  });
}

function install(destination,files) {
  if (directories(destination)) throw Error('already exists: ' + destination);
  mkdirSync(dirname(destination),{recursive:true});
  mkdirSync(destination);
  for (const name of files) {
    const path = join(destination,name);
    mkdirSync(dirname(path),{recursive:true});
    copyFileSync(join(source,name),path,constants.COPYFILE_EXCL);
  }
  if (!sameFiles(destination,files)) throw Error('Could not verify installed resources');
}

export function installLegacy() {
  const files = resources();
  const targets = ['.codex','.claude'].map(name => join(homedir(),name,'skills','falsify'));
  for (const dest of targets)
    if (directories(dest)) throw Error('already exists: ' + dest);
  for (const dest of targets) {
    install(dest,files);
    console.log('Installed falsify · ' + dest);
  }
}

export function runHost(args) {
  const [mode,id,...flags] = args;
  if (mode==='--hosts' && (args.length===1 || (id==='--json' && !flags.length))) {
    if (id) return console.log(JSON.stringify(hosts,null,2));
    console.log('Host ID · name · skill scope · stdio profile · evidence');
    for (const h of hosts) console.log([h.id,h.label,[h.project&&'project',h.user&&'user'].filter(Boolean).join('/')||'—',h.kind||'—',h.evidence].join(' · '));
    return;
  }
  const host = hosts.find(h=>h.id===id);
  if (mode!=='--host' || !host) throw Error(usage);
  if (flags.length===1 && flags[0]==='--mcp')
    return console.log(snippet(host.kind,process.execPath,server));
  if (flags.length===2 && flags[0]==='--prompt' && ['zh','en'].includes(flags[1]))
    return console.log(prompts[flags[1]]);
  let scope, project=process.cwd(), action, json=false;
  for (let i=0;i<flags.length;i++) {
    const arg=flags[i];
    if (arg==='--json' && !json) json=true;
    else if (!scope && arg==='--user') scope='user';
    else if (!scope && arg==='--project' && flags[i+1]?.trim() && !flags[i+1].startsWith('-')) {
      scope='project';
      project=resolve(flags[++i]);
    } else if (!action && ['--check','--install'].includes(arg)) action=arg;
    else throw Error(usage);
  }
  scope ??= 'project';
  if (!host[scope]) throw Error('No ' + scope + ' skill destination for this host. See --hosts.');
  if (scope==='project' && !directories(project)) throw Error('Choose an existing project directory');
  const destination=scope==='user' ? userDirectory(host) : join(project,host.project);
  const files=resources();
  let status = !directories(destination) ? 'missing' : sameFiles(destination,files) ? 'current' : 'different';
  if (action==='--install') {
    install(destination,files);
    status='installed';
  }
  const report={host:id,scope,destination,status,files,hostInvoked:false};
  if (json) console.log(JSON.stringify(report,null,2));
  else {
    console.log([host.label,scope,status,destination].join(' · '));
    console.log(files.join('\n'));
    console.log((action==='--install' ? 'Files verified.' : 'No files written.') + ' Host discovery and invocation are separate checks.');
  }
  if (action==='--check' && status!=='current') process.exitCode=2;
}
