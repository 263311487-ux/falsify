#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBench } from './core.mjs';

const read = path=>readFileSync(path,'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const local = file=>read(new URL(file,import.meta.url));
const json = path=>JSON.parse(read(path));
const fixture = file=>JSON.parse(local(file));
export const items = [fixture('public.json'),fixture('hidden.json'),local('instructions.txt'),
  local('protocol.txt'),local('chat.txt').trim()];
export const bench = createBench(...items);
const getPair = (a,b)=>bench.score(json(a),json(b));
export function replay(answers) {
  const results = Object.fromEntries(Object.entries(answers).map(([arm,{first,second}])=>[arm,bench.score(first,second)]));
  const {baseline,skill,chat} = results;
  return {results,skill:bench.compare(baseline,skill),chat:bench.compare(baseline,chat)};
}
function main(args) {
  const [op,...p] = args;
  if (op==='prompt' && p.length===1) return process.stdout.write(bench.prompt(p[0]));
  if (op==='follow' && p.length===1) return process.stdout.write(bench.follow(json(p[0])));
  let result;
  if (!op) result = replay(fixture('answers.json'));
  else if (op==='score' && p.length===2) result = getPair(...p);
  else if (op==='compare' && p.length===4) {
    const baseline=getPair(p[0],p[1]), other=getPair(p[2],p[3]);
    result={baseline,other,...bench.compare(baseline,other)};
  } else if (op==='matrix' && !p.length) result=bench.matrix();
  else throw Error('Expected no arguments, prompt baseline|skill|chat, follow first.json, score first.json second.json, compare a1.json a2.json b1.json b2.json or matrix');
  console.log(JSON.stringify(result,null,2));
  if (result.unpaired || result.totals?.invalid || result.skill?.unpaired || result.chat?.unpaired) process.exitCode=2;
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode=1; }
}
