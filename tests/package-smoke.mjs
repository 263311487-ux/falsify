import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temp=mkdtempSync(join(tmpdir(),'falsify-package-'));
const home=join(temp,'home'), project=join(temp,'project');
mkdirSync(home); mkdirSync(project);
const env={...process.env, HOME:home, USERPROFILE:home, npm_config_cache:join(temp,'cache'), NO_COLOR:'1'};
function run(cmd, args, cwd = project) {
  // Start npm's JS entry point directly so Windows paths stay separate arguments.
  if (cmd === 'npm' && (env.npm_execpath || process.platform === 'win32')) {
    args = [env.npm_execpath || join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), ...args];
    cmd = process.execPath;
  }
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', timeout: 60000 });
  assert.equal(r.error, undefined);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  return r.stdout;
}
try {
  const [pack]=JSON.parse(run('npm',['pack','--ignore-scripts','--json','--pack-destination',temp],root));
  writeFileSync(join(project,'package.json'),JSON.stringify({name:'isolated-test',version:'1.0.0',private:true}));
  run('npm',['install','--offline','--ignore-scripts','--no-audit','--no-fund',join(temp,pack.filename)]);
  const installed=join(project,'node_modules/falsify-skill');
  const binRel=JSON.parse(readFileSync(join(installed,'package.json'),'utf8')).bin['falsify-skill'];
  assert.ok(readdirSync(join(project,'node_modules/.bin')).some(f=>f.startsWith('falsify-skill')),'npm did not create the .bin entry');
  // Windows .bin entries are .cmd/.ps1 shims that spawnSync cannot start without a shell; run the declared bin file via node there.
  const [executable,pre]=process.platform==='win32'?[process.execPath,[join(installed,binRel)]]:[join(project,'node_modules/.bin/falsify-skill'),[]];
  assert.equal(run(executable,[...pre,'--version']).trim(),pack.version);
  assert.match(run(executable,[...pre,'--scan','--help']),/--require-evidence/);
  assert.equal(JSON.parse(run(executable,[...pre,'--json','packed Unicode 🧪'])).claim,'packed Unicode 🧪');
  assert.deepEqual(readdirSync(home),[]);
  run(executable,[...pre,'--install']);
  for(const agent of ['.codex','.claude']) for(const file of ['SKILL.md','references/mental-models.md','references/bias-catalog.md','templates/thinking-ledger.md','templates/report-review.md']) assert.equal(readFileSync(join(home,agent,'skills/falsify',file),'utf8'),readFileSync(join(root,file),'utf8'));
  const demo = JSON.parse(run(executable,[...pre,'--discover','template']));
  assert.deepEqual(demo.prefix,[1,2,4,8,16]);
  const far = JSON.parse(run(executable,[...pre,'--discover','--file',join(installed,'docs/discover/stress.json'),'--far','--json']));
  assert.equal(far.selected,11);
  assert.equal(JSON.parse(run(executable,[...pre,'--probe','--json'])).ok,true);
  const hostProject=join(project,'host project');
  mkdirSync(hostProject);
  for (const [action,status] of [['--install','installed'],['--check','current']]) {
    const report=JSON.parse(run(executable,[...pre,'--host','codex','--project',hostProject,action,'--json']));
    assert.equal(report.status,status);
  }
  assert.ok(run(executable,[...pre,'--host','codex','--mcp']).includes('mcp_servers.falsify'));
  for (const test of ['discover','discover-page','discover-live','discover-eval','adapt','hosts-page','probe'])
    run(process.execPath,[join(installed,'tests',test+'.mjs')]);
  const cache = JSON.parse(run(executable,[...pre,'--explore','--file',join(installed,'docs/explore/cache.json'),'--json']));
  assert.deepEqual(cache.remaining,['cache']);
  for (const test of ['explore.mjs','explore-page.mjs','explore-alarm.mjs','explore-live.mjs','explore-pilot.mjs'])
    run(process.execPath,[join(installed,'tests',test)]);
  const audit = JSON.parse(run(executable,[...pre,'--audit','--json']));
  assert.equal(audit.broadClaim,'refuted');
  assert.equal(audit.probes.substitution.trials[1].controls[1].classification,'detected');
  run(executable,[...pre,'--audit','--file',join(installed,'docs/audit/controls.json')]);
  const selfAuditRaw = spawnSync(executable,[...pre,'--self-audit','--file',join(installed,'docs/audit/self-audit-1200-999.json'),'--json'],{cwd:project,env,encoding:'utf8',timeout:10000});
  assert.equal(selfAuditRaw.status,1,selfAuditRaw.stderr || selfAuditRaw.stdout);
  const selfAudit = JSON.parse(selfAuditRaw.stdout);
  assert.equal(selfAudit.status,'fail');
  assert.equal(selfAudit.summary.missedErrors,1);
  const trial = JSON.parse(run(executable,[...pre,'--mutate','--json']));
  assert.deepEqual([trial.before,trial.after,trial.additions.length],[1,5,8]);
  run(executable,[...pre,'--mutate','--file',join(installed,'docs/audit/holdout.json')]);
  const replay = JSON.parse(run(executable,[...pre,'--trial','--json']));
  assert.deepEqual([replay.baseline.overreach,replay.summary.matched],[7,90]);
  for (const test of ['audit.mjs','self-audit.mjs','mutate.mjs','audit-page.mjs','trial.mjs','trial-page.mjs']) run(process.execPath,[join(installed,'tests',test)]);
  run(process.execPath,[join(installed,'tests/regression.mjs')]);
  run(process.execPath,[join(installed,'tests/adherence.mjs')]);
  run(process.execPath,[join(installed,'tests/paired.mjs')]);
  run(process.execPath,[join(installed,'tests/paired-switches.mjs')]);
  for (const name of ['laws','law-formula','variables','measure','measure-page','revise','revise-page','expand','expand-page','structure','structure-page'])
    run(process.execPath,[join(installed,'tests',name+'.mjs')]);
  const breaks = JSON.parse(run(executable,[...pre,'--measure','breaks','--json']));
  assert.equal(breaks.check.matched,729);
  const decoder = JSON.parse(run(executable,[...pre,'--measure','decode','--json']));
  assert.deepEqual([decoder.percent.check.matched,decoder.letter.check.matched],[512,512]);
  const revision = JSON.parse(run(executable,[...pre,'--measure','--file',join(installed,'docs/revise.json'),'--json']));
  assert.deepEqual([revision.count,revision.prior.status],[15,'challenge-matched']);
  const pair = JSON.parse(run(executable,[...pre,'--measure','--file',join(installed,'docs/measure-challenge.json'),'--json']));
  assert.equal(pair.status,'challenge-pending');
  for (const name of ['measure','blind-pairs','revision','expansion','structure']) run(process.execPath,[join(installed,'evals/discovery',name+'.mjs'),'--check']);
  const bytes = JSON.parse(run(executable,[...pre,'--variables','bytes','--json']));
  assert.equal(bytes.backslash.result.solutions[0].retest,'refuted');
  assert.equal(bytes.retest.result.solutions[0].retest,'survived');
  run(process.execPath,[join(installed,'tests/lean-rate.mjs')]);
  run(process.execPath,[join(installed,'tests/claim-alignment.mjs')]);
  run(process.execPath,[join(installed,'tests/cohorts.mjs')]);
  run(process.execPath,[join(installed,'tests/decomposition.mjs')]);
  run(process.execPath,[join(installed,'tests/threshold.mjs')]);
  run(process.execPath,[join(installed,'tests/weights.mjs')]);
  run(process.execPath,[join(installed,'tests/report.mjs')]);
  run(process.execPath,[join(installed,'tests/evidence.mjs')]);
  run(process.execPath,[join(installed,'tests/replay-cases.mjs')]);
  run(process.execPath,[join(installed,'tests/scan.mjs')]);
  run(process.execPath,[join(installed,'tests/scan-page.mjs')]);
  run(process.execPath,[join(installed,'tests/source.mjs')]);
  run(process.execPath,[join(installed,'tests/mcp.mjs')]);
  run(process.execPath,[join(installed,'tests/pool.mjs')]);
  run(process.execPath,[join(installed,'tests/replay-percentages.mjs')]);
  run(process.execPath,[join(installed,'tests/records.mjs')]);
  run(process.execPath,[join(installed,'tests/records-sample.mjs')]);
  run(process.execPath,[join(installed,'tests/gaps.mjs')]);
  run(process.execPath,[join(installed,'tests/change.mjs')]);
  run(process.execPath,[join(installed,'tests/change-page.mjs')]);
  run(process.execPath,[join(installed,'tests/replay-finance.mjs')]);
  for (const test of ['review.mjs','review-page.mjs','replay-review.mjs','finance-review.mjs','replay-sentences.mjs','replay-annual.mjs'])
    run(process.execPath,[join(installed,'tests',test)]);
  const reviewed = JSON.parse(run(executable,[...pre,'--review','--json',
    '--file',join(installed,'docs/review/requests.txt')]));
  const annual = JSON.parse(run(executable,[...pre,'--review','--json',
    '2024年营业收入为100.00万元，2025年为120.00万元，同比增长20％。']));
  assert.equal(annual.finance.status,'pass');
  assert.equal(annual.finance.expected,'20%');
  assert.equal(reviewed.summary.passed,3);
  assert.equal(reviewed.comparison.total,'-50%');
  const change = JSON.parse(run(executable,[...pre,'--change','--json','3.75% -> 4.00% = 6.67%']));
  assert.equal(change.results[0].points,'0.25');
  const ready = JSON.parse(run(executable,[...pre,'--scan','--require-evidence','--json',
    '--file',join(installed,'docs/gaps/reviewed.md'),'--evidence',join(installed,'docs/gaps/complete.csv'),
    '--baseline',join(installed,'docs/gaps/previous.md')]));
  assert.equal(ready.summary.passed,4);
  const refunds = JSON.parse(run(executable,[...pre,'--scan','Refund rate: 40%','--json',
    '--evidence',join(installed,'docs/records/orders.csv'),'--records','--id','ID','--outcome','refunded']));
  assert.deepEqual(refunds.results[0].evidence.records.positiveLines,[3,5]);
  const pooled = JSON.parse(run(executable,[...pre,'--scan','--pool','overall','overall: 38.8%',
    '--evidence',join(installed,'docs/admissions/departments.csv'),'--json']));
  assert.equal(pooled.results[0].evidence.expected,'1755/4526');
  const scanned = JSON.parse(run(executable,[...pre,'--scan','--file',join(installed,'docs/weekly-revised.md'),
    '--evidence',join(installed,'docs/weekly-counts.txt'),'--json']));
  assert.equal(scanned.summary.passed, 3);
  const evidence = JSON.parse(run(executable,[...pre,'--check','--json','--evidence',
    join(installed,'docs/cases/blue.txt'),'<!-- falsify[blue]: 60/150 = 40/100 -->']));
  assert.equal(evidence.results[0].evidence.match, true);
  const report = JSON.parse(run(executable,[...pre,'--check','--json','8/800 = 10/1000']));
  assert.equal(report.status, 'pass');
  for (const file of ['docs/admissions/README.md','docs/admissions/draft.md','docs/admissions/revised.md',
    'docs/audit.html','docs/audit/README.md','bin/audit.mjs','tests/audit-oracle.py',
    'docs/structure.html','docs/structure.md','docs/Structure.lean','tests/structure-offline.cjs','tests/structure-oracle.py',
    'docs/expand.html','docs/expand.md','docs/Expansion.lean','tests/expand-offline.cjs','tests/expand-oracle.py',
    'docs/revise.html','docs/revise.md','docs/Revision.lean','tests/revise-offline.cjs','tests/revise-oracle.py',
    'docs/measure.html','docs/measure.md','docs/Measurements.lean','tests/measure-offline.cjs','tests/measure-oracle.py',
    'assets/falsify-skill.zip','docs/hosts.html','docs/hosts.md','docs/laws.html','docs/variables.md','docs/Variables.lean','tests/laws-offline.cjs',
    'tests/laws-oracle.py','tests/variables-oracle.py','docs/paired.html','tests/paired-oracle.py','tests/paired-offline.cjs','bin/hosts.mjs','bin/host-cli.mjs','bin/probe.mjs','tests/hosts-offline.cjs',
    'bin/discover.mjs','bin/discover-cli.mjs','bin/discover-choice.mjs','docs/discover.html',
    'docs/discover/README.md','docs/discover/Prefix.lean','docs/discover/lean.md',
    'evals/discovery/README.md','tests/discover-oracle.py','tests/discover-offline.cjs',
    'bin/explore.mjs','bin/explore-cli.mjs','docs/explore.html','docs/explore/README.md',
    'docs/explore/Boundary.lean','tests/explore-oracle.py','tests/explore-offline.cjs',
    'bin/trial.mjs','bin/trial-cli.mjs','docs/trial.html','docs/trial/README.md','tests/trial-oracle.py',
    'docs/trial/probes.json','tests/trial-offline.cjs',
    'bin/mutate.mjs','docs/audit/mutations.md','tests/mutation-oracle.py',
    'tests/replay-audit.mjs','docs/audit/revisions.json','tests/audit-offline.cjs',
    'docs/review/README.md','docs/review.html','tests/review-oracle.py',
    'docs/cases/raw-coverage.md','tests/replay-raw.mjs','tests/change-oracle.py',
    'docs/finance/sentences.md','docs/finance/sales.txt','docs/finance/sentences.json','docs/finance/annual.json',
    'bin/finance-review.mjs','tests/sentence-oracle.py','tests/table-oracle.py',
    'docs/finance/README.md','docs/finance/changes.json','docs/change.html',
    'docs/cases/percentages.md','docs/cases/percentages.json',
    'docs/admissions/wrong-total.csv','docs/admissions/departments.csv','tests/pool-oracle.py',
    'docs/records/README.md','tests/records-oracle.py','bin/records.mjs',
    'docs/gaps/README.md','tests/gaps-oracle.py','tests/gaps-admissions.py',
    'docs/admissions/counts.csv','docs/mcp.md','bin/mcp.mjs','tests/source-oracle.py',
    'docs/scan.md','docs/scan.html','tests/scan-oracle.py','docs/case-lab.html', 'docs/cases/GSM8K-LICENSE.txt', 'docs/cases/README.md',
    'docs/report-demo.html','docs/report.md','docs/example-report.md','bin/WeightBounds.lean','tests/weights-oracle.py','docs/mix-lab.html','docs/weights.md',
    'docs/ExampleFloor.lean',
    'bin/MixThreshold.lean','tests/threshold-oracle.py','docs/cohort-demo.html','docs/FixedMix.lean','tests/cohort-oracle.py',
    'docs/RateDecomposition.lean','tests/decomposition-oracle.py'])
    assert.deepEqual(readFileSync(join(installed,file)),readFileSync(join(root,file)));
  console.log('PASS tarball installation, public binary, isolated skill/resource install, packaged regressions');
  console.log(JSON.stringify({filename:pack.filename,shasum:pack.shasum,integrity:pack.integrity,files:pack.files.length}));
} finally { rmSync(temp,{recursive:true,force:true}); }
