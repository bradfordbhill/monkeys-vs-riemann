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
const G = new Function(code + ';return {PCR_TOP,FACT_TOP,PALG_TOP,VC_TOP,parse,sqf,gcd}')();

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

/* ---- Vector Calculus: every question is multiple choice. The sign questions are re-derived numerically from the question's own
   text (field, function, point, region, orientation), so a mismatch between what is shown and the answer key fails. ---- */
const jsx = t => t.replace(/−/g, '-').replace(/²/g, '**2').replace(/³/g, '**3').replace(/⁴/g, '**4').replace(/([xyz])\*\*(\d)/g, '($1**$2)').replace(/e\^y/g, 'Math.exp(y)').replace(/sin x/g, 'Math.sin(x)')
  .replace(/(\d)([xyz(M])/g, '$1*$2').replace(/([xyz)])([xyz(M])/g, '$1*$2').replace(/([xyz]) ([xyz])/g, '$1*$2');
const fn = t => { const f = new Function('x', 'y', 'z', 'return ' + jsx(t)); f(0.3, 0.2, 0.1); return f; };
const vecOf = q => q.match(/F = ⟨([^⟩]*)⟩/)[1].split(', ').map(fn);
const fOf = q => fn(q.match(/f\(x, y\) = (.*?)(\.| has)/)[1]);
const ptOf = q => q.match(/[Aa]t \((−?\d+), (−?\d+)\)/).slice(1, 3).map(v => +v.replace('−', '-'));
const H = 1e-4, dx = (f, x, y, z = 0) => (f(x + H, y, z) - f(x - H, y, z)) / (2 * H), dy = (f, x, y, z = 0) => (f(x, y + H, z) - f(x, y - H, z)) / (2 * H);
const sgnW = v => Math.abs(v) < 1e-2 ? 'Zero' : v > 0 ? 'Positive' : 'Negative';
const REG = { 'the unit disk x² + y² ≤ 1': (x, y) => x * x + y * y <= 1, 'the square −1 ≤ x ≤ 1, −1 ≤ y ≤ 1': () => true,
  'the upper half-disk x² + y² ≤ 1, y ≥ 0': (x, y) => x * x + y * y <= 1 && y >= 0, 'the right half-disk x² + y² ≤ 1, x ≥ 0': (x, y) => x * x + y * y <= 1 && x >= 0,
  'the square 0 ≤ x ≤ 1, 0 ≤ y ≤ 1': (x, y) => x >= 0 && y >= 0 };
function vcSign(p) {
  const q = p.q, sp = p.sp;
  if (sp.lin) { const [P, Q] = vecOf(q), x = .37, y = -.61; return /curl/.test(q) ? dx(Q, x, y) - dy(P, x, y) : dx(P, x, y) + dy(Q, x, y); }
  if (sp.f) { const f = fOf(q), [x, y] = ptOf(q), m = q.match(/∂f\/∂([xy])/), u = m ? (m[1] === 'x' ? [1, 0] : [0, 1]) : q.match(/direction ⟨(−?1|0), (−?1|0)⟩/).slice(1, 3).map(v => +v.replace('−', '-'));
    return dx(f, x, y) * u[0] + dy(f, x, y) * u[1]; }
  if (sp.dA !== undefined) { const g = fn(q.match(/∬_R (.*?) dA/)[1]), R = REG[q.match(/where R is (.*)\?$/)[1]]; let s = 0; const n = 400, h = 2 / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = -1 + (i + .5) * h, y = -1 + (j + .5) * h; if (R(x, y)) s += g(x, y, 0) * h * h; } return s; }
  if (sp.circ) { const [P, Q] = vecOf(q), cw = /clockwise\?/.test(q) && !/counterclockwise/.test(q); let s = 0; const n = 2000;
    for (let i = 0; i < n; i++) { const t = (i + .5) / n * 2 * Math.PI, x = Math.cos(t), y = Math.sin(t); s += (P(x, y, 0) * -y + Q(x, y, 0) * x) * 2 * Math.PI / n; } return cw ? -s : s; }
  if (sp.flux) { const [P, Q, Rr] = vecOf(q); let s = 0; const n = 200;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2 * n; j++) { const ph = (i + .5) / n * Math.PI, th = (j + .5) / (2 * n) * 2 * Math.PI, x = Math.sin(ph) * Math.cos(th), y = Math.sin(ph) * Math.sin(th), z = Math.cos(ph);
      s += (P(x, y, z) * x + Q(x, y, z) * y + Rr(x, y, z) * z) * Math.sin(ph) * (Math.PI / n) * (Math.PI / n); } return /inward/.test(q) ? -s : s; }
  return null;
}
for (const tp of G.VC_TOP) test(`vc · ${tp.n}`, () => {
  let n = 0, signs = 0; const qs = new Set();
  for (let t = 1; t <= 4; t++) for (let k = 0; k < 600; k++) {
    const p = tp.f(t), tag = `${tp.id} ★${t} "${p.q}"`; n++; qs.add(p.q);
    assert.ok(p.ch && p.ch.length >= 3 && p.ch.length <= 4, tag + ': needs 3 or 4 choices');
    assert.equal(new Set(p.ch).size, p.ch.length, tag + ': repeated choice');
    assert.ok(Number.isInteger(p.a) && p.ch[p.a] !== undefined, tag + ': bad answer index');
    assert.ok(p.ex && typeof p.ex === 'string', tag + ' has no explanation');
    assert.ok(!/(?<!or |is )undefined|NaN|Infinity|\+ −|− −|\+ -|-\d|(^|[^\d.])1[xyz]|(^|[^\d.])0[xyz]|\$\{/.test(p.q + ' ' + p.ch.join(' ') + ' ' + p.ex), `${tag}: malformed text ${p.ch.join(' | ')} / ${p.ex}`);
    if (p.sp && p.sp.crit) { const f = fOf(p.q), e = 1e-3, fxx = (f(e, 0) - 2 * f(0, 0) + f(-e, 0)) / e / e, fyy = (f(0, e) - 2 * f(0, 0) + f(0, -e)) / e / e,
        fxy = (f(e, e) - f(e, -e) - f(-e, e) + f(-e, -e)) / 4 / e / e, D = fxx * fyy - fxy * fxy;
      assert.ok(Math.abs(dx(f, 0, 0)) < 1e-6 && Math.abs(dy(f, 0, 0)) < 1e-6, tag + ': origin is not critical');
      assert.equal(p.ch[p.a], D < 0 ? 'Saddle point' : fxx > 0 ? 'Local minimum' : 'Local maximum', tag); signs++; continue; }
    if (p.sp) { const v = vcSign(p); assert.deepEqual([...p.ch].sort(), ['Negative', 'Positive', 'Zero'], tag);
      assert.ok(Math.abs(v) < 1e-2 || Math.abs(v) > 0.05, `${tag}: value ${v} too close to zero to call`);
      assert.equal(p.ch[p.a], sgnW(v), `${tag}: numeric value ${v}`); signs++; }
  }
  assert.ok(qs.size >= 14, `${tp.id}: only ${qs.size} different problems`);
  if (/vcfield|vcderiv|vcint/.test(tp.id)) assert.equal(signs, n, `${tp.id}: only ${signs} of ${n} sign questions checked`);
});

/* ---- Geometry units 1-3 vocabulary: term ↔ definition matching. Every question has 4 different choices, the right one is the
   asked term's own term or definition, and no distractor is a term listed as also fitting (both directions). ---- */
const GV = new Function([/const ri=\(a,b\)=>[^\n]*/, /const r1=x=>[^\n]*/, /const chq=[^\n]*/, /\/\* -{10} geometry vocabulary[\s\S]*?\/\* -{10} end of geometry vocabulary -{10} \*\//]
  .map(grab).join('\n') + ';return {GVOC,GVU,gVoc,vocG}')();
test('geometry vocabulary banks', () => {
  const all = Object.values(GV.GVOC).flat(), terms = all.map(e => e[0]), defs = all.map(e => e[1]);
  assert.equal(new Set(terms).size, terms.length, 'a term is listed twice'); assert.equal(new Set(defs).size, defs.length, 'a definition is listed twice');
  for (const e of all) { for (const x of e[2] || []) assert.ok(terms.includes(x), `${e[0]} excludes unknown term ${x}`);
    assert.ok(e[1].length <= 90, `${e[0]}: definition too long for a projector`); assert.ok(!/[:.]$|^[A-Z]/.test(e[1]), `${e[0]}: definition should start lowercase with no end punctuation`); }
  assert.deepEqual(Object.keys(GV.GVOC).sort(), ['ang', 'cong', 'pyt', 'quad', 'sim']);
});
for (const id of Object.keys(GV.GVOC)) test(`geometry vocabulary · ${id}`, () => {
  const B = GV.GVOC[id], byT = new Map(), byD = new Map(), seen = new Set();
  for (const u of GV.GVU[id]) for (const e of GV.GVOC[u]) { byT.set(e[0], e); byD.set(e[1][0].toUpperCase() + e[1].slice(1), e); }
  const clash = (a, b) => (a[2] || []).includes(b[0]) || (b[2] || []).includes(a[0]);
  for (let k = 0; k < 3000; k++) {
    const p = GV.gVoc(id), tag = `${id} "${p.q}"`;
    assert.equal(p.ch.length, 4, tag); assert.equal(new Set(p.ch).size, 4, `${tag}: repeated choice`); assert.ok(p.ex, tag);
    assert.ok(!/[:]/.test(p.q.replace(/“.*”/, '')), `${tag}: a colon would confuse the expression checker`);
    const m = p.q.match(/^Which term means “(.*)”\?$/), n = p.q.match(/^What does “(.*)” mean\?$/); assert.ok(m || n, tag);
    const right = m ? [...byT.values()].find(e => e[1] === m[1]) : byT.get(n[1]); assert.ok(right && B.includes(right), `${tag}: asks a term outside ${id}`);
    seen.add(right[0]);
    const pick = c => m ? byT.get(c) : byD.get(c);
    assert.equal(pick(p.ch[p.a]), right, `${tag}: wrong answer key`);
    for (const c of p.ch) { const o = pick(c); assert.ok(o, `${tag}: unknown choice ${c}`); if (o !== right) assert.ok(!clash(right, o), `${tag}: ${o[0]} also fits`); }
  }
  assert.equal(seen.size, B.length, `${id}: some terms never asked`);
});
test('geometry topics mix in vocabulary about one time in five', () => {
  let v = 0; const f = GV.vocG('ang', () => ({ q: 'other' }));
  for (let k = 0; k < 5000; k++) if (f(1).q !== 'other') v++;
  assert.ok(v > 800 && v < 1200, `${v} of 5000`);
});
