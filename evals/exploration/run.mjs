import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
const prompt = read(new URL('public.json', import.meta.url))
const owns = (o, k) => Object.prototype.hasOwnProperty.call(o, k)
const sameKeys = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => owns(o, k))
const overlap = ([a,b], [c,d]) => a <= d && c <= b
const separate = t => !overlap(t.A, t.B)

export function verdict(test, {control, value}) {
  if (control !== 'pass' || value == null) return 'U'
  const a = overlap(test.A, value)
  const b = overlap(test.B, value)
  return a ? (b ? 'U' : 'A') : (b ? 'B' : 'X')
}

function validate(answers, initial) {
  if (!sameKeys(answers, prompt.cases.map(c => c.id))) throw Error('Expected exactly one entry per case ID')
  for (const {id, tests} of prompt.cases) {
    const answer = answers[id]
    if (!sameKeys(answer, initial ? ['test', 'decision'] : ['decision']) ||
        !['A','B','U','X'].includes(answer.decision) ||
        (initial && (typeof answer.test !== 'string' || !owns(tests, answer.test)))) {
      throw Error('Invalid answer for ' + id)
    }
  }
}

export function run(command, choices, final) {
  if (command === 'prompt') return prompt
  if (!['reveal','score'].includes(command)) throw Error('Unknown command')
  validate(choices, true)
  if (command === 'score') validate(final, false)
  const hidden = read(new URL('hidden.json', import.meta.url))
  if (command === 'reveal') {
    const results = prompt.cases.map(({id}) => {
      const {test} = choices[id]
      const {control, value} = hidden[id].observations[test]
      return {id, test, control, value}
    })
    return {format: prompt.format, results}
  }
  const rows = prompt.cases.map(({id, tests}) => {
    const {test, decision: before} = choices[id]
    const after = final[id].decision
    const chosen = tests[test]
    const expected = verdict(chosen, hidden[id].observations[test])
    const minimum = Math.min(...Object.values(tests).filter(separate).map(t => t.cost))
    const correct = after === expected
    const efficient = separate(chosen) && chosen.cost === minimum
    return {id, test, before, after, expected, metrics: {
      efficientAndCorrect: efficient && correct,
      separates: separate(chosen), efficient, cost: chosen.cost,
      initialOverclaim: before !== 'U', changed: before !== after,
      justifiedUpdate: before === 'U' && after !== 'U' && correct,
      correct, resolved: correct && expected !== 'U',
      overclaim: !correct && after !== 'U',
      avoidableDelay: !correct && after === 'U',
      correctDeferral: correct && after === 'U'
    }}
  })
  const totals = {cases: rows.length}
  for (const {metrics} of rows) {
    for (const [k,v] of Object.entries(metrics)) totals[k] = (totals[k] || 0) + Number(v)
  }
  return {totals, rows}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, ...files] = process.argv.slice(2)
    if (!owns({prompt:0, reveal:1, score:2}, command) ||
        files.length !== {prompt:0, reveal:1, score:2}[command]) {
      throw Error('Usage: node run.mjs prompt | reveal choices.json | score choices.json final.json')
    }
    console.log(JSON.stringify(run(command, ...files.map(read)), null, 2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
