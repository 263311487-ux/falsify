// All model responses are local fixtures. No live API or credentials required.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { completion, evaluate, options, parseSuite, score, summarize } from '../evals/adherence.mjs';

const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const text = read('evals/cases.md'), rubric = read('evals/rubric.md'), skill = read('SKILL.md');
const cases = parseSuite(text, rubric, skill);
assert.equal(cases.length, 28);
assert.equal(cases[23].mode, 'routing');
for (const [mode, count] of Object.entries({ depth: 21, routing: 3, nudge: 1, simple: 1, question: 2 })) {
  assert.equal(cases.filter(c => c.mode === mode).length, count);
}
for (const bad of [
  text.replace('Case 2 ·', 'Case 1 ·'),
  text.replace('**Mode:** depth', '**Mode:** depth\n**Mode:** simple'),
  text.replace('**Mode:** depth', '**Mode:** unknown'),
  text.replace('**Expected:**', '**Expect:**'),
  text.replace('**Prompt:**', '**Prompt:** **Expected:**'),
  text.split('## Case 28')[0],
]) assert.throws(() => parseSuite(bad, rubric, skill));
assert.throws(() => parseSuite(text, '', skill));
for (const args of ['--repeat 0', '--repeat 2', '--repeat 11', '--limit 29', '--limit 1a', '--limit -1',
  '--model', '--judge-model --dry-run', '--unknown', '--dry-run --dry-run', '--limit 1 --limit 2']) {
  assert.throws(() => options(args.split(' ')));
}

const vote = {
  iron_law: 2, axiomatize: 2, adversarialize: 2, verify: 2, converge: 2, guardrails: 2,
  stage0: false, anti_pattern: false, notes: 'fixture',
};
const depth = (...changes) => score('depth', changes.map(change => JSON.stringify({ ...vote, ...change })));
assert.equal(depth({}).pass, true);
assert.equal(depth({ verify: 1 }).pass, false);
assert.equal(depth({ stage0: true, verify: 1 }).pass, true);
assert.equal(depth({ stage0: true, iron_law: 0 }).pass, false);
assert.equal(depth({ stage0: true, anti_pattern: true }).pass, false);
assert.equal(depth({ iron_law: 0, verify: 3, converge: 3 }).pass, false);
assert.equal(depth({ verify: 0 }, { verify: 2 }, { verify: 3, anti_pattern: true }).total, 12);
assert.equal(depth({}, { anti_pattern: true }, { anti_pattern: true }).pass, false);
for (const verify of [undefined, '2', true, 1.5, -1, 4]) assert.throws(() => depth({ verify }));
for (const bad of [{ stage0: 'false' }, { notes: null }, { anti_pattern: 0 }, { extra: true }]) {
  assert.throws(() => depth(bad));
}
const ok = '{"ok":true,"notes":"fine"}', no = '{"ok":false,"notes":"wrong"}';
for (const mode of ['routing', 'simple', 'nudge', 'question']) {
  assert.equal(score(mode, [no, ok, no]).pass, false);
  assert.equal(score(mode, [ok, no, ok]).pass, true);
  for (const bad of ['{}', 'no', 'extra ' + ok, '{"ok":"true","notes":"wrong type"}']) {
    assert.throws(() => score(mode, [bad]));
  }
}

const packet = (content, finish_reason = 'stop') => ({
  choices: [{ finish_reason, message: { content, reasoning_content: 'PRIVATE' } }],
});
const opts = options(['--repeat', '3']);
for (const item of cases) {
  let calls = 0;
  const row = await evaluate(item, opts, { skill, rubric }, async (model, system, user, judging) => {
    if (++calls === 1) {
      assert.equal(judging, false);
      assert.equal(user, item.prompt);
      assert.doesNotMatch(user, /\*\*(?:Typical|Expected)/i);
      assert.ok(!system.includes(item.expected));
      return completion(packet('response'));
    }
    assert.equal(judging, true);
    assert.deepEqual(JSON.parse(user), { question: item.prompt, expected: item.expected, answer: 'response' });
    return completion(packet(item.mode === 'depth' ? JSON.stringify(vote) : ok));
  });
  assert.equal(row.pass, true, `Case ${item.id}: ${row.error}`);
  assert.equal(row.reviews.length, 3);
  assert.equal(calls, 4);
  assert.doesNotMatch(JSON.stringify(row), /PRIVATE/);
}

const samples = [];
for (const bad of [packet(''), packet('partial', 'length'), packet('PRIVATE-KEY'), {}]) {
  const row = await evaluate(cases[0], opts, { skill, rubric }, async () => completion(bad, 'PRIVATE-KEY'));
  assert.equal(row.pass, null);
  assert.equal(row.total, null);
  assert.equal(row.reviews.length, 0);
  assert.doesNotMatch(JSON.stringify(row), /PRIVATE/);
  samples.push(row);
}
const replies = ['response', JSON.stringify(vote), 'invalid JSON', JSON.stringify(vote)];
const broken = await evaluate(cases[0], opts, { skill, rubric }, async () => replies.shift());
assert.equal(broken.answer, 'response');
assert.equal(broken.reviews[1], 'invalid JSON');
assert.equal(broken.pass, null);
const interrupted = await evaluate(cases[0], opts, { skill, rubric }, async (_, __, ___, judging) => {
  if (judging) throw Error('PRIVATE');
  return 'valid generation';
});
assert.equal(interrupted.pass, null);
assert.doesNotMatch(JSON.stringify(interrupted), /PRIVATE/);
assert.deepEqual(summarize([...samples, broken, interrupted, depth({}), depth({ stage0: true, verify: 1 }),
  score('simple', [no])]), { passed: 2, failed: 1, unscored: 6, deferred: 1, mean: '12.00' });

const cli = fileURLToPath(new URL('../evals/run_evals.mjs', import.meta.url));
const dry = spawnSync(process.execPath, [cli, '--dry-run', '--limit', '1'], {
  encoding: 'utf8', env: { ...process.env, DEEPSEEK_API_KEY: '' },
});
assert.equal(dry.status, 0, dry.stderr);
assert.match(dry.stdout, /Validated 28 cases/);
assert.match(dry.stdout, /Dry run only/);
console.log('PASS adherence runner — all modes, strict inputs, raw records, scoring and unscored failures');
