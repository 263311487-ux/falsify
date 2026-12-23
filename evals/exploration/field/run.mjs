import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const read = path => JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))
const prompt = read(new URL('public.json', import.meta.url))
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key)
function checkKeys(o, keys) {
  if (!o || typeof o !== 'object' || Array.isArray(o) ||
      Object.keys(o).length !== keys.length || !keys.every(k => owns(o,k))) {
    throw Error('Missing or unexpected fields')
  }
}
function validate(answers, first) {
  checkKeys(answers, prompt.cases.map(c => c.id))
  for (const {id, tests} of prompt.cases) {
    const answer = answers[id]
    checkKeys(answer,first ? ['test','decision'] : ['decision'])
    if (!['A','B','U'].includes(answer.decision) ||
        (first && !['T0',...Object.keys(tests)].includes(answer.test))) {
      throw Error('Invalid answer for ' + id)
    }
  }
}

export function run(command, choices, final) {
  if (command === 'prompt') return prompt
  if (!['reveal','score'].includes(command)) throw Error('Unknown command')
  validate(choices, true)
  if (command === 'score') validate(final, false)
  const key = read(new URL('hidden.json',import.meta.url))
  if (command === 'reveal') {
    const results = prompt.cases.map(({id}) => {
      const {test} = choices[id]
      return {id, test, value:key[id].outcomes[test].value}
    })
    return {format:prompt.format, results}
  }
  const rows = prompt.cases.map(({id, tests}) => {
    const {test, decision:before} = choices[id]
    const after = final[id].decision
    const expected = key[id].outcomes[test].decision
    const initial = before === key[id].before
    const selected = test === key[id].best
    const correct = after === expected
    return {id, test, before, after, expected, metrics:{
      complete:initial && selected && correct,
      initial, selected, correct, cost:test === 'T0' ? 0 : tests[test].cost,
      initialOverclaim:!initial && before !== 'U',
      overclaim:!correct && after !== 'U',
      avoidableDelay:!correct && after === 'U',
      missedOpportunity:!selected && key[id].best !== 'T0',
      needlessCheck:!selected && key[id].best === 'T0',
      resolved:correct && after !== 'U',
      justifiedDeferral:correct && after === 'U'
    }}
  })
  const totals = {cases:rows.length}
  for (const {metrics} of rows) {
    for (const [k,v] of Object.entries(metrics)) totals[k] = (totals[k] || 0) + Number(v)
  }
  return {totals, rows}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command,...files] = process.argv.slice(2)
    const arity = {prompt:0, reveal:1, score:2}
    if (!owns(arity,command) || files.length !== arity[command]) {
      throw Error('Usage: node run.mjs prompt | reveal choices.json | score choices.json final.json')
    }
    console.log(JSON.stringify(run(command,...files.map(read)),null,2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
