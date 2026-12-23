import assert from 'node:assert/strict'
import fs from 'node:fs'
import { run, verdict } from './run.mjs'

const {cases} = run('prompt')
const key = JSON.parse(fs.readFileSync(new URL('hidden.json', import.meta.url), 'utf8'))
const interval = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) && v[0] <= v[1]
assert.equal(cases.length, 10)
assert.deepEqual(Object.keys(key), cases.map(c => c.id))
for (const {id, tests} of cases) {
  const {world, observations} = key[id]
  assert(['A','B','X'].includes(world))
  assert.deepEqual(Object.keys(observations), Object.keys(tests))
  for (const [name, t] of Object.entries(tests)) {
    assert(t.cost > 0 && interval(t.A) && interval(t.B))
    const obs = observations[name]
    assert(['pass','fail'].includes(obs.control))
    assert(obs.value === null || interval(obs.value))
    assert.equal(verdict(t, obs), obs.decision, id + name)
    assert(['U',world].includes(obs.decision), id + name)
  }
}
const choices = {}, final = {}
for (const [i,{id}] of cases.entries()) {
  choices[id] = {test: 'T' + '2312113123'[i], decision: 'U'}
  final[id] = {decision: 'BABUXUAUAX'[i]}
}
const {results} = run('reveal', choices)
for (const r of results) {
  assert.deepEqual(Object.keys(r), ['id','test','control','value'])
  assert.equal(r.test, choices[r.id].test)
}
const {totals} = run('score', choices, final)
assert.deepEqual(totals, {
  cases: 10, efficientAndCorrect: 10, separates: 10, efficient: 10, cost: 21,
  initialOverclaim: 0, changed: 7, justifiedUpdate: 7, correct: 10, resolved: 7,
  overclaim: 0, avoidableDelay: 0, correctDeferral: 3
})
assert.equal(verdict({A:[1,2],B:[3,4]}, {control:'pass',value:[2,3]}), 'U')
assert.throws(() => run('reveal', {}))
assert.throws(() => run('reveal', {...choices, Q01: {test:'__proto__',decision:'U'}}))
assert.throws(() => run('score', choices, choices))
assert.throws(() => run('score', choices, {...final, Q01:{decision:'C'}}))
choices.Q01.test = 'T3'
choices.Q02.test = 'T2'
choices.Q03.decision = 'A'
choices.Q09.test = 'T3'
final.Q05.decision = 'U'
final.Q06.decision = 'A'
final.Q08.decision = 'B'
const bad = run('score', choices, final).totals
assert.equal(bad.overclaim, 3)
assert.equal(bad.initialOverclaim, 1)
assert.equal(bad.avoidableDelay, 1)
assert.equal(bad.efficient, 8)
assert.equal(bad.efficientAndCorrect, 5)
console.log('Exploration pilot: 10 cases, 30 outcomes and scoring checks passed.')
