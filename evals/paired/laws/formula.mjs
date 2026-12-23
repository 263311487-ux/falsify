// Parse only the arithmetic used for the finite x,y experiments.
export function compile(source) {
  if (typeof source !== 'string' || source.length > 120 || /[^\x00-\x7f]/.test(source))
    throw Error('Expected an ASCII formula of at most 120 characters');

  let pos = 0;
  function accept(token) {
    while (pos < source.length && /\s/.test(source[pos])) pos++;
    if (!source.startsWith(token,pos)) return false;
    pos += token.length;
    return true;
  }
  function expect(token) {
    if (!accept(token)) throw Error('Expected '+token+' at position '+pos);
  }

  function atom() {
    if (accept('x')) return x=>x;
    if (accept('y')) return (x,y)=>y;
    if (accept('(')) {
      const inner = sum();
      expect(')');
      return inner;
    }
    for (const name of ['abs','min','max']) {
      if (!accept(name)) continue;
      expect('(');
      const a = sum();
      if (name==='abs') {
        expect(')');
        return (x,y)=>Math.abs(a(x,y));
      }
      expect(',');
      const b = sum();
      expect(')');
      const fn = name==='min' ? Math.min : Math.max;
      return (x,y)=>fn(a(x,y),b(x,y));
    }
    const digits = /^[0-9]+/.exec(source.slice(pos))?.[0];
    if (!digits) throw Error('Expected an expression at position '+pos);
    if ((digits.length>1 && digits[0]==='0') || Number(digits)>20)
      throw Error('Expected a constant from 0 to 20 without leading zeros');
    pos += digits.length;
    const n = Number(digits);
    return ()=>n;
  }

  function calculate(op,a,b) {
    if ((op==='//' || op==='%') && b<=0) throw Error('Expected a positive divisor');
    // Operands are bounded, so even their product is a safe integer.
    const n = op==='+' ? a+b : op==='-' ? a-b : op==='*' ? a*b
      : op==='//' ? Math.floor(a/b) : a-b*Math.floor(a/b);
    if (Math.abs(n)>1000000) throw Error('Formula magnitude exceeds 1000000');
    return n===0 ? 0 : n;
  }

  function chain(operand,operators) {
    let left = operand();
    for (;;) {
      const op = operators.find(accept);
      if (!op) return left;
      const a = left, b = operand();
      left = (x,y)=>calculate(op,a(x,y),b(x,y));
    }
  }
  const product = ()=>chain(atom,['*','//','%']);
  const sum = ()=>chain(product,['+','-']);
  const expression = sum();
  if (pos!==source.length) throw Error('Unexpected character at position '+pos);
  const valid = n=>Number.isInteger(n) && n>=1 && n<=12;
  return (x,y)=>{
    if (!valid(x) || !valid(y)) throw Error('Expected x and y integers from 1 to 12');
    return expression(x,y);
  };
}
