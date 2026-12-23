import { auditVariables } from './variables.mjs';

// Known JSON behavior measured in this runtime. Field definitions and the
// sequence of challenges were designed with that behavior in mind.
export function byteTrial(bytes=(s,encoded)=>Buffer.byteLength(encoded?JSON.stringify(s):s,'utf8')) {
  const record = (text,lane,ticket) => ({
    text, lane, ticket,
    points:Array.from(text).length,
    wide:Array.from(text).filter(c=>c.codePointAt(0)>127).length,
    quotes:text.split('"').length-1,
    escapes:Array.from(text).filter(c=>c==='"' || c==='\\').length,
    extra:bytes(text,false)-Array.from(text).length,
    value:bytes(text,true)
  });
  const original=[
    record('aaaa',0,1),record('aa"a',1,2),record('aaéa',1,3),record('aé"a',2,4)
  ];
  const repeat=[
    record('a"aa',0,5),record('éaaa',2,6),record('aa"é',1,7)
  ];
  const boundary=[record('山aaa',0,8)];
  const fresh=[record('a山aa',1,9),record('aaéé',0,10),record('a"éa',2,11)];
  function stage(records,holdout,fields) {
    const row = r=>({inputs:[r.points],value:r.value});
    const plan={version:1,records:records.map(row),
      fields:fields.map(name=>({name,values:records.map(r=>r[name])})),
      holdout:holdout.map(r=>({...row(r),values:fields.map(k=>r[k])}))};
    return {plan,result:auditVariables(plan)};
  }
  const candidates=['quotes','wide','lane','ticket'];
  const prior=original.concat(repeat,boundary);
  const last=record('a\\aa',2,12);
  const history=prior.concat(fresh,last);
  // Only quote marks and backslashes need escaping in this chosen alphabet.
  const predict=text=>bytes(text,false)+2+Array.from(text).filter(c=>c==='"' || c==='\\').length;
  const held=['aa\\a','aé\\a','aa山a','a"\\a','a🙂"a'].map((text,i)=>({
    prediction:predict(text),...record(text,i%3,i+13)
  }));
  return {
    scope:'Known JSON encoding behavior. One runtime. Four code points per string. Comparisons check consistency only.',
    readings:history.concat(held),
    initial:stage(original,repeat,candidates),
    challenge:stage(original,repeat.concat(boundary),candidates),
    revision:stage(prior,fresh,['quotes','extra','lane','ticket']),
    backslash:stage(prior,fresh.concat(last),['quotes','extra','lane','ticket']),
    retest:stage(history,held,['escapes','extra','lane','ticket'])
  };
}
