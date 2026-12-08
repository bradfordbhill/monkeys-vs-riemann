// Problem generators for the Pre-Calculus Readiness and Basic Math Facts packs, run thousands of times at every tier without a
// browser. Each problem's expression is evaluated by a small independent parser (complex numbers, radicals, superscripts) and
// compared with the answer: a typed answer must equal the question's value and pass the game's own checker (simplified, reduced);
// a multiple-choice problem must have exactly one choice equal to the question's expression and three that differ.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const h = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const grab = re => { const m = h.match(re); assert.ok(m, 'missing ' + re); return m[0]; };
const code = [/const ri=\(a,b\)=>[^\n]*/, /const nm=n=>[^\n]*/, /const gcd=[^\n]*/, /function sqf[^\n]*/, /function ex\(c[^\n]*/, /const r1=[^\n]*/,
  /const chq=[^\n]*/, /function parse\(s\)[^\n]*/, /\/\* -{10} Pre-Calculus Readiness pack[\s\S]*?\/\* -{10} end of extra packs -{10} \*\//].map(grab).join('\n');
const G = new Function(code + ';return {PCR_TOP,FACT_TOP,PALG_TOP,parse,sqf,gcd}')();

/* ---- a tiny evaluator over complex numbers for the game's plain-text math ---- */
const C = (re, im = 0) => ({ re, im });
const add = (a, b) => C(a.re + b.re, a.im + b.im), subc = (a, b) => C(a.re - b.re, a.im - b.im);
const mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a, b) => { const d = b.re * b.re + b.im * b.im; if (!d) throw new Error('÷0'); return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const powi = (a, n) => { let r = C(1); for (let i = 0; i < Math.abs(n); i++) r = mul(r, a); return n < 0 ? div(C(1), r) : r; };
const real = a => { if (Math.abs(a.im) > 1e-9) throw new Error('needs a real'); return a.re; };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function evaluate(src, vars) {
  const s = src.replace(/\[/g, '(').replace(/\]/g, ')').replace(/\s+/g, ''); let i = 0;
  const peek = () => s[i], isSup = c => c && (SUP.includes(c) || c === '⁻');
  const supNum = () => { let neg = false, d = ''; if (s[i] === '⁻') { neg = true; i++ } while (s[i] && SUP.includes(s[i])) d += SUP.indexOf(s[i++]); return (neg ? -1 : 1) * +d; };
  function expr() { let v = term(); while (peek() === '+' || peek() === '−' || peek() === '-') { const o = s[i++]; const w = term(); v = o === '+' ? add(v, w) : subc(v, w); } return v; }
  function term() { let v = seq(); for (;;) { const o = peek(); if (o === '/' || o === '÷') { i++; v = div(v, seq()); } else if (o === '·' || o === '×') { i++; v = mul(v, seq()); } else return v; } }
  function seq() { if (peek() === '−' || peek() === '-') { i++; return mul(C(-1), seq()); } let v = power(); while (i < s.length && /[\d.(xyhi√∛|⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(peek()) && !(peek() === '|' && absDepth > 0)) v = mul(v, power()); return v; }
  let absDepth = 0;
  function power() { let v = atom(); for (;;) { if (isSup(peek())) v = powi(v, supNum()); else if (peek() === '^') { i++; assert.equal(s[i++], '('); let neg = 1; if (s[i] === '−') { neg = -1; i++ } const m = s.slice(i).match(/^(\d+)\/(\d+)\)/); assert.ok(m, 'bad rational exponent in ' + src); i += m[0].length; const b = real(v); assert.ok(b > 0, 'rational power of a non-positive base'); v = C(Math.pow(b, neg * m[1] / m[2])); } else return v; } }
  function radicand() { if (peek() === '(' || /[xyh]/.test(peek())) return atom(); let d = ''; while (/[\d.]/.test(peek())) d += s[i++]; assert.ok(d, 'radical without a radicand in ' + src); return C(+d); }
  function root(n) { const r = radicand(); if (n === 2) { if (Math.abs(r.im) > 1e-9) throw new Error('complex radicand'); return r.re >= 0 ? C(Math.sqrt(r.re)) : C(0, Math.sqrt(-r.re)); } const b = real(r); return C(n % 2 ? Math.sign(b) * Math.abs(b) ** (1 / n) : (assert.ok(b >= 0), b ** (1 / n))); }
  function atom() {
    const c = peek();
    if (c === '(') { i++; const v = expr(); assert.equal(s[i++], ')', 'unclosed ( in ' + src); return v; }
    if (c === '|') { i++; absDepth++; const v = expr(); absDepth--; assert.equal(s[i++], '|'); return C(Math.hypot(v.re, v.im)); }
    if (c === '√') { i++; return root(2); }
    if (c === '∛') { i++; return root(3); }
    if (isSup(c)) { const n = supNum(); assert.equal(s[i++], '√', 'index without √ in ' + src); return root(n); }
    if (c === 'i') { i++; return C(0, 1); }
    if (/[xyh]/.test(c)) { i++; return C(vars[c]); }
    let d = ''; while (/[\d.]/.test(peek())) d += s[i++]; if (!d) throw new Error(`can't read "${s.slice(i)}" in ${src}`); return C(+d);
  }
  const v = expr(); if (i !== s.length) throw new Error(`left over "${s.slice(i)}" in ${src}`); return v;
}
const close = (a, b) => Math.hypot(a.re - b.re, a.im - b.im) <= 1e-9 * Math.max(Math.hypot(b.re, b.im), Math.hypot(a.re, a.im)) + 1e-300;
const points = [{ x: 1.37, y: 0.61, h: 0.23 }, { x: 2.11, y: 1.73, h: 0.41 }, { x: 0.53, y: 2.29, h: 0.17 }];
const same = (e1, e2) => points.every(p => close(evaluate(e1, p), evaluate(e2, p)));

/* the expression a question asks about, or null when it has no single expression to check */
function exprOf(q) {
  let m;
  if ((m = q.match(/^Write (.*) (?:in terms of i|as a single radical|in simplest radical form)/))) return m[1];
  if ((m = q.match(/^Evaluate (.*?)(?: when x = (\S+) and y = (\S+?))?\.( |$)/))) return m[2] ? null : m[1];
  if ((m = q.match(/^Divide (.*) by (.*?)\.$/))) return `(${m[1]})/(${m[2]})`;
  if ((m = q.match(/^Simplify the complex fraction (.*?)\. /))) return m[1];
  if (/^(Expand .*What is|Use Pascal|Find the coefficient|For f)/.test(q)) return null;
  if ((m = q.match(/^[^:]*: (.*?)\.?$/))) return m[1];
  return null;
}
const vEval = q => { const m = q.match(/^Evaluate (.*?) when x = (\S+) and y = (\S+?)\.$/); if (!m) return null; const n = t => +t.replace('−', '-'); return evaluate(m[1].replace(/·/g, '·'), { x: n(m[2]), y: n(m[3]), h: 0 }); };

const words = q => q.replace(/ of /g, ' × ').replace(/%/g, '/100');
function checkTyped(p, tag) {
  assert.ok(Number.isFinite(p.a), tag + ' answer is not a number');
  const typed = (p.as || nm(p.a)).replace('−', '-'), u = G.parse(typed); /* players type an ASCII minus */
  assert.ok(u, `${tag}: the checker can't read the answer ${typed}`);
  assert.ok(Math.abs(u.v - p.a) < 1e-6 * Math.max(1, Math.abs(p.a)), `${tag}: answer ${typed} ≠ ${p.a}`);
  assert.ok(!(u.rad && G.sqf(u.r)[0] > 1), `${tag}: answer ${typed} is not in simplest radical form`);
  assert.ok(!(u.d > 1 && Number.isInteger(u.c) && G.gcd(u.c, u.d) > 1), `${tag}: answer ${typed} is not reduced`);
  let want = null;
  if (/ = \?$/.test(p.q)) want = evaluate(words(p.q.replace(/ = \?$/, '')), {});
  else if (/^\? |\?/.test(p.q) && / = /.test(p.q)) { const [l, r] = words(p.q.replace('?', '(' + p.a + ')')).split(' = '); assert.ok(close(evaluate(l, {}), evaluate(r, {})), `${tag}: ${p.q} with ${p.a}`); return true; }
  else want = vEval(p.q) || (exprOf(p.q) ? evaluate(exprOf(p.q), {}) : null);
  if (want) assert.ok(close(C(p.a), want), `${tag}: "${p.q}" is ${want.re}${want.im ? '+' + want.im + 'i' : ''}, answer says ${p.a}`);
  return !!want;
}
const nm = n => n < 0 ? '−' + (-n) : '' + n;
function checkChoice(p, tag) {
  assert.equal(p.ch.length, 4, tag + ' needs 4 choices'); assert.equal(new Set(p.ch).size, 4, `${tag}: repeated choice in ${p.ch.join(' | ')}`);
  assert.ok(p.a >= 0 && p.a < 4);
  const e = / = \?$/.test(p.q) ? p.q.replace(/ = \?$/, '') : exprOf(p.q), right = p.ch[p.a];
  if (right === 'Undefined') { assert.throws(() => evaluate(e, points[0]), /÷0/, `${tag}: says undefined but has a value`); return true; }
  if (!e || /[ᵃᵇ]/.test(e + right) || /Prime/.test(right)) return false;
  assert.ok(same(e, right), `${tag}: "${p.q}" ≠ right choice ${right}`);
  /* "factor completely" may offer an equal but less factored choice; anything else equal to the question is a second right answer */
  const fs = x => (x.match(/\([^()]*\)[²³]?|^[^(]+/g) || []).sort().join('·');
  for (const w of p.ch) if (w !== right && !/Prime|Undefined/.test(w)) { let eq = false; try { eq = same(e, w) } catch (_) { } assert.ok(!eq || /^Factor completely/.test(p.q) && fs(w) !== fs(right), `${tag}: wrong choice ${w} also equals "${e}"`); }
  return true;
}

for (const [pack, TOP] of [['pcr', G.PCR_TOP], ['facts', G.FACT_TOP], ['palg', G.PALG_TOP]])
  for (const tp of TOP) test(`${pack} · ${tp.n}`, () => {
    let n = 0, checked = 0; const qs = new Set();
    for (let t = 1; t <= 4; t++) for (let k = 0; k < 1500; k++) {
      const p = tp.f(t), tag = `${tp.id} ★${t} "${p.q}"`; n++; qs.add(p.q);
      assert.equal(typeof p.q, 'string'); assert.ok(p.ex && typeof p.ex === 'string', tag + ' has no explanation');
      assert.ok(!/undefined|NaN|Infinity|\+ −|− −|\+ -|(^|[^\d.])1[xyi]|(^|[^\d.])0[xyi]/.test(p.q + ' ' + (p.ch || []).join(' ')), `${tag}: malformed text ${(p.ch || []).join(' | ')}`);
      if (p.ch) { if (checkChoice(p, tag)) checked++; } else if (checkTyped(p, tag)) checked++;
    }
    assert.ok(qs.size > 40, `${tp.id}: only ${qs.size} different problems`);
    assert.ok(checked / n > 0.5, `${tp.id}: only ${checked} of ${n} problems could be checked`);
  });
