#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLab, compare } from './core.mjs';

const read=path=>readFileSync(path,'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const parse=path=>JSON.parse(read(path));
const here=file=>new URL(file,import.meta.url);
export const tasks=parse(here('public.json'));
export const models=parse(here('key.json'));
export const lab=createLab(tasks,models);
export function prompt(arm) {
  const prefix=arm==='skill' ? 'Use this protocol for the exercise.\n'+read(here('protocol.txt'))+'\n'
    : arm==='chat' ? read(here('chat.txt')).trim()+'\n\n' : arm==='baseline' ? '' : null;
  if (prefix===null) throw Error('Expected baseline, skill or chat');
  const records=tasks.map(t=>({...t,scheduled:models[t.id].challenge}));
  return prefix+read(here('instructions.txt')).trim()+'\n\n'+JSON.stringify(records);
}
export function replay(answers) {
  const {study}=createLab(tasks,models,answers);
  return {study,skill:compare(study.baseline,study.skill),chat:compare(study.baseline,study.chat)};
}
function main([op,...p]) {
  if (op==='prompt' && p.length===1) return process.stdout.write(prompt(p[0]));
  if (op==='follow' && p.length===1) return process.stdout.write(lab.follow(parse(p[0])));
  let result;
  const pair=(a,b)=>lab.score(parse(a),parse(b));
  if (op===undefined) result=replay(parse(here('answers.json')));
  else if (op==='score' && p.length===2) result=pair(...p);
  else if (op==='compare' && p.length===4) {
    const baseline=pair(p[0],p[1]),other=pair(p[2],p[3]);
    result={study:{baseline,other},...compare(baseline,other)};
  } else throw Error('Use no arguments, prompt baseline|skill|chat, follow first.json, score first.json second.json, or compare a1.json a2.json b1.json b2.json');
  console.log(JSON.stringify(result,null,2));
  if (result.totals?.invalid || Object.values(result.study||{}).some(v=>v.totals.invalid)) process.exitCode=2;
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode=1; }
}
