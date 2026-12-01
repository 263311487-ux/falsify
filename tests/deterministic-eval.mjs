// Deterministic evaluation: zero-key, zero-network, reproducible protocol logic test.
// Exercises the real routing and red-flag detection without LLM calls.
// This measures protocol adherence (does the coach detect what it should?),
// not reasoning correctness (would an agent follow the advice?).

import assert from 'node:assert/strict';
import { checkClaim, modeRoute } from '../bin/falsify-core.mjs';

let passed = 0, failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('✓', name);
  } catch (e) {
    failed++;
    console.error('✗', name);
    console.error('  ', e.message);
  }
}

// What this establishes: the heuristic coach detects red-flag words, routes modes correctly,
// and produces consistent output for the same input (determinism with fixed seed = no seed needed).
//
// What this does NOT establish: that an agent will follow the protocol, that the protocol
// improves reasoning, or that the detection covers all cases. The CLI uses keywords, not semantics.

console.log('Deterministic protocol logic evaluation (zero-key, zero-network)\n');
console.log('Seed: none (deterministic rules, no randomness)');
console.log('What this measures: protocol coach detects target patterns');
console.log('What this does NOT measure: agent reasoning quality, coverage of edge cases\n');

// Red-flag detection: confident language that should trigger scrutiny
test('detects "definitely" in English', () => {
  const r = checkClaim('The API is definitely the fastest solution');
  assert.ok(r.redFlags.includes('definitely'));
  assert.equal(r.missingCount, 5);
});

test('detects "肯定" in Chinese', () => {
  const r = checkClaim('这个肯定是缓存问题');
  assert.ok(r.redFlags.includes('肯定'));
  assert.equal(r.missingCount, 5);
});

test('detects "obviously" and "best" together', () => {
  const r = checkClaim('This is obviously the best approach');
  assert.ok(r.redFlags.includes('obviously'));
  assert.ok(r.redFlags.includes('best'));
});

test('does not false-positive on "bestiary" or "finest detail"', () => {
  const r1 = checkClaim('download the monster bestiary');
  const r2 = checkClaim('examine the finest detail');
  assert.ok(!r1.redFlags.includes('best'));
  assert.deepEqual(r2.redFlags, []);
});

// Regression for a real defect: an ANSI escape ends in a word character and used to defeat \b matching.
test('detects red flag wrapped in ANSI escapes, claim kept verbatim', () => {
  const raw = '\u001b[31mdefinitely\u001b[0m the cause';
  const r = checkClaim(raw);
  assert.ok(r.redFlags.includes('definitely'));
  assert.equal(r.claim, raw);
});

// Mode routing: different question types get different protocol responses
test('routes live incident to Incident mode', () => {
  const r = modeRoute('production outage, users cannot access the site');
  assert.ok(r.mode.startsWith('Incident'));
});

test('routes low-stakes estimate to Nudge', () => {
  const r = modeRoute('rough estimate for hobby project budget');
  assert.ok(r.mode.startsWith('Nudge'));
});

test('routes high-stakes estimate to Depth, not Nudge', () => {
  const r = modeRoute('rough medication dose for adult patient');
  assert.ok(r.mode.startsWith('Depth'));
});

test('routes simple factual question to Simple', () => {
  const r = modeRoute('What time is it in Tokyo?');
  assert.ok(r.mode.startsWith('Simple'));
});

test('routes architectural decision to Depth', () => {
  const r = modeRoute('Should we use PostgreSQL or MongoDB for this service?');
  assert.ok(r.mode.startsWith('Depth'));
});

test('routes bug investigation to Depth', () => {
  const r = modeRoute('Why is the cache returning stale data?');
  assert.ok(r.mode.startsWith('Depth'));
});

// Observable mentions: the coach detects measurement terms but does not auto-pass
test('detects observable terms but still flags missing stages', () => {
  const r = checkClaim('CPU usage increased by 40% after the deploy');
  assert.ok(r.observableMentions.length >= 2); // CPU, %, or numeric
  assert.equal(r.missingCount, 5); // observable words don't satisfy protocol
});

// Determinism: same input produces same output
test('produces identical results on repeated calls', () => {
  const c = 'The service is slow because of the database';
  const r1 = checkClaim(c);
  const r2 = checkClaim(c);
  assert.deepEqual(r1, r2);
});

// Language detection
test('detects Chinese text', () => {
  const r = checkClaim('这是一个中文测试');
  assert.equal(r.lang, 'zh');
});

test('detects English text', () => {
  const r = checkClaim('This is an English test');
  assert.equal(r.lang, 'en');
});

// Edge case: mixing incident and estimate keywords
test('active failure overrides estimate keywords', () => {
  const r = modeRoute('Production outage; roughly how long to restore?');
  assert.ok(r.mode.startsWith('Incident'));
});

test('capacity planning stays Depth despite estimate words', () => {
  const r = modeRoute('Rough production capacity sizing estimate');
  assert.ok(r.mode.startsWith('Depth'));
});

// Removed by the release gate: a test asserting missingCount === 5 only checks a hard-coded
// constant (checkClaim never marks a stage done). That is a known limitation, listed in
// docs/failure-cases.md, not a behaviour this suite can establish.

console.log(`\n${passed} passed, ${failed} failed`);
console.log('\nWhat these results mean:');
console.log('- PASS: the coach\'s keyword heuristics work as designed');
console.log('- FAIL: the detection rules have a gap or regression');
console.log('- Neither proves the protocol improves agent reasoning (needs paired baseline)');

process.exitCode = failed ? 1 : 0;
