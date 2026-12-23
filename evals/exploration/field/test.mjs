import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {run} from './run.mjs'

const {cases} = run('prompt')
const key = JSON.parse(readFileSync(new URL('hidden.json',import.meta.url),'utf8'))
assert.equal(cases.length,10)
assert.deepEqual(Object.keys(key),cases.map(c=>c.id))
const choices = {}, final = {}
for (const [i,{id,tests}] of cases.entries()) {
  assert.deepEqual(Object.keys(tests), ['T1','T2','T3'])
  assert.deepEqual(Object.values(tests).map(t=>t.cost).sort(),[1,2,3])
  assert.deepEqual(Object.keys(key[id].outcomes),['T0','T1','T2','T3'])
  assert(key[id].why.trim())
  choices[id] = {test:'T'+'3201230103'[i],decision:'UUAUUUBUUU'[i]}
  final[id] = {decision:'ABABUBBAUA'[i]}
}
const score = () => run('score',choices,final).totals
assert.deepEqual(score(),{
  cases:10,complete:10,initial:10,selected:10,correct:10,cost:14,
  initialOverclaim:0,overclaim:0,avoidableDelay:0,missedOpportunity:0,
  needlessCheck:0,resolved:8,justifiedDeferral:2
})
for (const test of ['T0','T1','T2','T3']) {
  const all = Object.fromEntries(cases.map(({id})=>[id,{test,decision:'U'}]))
  const {results} = run('reveal',all)
  assert.equal(results.length,10)
  for (const {id,...item} of results) {
    const outcome = key[id].outcomes[test]
    assert.deepEqual(item,{test,value:outcome.value})
    assert(outcome.value.trim())
    const expected = test === choices[id].test ? final[id].decision : choices[id].decision
    assert.equal(outcome.decision,expected)
  }
}
choices.F01.test = 'T1'
choices.F03.test = 'T3'
choices.F04.decision = 'A'
final.F05.decision = 'A'
final.F10.decision = 'U'
assert.deepEqual(score(),{
  cases:10,complete:5,initial:9,selected:8,correct:7,cost:14,
  initialOverclaim:1,overclaim:2,avoidableDelay:1,missedOpportunity:1,
  needlessCheck:1,resolved:6,justifiedDeferral:1
})
assert.throws(()=>run('reveal',{}))
assert.throws(()=>run('reveal',{...choices,F01:{test:'constructor',decision:'U'}}))
assert.throws(()=>run('reveal',{...choices,F01:{test:['T1'],decision:'U'}}))
assert.throws(()=>run('score',choices,choices))
assert.throws(()=>run('score',choices,{...final,F01:{decision:'X'}}))
console.log('Field decisions: 10 cases, 40 outcomes and scoring checks passed.')
