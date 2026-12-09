// Math typesetting: problems are written in plain text (√24, x², 3/4) and typeset with KaTeX when shown.
// Checks, without a browser, that the converter finds the math in a sentence, turns it into the right LaTeX,
// and that every problem, choice, answer and explanation the extra packs generate typesets with no error.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const h = read('public/index.html'), host = read('public/host.html');
const grab = (src, re) => { const m = src.match(re); assert.ok(m, 'missing ' + re); return m[0]; };
const KX = /<script>\/\*! KaTeX[\s\S]*?<\/script>/, BLOCK = /\/\* -{10} math typesetting[\s\S]*?\/\* -{10} end math typesetting -{10} \*\//;

const win = {};
new Function('module', 'exports', 'define', grab(h, KX).replace(/^<script>|<\/script>$/g, '').replace(/<\\\/script/g, '</script')).call(win, undefined, undefined, undefined);
const katex = win.katex; assert.ok(katex && katex.renderToString, 'KaTeX did not load');
const TeX = new Function('window', 'katex', grab(h, BLOCK) + ';return TeX')({ katex }, katex);
const tex = s => TeX.split(s).map(p => p.m ? '$' + TeX.conv(p.s) + '$' : p.s).join('');

test('the game and the teacher screen carry the same KaTeX and the same converter', () => {
  assert.equal(grab(host, KX), grab(h, KX));
  assert.equal(grab(host, BLOCK), grab(h, BLOCK));
  assert.ok(!/url\(fonts\//.test(grab(h, /<style>\/\*! KaTeX[\s\S]*?<\/style>/)), 'fonts must be inlined: the artifact cannot load files');
});

test('math in a sentence becomes LaTeX, prose stays text', () => {
  const cases = [
    ['√24 = ?', '$\\sqrt{24}=\\mathord{?}$'],
    ['Write √150 in simplest radical form.', 'Write $\\sqrt{150}$ in simplest radical form.'],
    ['3√2 · 5√6 = ?', '$3\\sqrt{2}\\cdot 5\\sqrt{6}=\\mathord{?}$'],
    ['(3/4) ÷ (5/6) = ?', '$\\left(\\dfrac{3}{4}\\right)\\div \\left(\\dfrac{5}{6}\\right)=\\mathord{?}$'],
    ['6/0 = ?', '$\\dfrac{6}{0}=\\mathord{?}$'],
    ['Simplify: (x² − 5x + 6)/(x² + 4x − 12)', 'Simplify: $\\dfrac{x^{2}-5x+6}{x^{2}+4x-12}$'],
    ['Evaluate 16^(3/2).', 'Evaluate $16^{3/2}$.'],
    ['Evaluate 5⁵ · 5⁻⁴.', 'Evaluate $5^{5}\\cdot 5^{-4}$.'],
    ['Write √5 · ∛5 as a single radical.', 'Write $\\sqrt{5}\\cdot \\sqrt[3]{5}$ as a single radical.'],
    ['⁶√25', '$\\sqrt[6]{25}$'],
    ['Law of Sines: b/sin B = a/sin A.', 'Law of Sines: $\\dfrac{b}{\\sin B}=\\dfrac{a}{\\sin A}$.'],
    ['Is ∂f/∂x at (−2, 1) positive, negative or zero?', 'Is $\\dfrac{\\partial f}{\\partial x}$ at $(-2,1)$ positive, negative or zero?'],
    ['F = ⟨2x − 2y, 2x⟩. Is ∇ · F positive, negative or zero?', '$F=\\langle 2x-2y,2x\\rangle $. Is $\\nabla \\cdot F$ positive, negative or zero?'],
    ['Without integrating: is ∬_R y³ dA positive?', 'Without integrating: is $\\iint _{R}\\,y^{3}\\,dA$ positive?'],
    ['A 45-45-90 triangle has legs of length 10.', 'A 45-45-90 triangle has legs of length 10.'],
    ['In parallelogram ABCD, m∠A = 102°. Find m∠D.', 'In parallelogram ABCD, $m\\angle A=102^\\circ $. Find $m\\angle D$.'],
    ['△ABC ≅ △XYZ. Which statement must be true?', '$\\triangle ABC\\cong \\triangle XYZ$. Which statement must be true?'],
    ['Write √(−32) in terms of i, in simplest form.', 'Write $\\sqrt{-32}$ in terms of $i$, in simplest form.'],
    ['A cube of iron (density 7.9 g/cm³) has edge 7 cm.', 'A cube of iron (density 7.9 g/cm³) has edge 7 cm.'],
    ['Give the answer in terms of π (type the number in front of π).', 'Give the answer in terms of $\\pi $ (type the number in front of $\\pi $).'],
    ['Simplify the difference quotient: [1/(x + h) − 1/x] / h', 'Simplify the difference quotient: $\\dfrac{\\dfrac{1}{x+h}-\\dfrac{1}{x}}{h}$'],
    ['−7/3', '$-\\dfrac{7}{3}$'],
    ['Undefined', 'Undefined'],
    ['Saddle point', 'Saddle point'],
  ];
  for (const [src, want] of cases) assert.equal(tex(src), want, src);
});

/* every string the extra packs make, through the converter and KaTeX in strict mode: no fallback to plain text */
const code = [/const ri=\(a,b\)=>[^\n]*/, /const nm=n=>[^\n]*/, /const gcd=[^\n]*/, /function sqf[^\n]*/, /function ex\(c[^\n]*/, /const r1=[^\n]*/,
  /const chq=[^\n]*/, /function parse\(s\)[^\n]*/, /\/\* -{10} Pre-Calculus Readiness pack[\s\S]*?\/\* -{10} end of extra packs -{10} \*\//].map(re => grab(h, re)).join('\n');
const G = new Function(code + ';return {PCR_TOP,FACT_TOP,PALG_TOP,VC_TOP}')();
for (const [k, tops] of Object.entries(G)) test(`${k}: every problem typesets`, () => {
  let math = 0;
  for (const tp of tops) for (let t = 1; t <= 4; t++) for (let n = 0; n < 60; n++) {
    const p = tp.f(t); if (!p) continue;
    for (const s of [p.q, ...(p.ch || []), p.as || '', String(p.ex || '')]) for (const part of TeX.split(s)) {
      const joined = TeX.split(s).map(x => x.s).join('');
      assert.equal(joined, s, `split lost text in "${s}"`);
      if (!part.m) continue; math++;
      const l = TeX.conv(part.s);
      assert.doesNotThrow(() => katex.renderToString(l, { throwOnError: true, strict: 'error' }), `${tp.id} ★${t}: "${part.s}" → ${l}`);
    }
  }
  assert.ok(math > 500, `only ${math} math runs found`);
});
