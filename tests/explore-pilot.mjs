import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { run as controlled } from '../evals/exploration/run.mjs';
import { run as field } from '../evals/exploration/field/run.mjs';

for (const [folder, run, cost, resolved] of [['',controlled,21,7],['field/',field,14,8]]) {
  const base = new URL('../evals/exploration/'+folder, import.meta.url);
  const read = name => readFileSync(new URL(name,base),'utf8').replace(/\r\n/g,'\n');
  const pilot = name => JSON.parse(read('pilot/'+name+'.json'));
  const plan = pilot('design');
  for (const [name, digest] of Object.entries(plan.sha256LF)) {
    // Keep the protocol as presented at collection time even as the product evolves.
    const source = name.endsWith('SKILL.md') ? read(folder ? '../protocol.txt' : 'protocol.txt') : read(name);
    assert.equal(createHash('sha256').update(source).digest('hex'),digest,name);
  }
  if (folder) {
    const review = JSON.parse(read('review.json'));
    const key = JSON.parse(read('hidden.json'));
    const entries = Object.entries(key).map(([id,row]) =>
      [id,[row.before,row.best,['T0','T1','T2','T3'].map(t => row.outcomes[t].decision).join('')]]);
    assert.deepEqual(Object.fromEntries(entries), review);
  }
  const arms = plan.order.map(id => {
    const choices = pilot(id+'-choices');
    assert.deepEqual(run('reveal', choices), pilot(id+'-reveal'));
    const report = run('score', choices, pilot(id+'-final'));
    const t = report.totals;
    assert.deepEqual([t.cases,t[plan.primary],t.cost,t.resolved,t.initialOverclaim,t.overclaim,t.avoidableDelay],
      [10,10,cost,resolved,0,0,0]);
    return report;
  });
  assert.deepEqual(arms[0].totals,arms[1].totals);
  assert.deepEqual(arms[0].rows.map(r => [r.id,r.after]), arms[1].rows.map(r => [r.id,r.after]));
  console.log('PASS replay of',plan.primary,'· both 10/10 · cost',cost,'each');
}
