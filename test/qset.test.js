// Question sets (teachers' own questions, docs/question-import-spec.md): the validator, the safe text renderer, the expression
// parser and the answer checkers, run without a browser against the QSET block in public/index.html.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const h = read('public/index.html');
const grab = re => { const m = h.match(re); assert.ok(m, 'missing ' + re); return m[0]; };
const KX = /<script>\/\*! KaTeX[\s\S]*?<\/script>/, BLOCK = /\/\* -{10} question sets[\s\S]*?\/\* -{10} end question sets -{10} \*\//;
const win = {};
new Function('module', 'exports', 'define', grab(KX).replace(/^<script>|<\/script>$/g, '').replace(/<\\\/script/g, '</script')).call(win, undefined, undefined, undefined);
const katex = win.katex;
const Q = new Function('katex', grab(BLOCK) + ';return QSET')(katex);
const sample = JSON.parse(read('docs/sample-set.mvr.json'));
const clone = o => JSON.parse(JSON.stringify(o));
const withQ = (...qs) => Object.assign(clone(sample), { questions: qs });
const base = { topic: 'types', prompt: 'Q?' };

test('the game, the teacher screen and the server read sets with the same code', () => {
  const host = read('public/host.html').match(BLOCK); assert.ok(host, 'QSET block missing from host.html');
  assert.equal(host[0], grab(BLOCK));
  assert.match(read('server.js'), /question sets\[\\s\\S\]\*\?/, 'server.js reads the block from index.html');
});
test('the sample file imports cleanly, every question, no warnings', () => {
  const r = Q.validate(JSON.stringify(sample));
  assert.deepEqual(r.errors, []); assert.deepEqual(r.skipped, []); assert.deepEqual(r.warnings, []);
  assert.equal(r.set.qs.length, sample.questions.length);
  assert.equal(r.set.title, 'Sample question set');
});
test('the game carries the same sample file it offers for download', () => {
  const m = h.match(/const QSAMPLE=(\{.*\});\n/); assert.ok(m, 'QSAMPLE missing');
  assert.deepEqual(JSON.parse(m[1]), sample);
});
test('set-level problems refuse the import with a clear message', () => {
  const bad = (f, re) => { const o = clone(sample); f(o); const r = Q.validate(o); assert.ok(!r.set, 'should refuse'); assert.ok(r.errors.some(e => re.test(e)), r.errors.join(' | ')); };
  bad(o => o.format = 'x', /format/);
  bad(o => o.version = 2, /newer copy/);
  bad(o => o.id = 'Bad Id!', /^id/);
  bad(o => o.units = [], /units/);
  bad(o => o.topics[0].unit = 9, /not one of the units/);
  bad(o => o.topics.push(clone(o.topics[0])), /used twice/);
  bad(o => o.questions = [], /questions/);
  assert.match(Q.validate('{ nope').errors[0], /not valid JSON/);
  assert.match(Q.validate('[1,2]').errors[0], /one JSON object/);
});
test('a broken question is skipped with its reason; the rest import', () => {
  const r = Q.validate(withQ(
    { ...base, kind: 'mc', choices: ['a', 'b'], answer: 2 },
    { ...base, kind: 'mc', choices: ['a', 'a'], answer: 0 },
    { ...base, kind: 'multi', choices: ['a', 'b'], answer: [] },
    { ...base, kind: 'num', answer: 'twelve' },
    { ...base, kind: 'text', accept: [] },
    { ...base, kind: 'blanks', prompt: 'x {{1}} {{2}}', blanks: { 1: { accept: ['y'] } } },
    { ...base, kind: 'sorting' },
    { ...base, kind: 'expr', answer: 'x+' },
    { ...base, kind: 'tf', answer: true, topic: 'nope' },
    { ...base, kind: 'tf', answer: true, tier: 7 },
    { ...base, kind: 'tf', answer: true, id: 'same' }, { ...base, kind: 'tf', answer: false, id: 'same' },
    { ...base, kind: 'tf', answer: true }));
  assert.ok(r.set);
  assert.equal(r.set.qs.length, 2);
  const s = r.skipped.join('\n');
  for (const re of [/not a choice number/, /two choices are the same/, /right choice numbers/, /must be a number/, /accepted answers/, /blanks\.2: is missing/,
    /must be one of/, /ends too soon/, /not one of the topics/, /tier: must be/, /"same" is used twice/]) assert.match(s, re);
});
test('hostile text stays text: HTML is escaped, KaTeX cannot link or add classes', () => {
  const html = Q.rich('<script>alert(1)</script><img src=x onerror=alert(1)> "q" \'r\' & $\\href{javascript:alert(1)}{x}$ $\\htmlClass{x}{y}$');
  assert.ok(!/<script|<img|<a |href=|class="x"/i.test(html), html);
  assert.match(html, /&#60;script&#62;/);
  assert.equal(Q.rich('**bold** and *it*\nline'), '<b>bold</b> and <i>it</i><br>line');
  assert.equal(Q.rich('costs \\$5'), 'costs $5');
  assert.match(Q.rich('$\\frac12$'), /katex/);
  assert.match(Q.rich('$\\frac{1}{$'), /\$\\frac\{1\}\{\$/, 'bad LaTeX shows as typed');
  assert.match(Q.rich('$' + 'x+'.repeat(200) + '1$'), /^\$x\+/, 'over-long formulas show as typed');
  assert.equal(Q.rich('a‮b\u0007c'), 'abc', 'bidi overrides and control characters are removed');
});
test('names and headlines are plain words', () => {
  assert.equal(Q.label('Angles & <b>lines</b> "x"'), "Angles and blines/b 'x'");
  const o = clone(sample); o.title = '<i>T</i>'; o.headlines = { '*': ['lab "fails"'], ghost: ['x'] };
  const r = Q.validate(o);
  assert.equal(r.set.title, 'iT/i'); assert.deepEqual(r.set.head['*'], ["LAB 'FAILS'"]);
  assert.ok(r.warnings.some(w => /headlines\.ghost/.test(w)));
});
test('prototype keys in a file change nothing', () => {
  const r = Q.validate('{"format":"monkeys-qset","version":1,"id":"abc","title":"t","__proto__":{"polluted":1},"units":[{"id":1,"name":"u"}],"topics":[{"id":"t","unit":1,"name":"n"}],"headlines":{"__proto__":["X"],"constructor":["Y"]},"questions":[{"kind":"tf","topic":"t","prompt":"p","answer":true,"__proto__":{"x":1}}]}');
  assert.ok(r.set); assert.equal({}.polluted, undefined); assert.equal(Object.keys(r.set.head).length, 0);
});
test('pictures: only data URLs, with a size limit and alt text', () => {
  const png = 'data:image/png;base64,' + 'A'.repeat(400);
  const go = fig => Q.validate(withQ({ ...base, kind: 'tf', answer: true, figure: fig }));
  assert.equal(go({ image: png, alt: 'a dot' }).set.qs.length, 1);
  assert.match(go({ image: 'https://example.com/a.png', alt: 'x' }).errors[0], /No question/);
  assert.match(go({ image: 'https://example.com/a.png', alt: 'x' }).skipped[0], /web links are not allowed/);
  assert.match(go({ image: 'javascript:alert(1)', alt: 'x' }).skipped[0], /data:image/);
  assert.match(go({ image: png }).skipped[0], /alt: is required/);
  assert.match(go({ image: 'data:image/png;base64,' + 'A'.repeat(500 * 1024), alt: 'x' }).skipped[0], /limit is 300 KB/);
  const p = Q.build(go({ image: png, alt: 'a "dot" <x>' }).set.qs[0], go({ image: png, alt: 'x' }).set);
  assert.match(p.f, /^<img class="qimg" src="data:image\/png;base64,A+" width="400" height="300" alt="a &#39;dot&#39; x">$/);
});
test('typed numbers: tolerance, exact form, rounding, extra accepted answers', () => {
  const f = (o, s) => { const r = Q.validate(withQ({ ...base, kind: 'num', ...o })); assert.deepEqual(r.skipped, []); return Q.checkNum(r.set.qs[0].num, s); };
  assert.ok(f({ answer: 12 }, '12').ok); assert.equal(f({ answer: 12 }, '13').ok, false);
  assert.ok(f({ answer: '-3/4' }, '-0.75').ok); assert.ok(f({ answer: '−3/4' }, '-3/4').ok);
  assert.ok(f({ answer: '3√2/2', form: 'exact' }, '3√2/2').ok);
  assert.match(f({ answer: '3√2', form: 'exact' }, '√18').nudge, /simplify/);
  assert.match(f({ answer: '1/2', form: 'exact' }, '2/4').nudge, /reduce/);
  assert.match(f({ answer: '3√2/2', form: 'exact' }, '2.12').nudge, /exact/);
  assert.ok(f({ answer: 3.14159, form: 'hundredth' }, '3.14').ok);
  assert.match(f({ answer: 3.14159, form: 'hundredth' }, '3.1').nudge, /rounding/);
  assert.ok(f({ answer: 2.6, form: 'whole' }, '3').ok);
  assert.ok(f({ answer: 100, tol: 2 }, '98').ok); assert.equal(f({ answer: 100, tol: 2 }, '97').ok, false);
  assert.ok(f({ answer: 200, tolPct: 5 }, '209').ok);
  assert.ok(f({ answer: 0.5, accept: ['1/2'] }, '1/2').ok);
  assert.match(f({ answer: 1 }, '1/').nudge, /can read/);
});
test('typed words: case, spaces, accepted list, one-letter slips', () => {
  const f = (o, s) => Q.checkText(Q.validate(withQ({ ...base, kind: 'text', ...o })).set.qs[0].text, s);
  assert.ok(f({ accept: ['Hypotenuse'] }, '  hypotenuse ').ok);
  assert.ok(f({ accept: ['right angle'] }, 'Right   Angle').ok);
  assert.equal(f({ accept: ['Paris'], case: true }, 'paris').ok, false);
  assert.match(f({ accept: ['hypotenuse'] }, 'hypotenuze').nudge, /spelling/);
  assert.equal(f({ accept: ['hypotenuse'], near: false }, 'hypotenuze').ok, false);
  assert.equal(f({ accept: ['leg'] }, 'log').ok, false, 'short words get no spelling nudge');
  assert.match(f({ accept: ['x'] }, '   ').nudge, /Type/);
});
test('multiple choice, true/false and select-all build and grade', () => {
  const set = Q.validate(sample).set, byId = id => set.qs.find(q => q.id === id);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mc = Q.build(byId('mc'), set, rnd);
  assert.equal(mc.ch[mc.a], '$0.5$'); assert.equal(mc.chh.length, 4); assert.match(mc.ah, /katex/);
  const tf = Q.build(byId('tf'), set, rnd); assert.deepEqual(tf.ch, ['True', 'False']); assert.equal(tf.a, 0); assert.equal(tf.qk, 'mc');
  const m = Q.build(byId('multi'), set, rnd);
  assert.doesNotMatch(m.qh, /select all that apply/, 'the prompt already says so');
  assert.match(Q.build(Q.validate(withQ({ ...base, kind: 'multi', prompt: 'Which are even?', choices: ['2', '3'], answer: [0] })).set.qs[0], set).qh, /select all that apply/);
  assert.ok(Q.checkMulti(m, m.ma).ok); assert.equal(Q.checkMulti(m, m.ma.slice(1)).ok, false);
  assert.equal(Q.checkMulti(m, [0, 1, 2, 3]).ok, false); assert.match(Q.checkMulti(m, []).nudge, /Pick/);
  const fixed = Q.build(Q.validate(withQ({ ...base, kind: 'mc', choices: ['a', 'b', 'All of the above'], answer: 2, shuffle: false })).set.qs[0], set, rnd);
  assert.deepEqual(fixed.ch, ['a', 'b', 'All of the above']);
});
test('fill in the blanks: drop-downs, words and numbers, each marked', () => {
  const set = Q.validate(sample).set, p = Q.build(set.qs.find(q => q.id === 'blanks'), set);
  assert.equal((p.qh.match(/class="blk"/g) || []).length, 3); assert.match(p.qh, /<select class="blk" data-b="1"/);
  assert.ok(Q.checkBlanks(p, { 1: '0', 2: '6', 3: 'Hypotenuse' }).ok);
  const r = Q.checkBlanks(p, { 1: '1', 2: '6', 3: 'hypotenuse' }); assert.equal(r.ok, false); assert.deepEqual(r.marks, { 1: false, 2: true, 3: true });
  assert.match(Q.checkBlanks(p, { 1: '0', 2: '', 3: 'x' }).nudge, /every blank/);
  assert.match(Q.checkBlanks(p, { 1: '0', 2: '6', 3: 'hypotenuze' }).nudge, /spelling/);
  assert.equal(Q.code('blanks', { 1: '0', 2: '6' }), 'blanks:1=0,2=6');
});
test('the expression parser: arithmetic, implicit products, functions, and nothing else', () => {
  const v = (s, x, vars, deg) => Q.fx(s, vars, deg)({ x, y: 2 });
  assert.equal(v('2x + 1', 3), 7); assert.equal(v('2(x+1)^2', 1), 8); assert.equal(v('-x^2', 3), -9);
  assert.equal(v('x^-1', 4), 0.25); assert.equal(v('2^3^2', 0), 512, 'powers group from the right');
  assert.equal(v('xy', 3, ['x', 'y']), 6); assert.equal(v('3 pi', 0), 3 * Math.PI); assert.equal(v('e^x', 0), 1);
  assert.equal(v('sqrt(x) + |x - 10|', 4), 8); assert.equal(v('√x', 9), 3); assert.equal(v('ln(e) + log(100)', 0), 3);
  assert.equal(v('sin(x)cos(x)', 0), 0); assert.ok(Math.abs(v('sin(30)', 0, ['x'], true) - 0.5) < 1e-12);
  assert.equal(v('3 × x − 1', 2), 5); assert.ok(Number.isNaN(v('sqrt(x)', -1))); assert.equal(v('1/x', 0), Infinity);
  for (const bad of ['constructor', 'alert(1)', 'x;1', '2+', '(x', 'x)', 'this', '__proto__', 'Function("x")', '[x]', 'z', '1'.repeat(201)])
    assert.throws(() => Q.fx(bad), undefined, bad);
  assert.throws(() => Q.fx('('.repeat(30) + 'x' + ')'.repeat(30)), /nested/);
});
test('limits: too many questions, too much in pictures', () => {
  const many = withQ(...Array.from({ length: 2001 }, () => ({ ...base, kind: 'tf', answer: true })));
  assert.match(Q.validate(many).errors[0], /limit is 2000/);
  const pic = { image: 'data:image/png;base64,' + 'A'.repeat(290 * 1024), alt: 'x' };
  const heavy = withQ(...Array.from({ length: 16 }, () => ({ ...base, kind: 'tf', answer: true, figure: pic })));
  assert.match(Q.validate(heavy).errors[0], /limit for a set is 3 MB/);
});
test('topics without questions drop out, small topics warn, banks sort by tier', () => {
  const o = withQ({ ...base, kind: 'tf', answer: true, tier: 3 }); o.topics.push({ id: 'empty', unit: 1, name: 'Empty' });
  const r = Q.validate(o);
  assert.deepEqual(r.set.topics.map(t => t.id), ['types']);
  assert.ok(r.warnings.some(w => /"empty".*no questions/.test(w))); assert.ok(r.warnings.some(w => /only 1 question/.test(w)));
  assert.deepEqual(r.set.bank.types, { 1: [], 2: [], 3: [0], 4: [] });
});

test('put in order: shuffled, never shown already in order, ties are interchangeable', () => {
  const set = Q.validate(withQ({ ...base, kind: 'order', items: ['$1$', '$2$', '$2$', '$3$'], labels: ['smallest', 'largest'] })).set;
  for (let s = 1; s < 40; s++) {
    let seed = s; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const p = Q.build(set.qs[0], set, rnd);
    assert.notDeepEqual(p.ot, p.want, 'never already sorted');
    const right = p.want.map(w => p.ot.indexOf(w)); if (p.ot.filter(x => x === '$2$').length === 2) right[2] = p.ot.lastIndexOf('$2$');
    assert.ok(Q.checkOrder(p, right).ok);
    const swapped = right.slice(); [swapped[0], swapped[3]] = [swapped[3], swapped[0]];
    const r = Q.checkOrder(p, swapped); assert.equal(r.ok, false); assert.deepEqual(r.marks, [false, true, true, false]);
  }
  assert.deepEqual(set.qs[0].labels, ['smallest', 'largest']);
  assert.match(Q.validate(withQ({ ...base, kind: 'order', items: ['a', 'a'] })).skipped[0], /all the same/);
  assert.match(Q.validate(withQ({ ...base, kind: 'order', items: ['a'] })).skipped[0], /2–8/);
});
test('sort into groups: every item placed, each in its group', () => {
  const set = Q.validate(withQ({ ...base, kind: 'group', groups: ['Rational', 'Irrational'], items: [{ text: '$\\sqrt9$', group: 0 }, { text: '$\\pi$', group: 1 }, { text: '$0.5$', group: 0 }] })).set;
  const p = Q.build(set.qs[0], set);
  assert.ok(Q.checkGroup(p, p.ga).ok);
  assert.match(Q.checkGroup(p, p.ga.map((g, i) => i ? g : -1)).nudge, /every item/);
  const r = Q.checkGroup(p, p.ga.map(g => 1 - g)); assert.equal(r.ok, false); assert.deepEqual(r.marks, [false, false, false]);
  assert.match(p.ah, /^Rational: [\s\S]*; Irrational: /);
  assert.match(Q.validate(withQ({ ...base, kind: 'group', groups: ['a', 'b'], items: [{ text: 'x', group: 2 }, { text: 'y', group: 0 }] })).skipped[0], /not a group number/);
});
test('matching: pairs, extra right-hand items, shared answers', () => {
  const set = Q.validate(withQ({ ...base, kind: 'match', pairs: [['$\\sin 30^\\circ$', '$\\frac12$'], ['$\\cos 0^\\circ$', '$1$'], ['$\\tan 45^\\circ$', '$1$']], extra: ['$0$'] })).set;
  const p = Q.build(set.qs[0], set);
  assert.equal(p.mr.length, 4);
  const pick = p.mw.map(w => p.mt.indexOf(w)); // both "1" lefts may take the same "1": fix the second
  const ones = p.mt.map((t, i) => t === '$1$' ? i : -1).filter(i => i >= 0); let n = 0; for (let i = 0; i < pick.length; i++) if (p.mw[i] === '$1$') pick[i] = ones[n++];
  assert.ok(Q.checkMatch(p, pick).ok, 'either "1" fits either 1-answer');
  const extra = p.mt.indexOf('$0$'), bad = pick.slice(); bad[0] = extra;
  assert.equal(Q.checkMatch(p, bad).ok, false);
  assert.match(Q.checkMatch(p, pick.map((x, i) => i ? x : -1)).nudge, /every item/);
  assert.match(Q.validate(withQ({ ...base, kind: 'match', pairs: [['a', '1'], ['b', '2']], extra: ['1'] })).skipped[0], /same as a right answer/);
  assert.match(Q.validate(withQ({ ...base, kind: 'match', pairs: [['a', '1'], ['a', '2']] })).skipped[0], /left-hand items are the same/);
});
test('sliders: range, step, tolerance, and a graph that follows the slider', () => {
  const fig = { graph: { window: { x: [-5, 5], y: [-5, 5] }, fns: ['a*x^2'] }, alt: 'a parabola y = a x squared' };
  const set = Q.validate(withQ({ ...base, kind: 'slider', min: -3, max: 3, step: 0.5, answer: 2, bind: 'a', figure: fig })).set;
  const p = Q.build(set.qs[0], set);
  assert.deepEqual([p.sl.min, p.sl.max, p.sl.step, p.sl.tol], [-3, 3, 0.5, 0.25]);
  assert.equal(Q.sl0(p.sl), 0);
  assert.match(p.f, /^<svg viewBox="0 0 400 400" class="qfig" role="img" aria-label="a parabola y = a x squared">/);
  assert.match(p.f, /class="gf"/);
  assert.notEqual(Q.figSVG(p.fig, { a: 1 }), Q.figSVG(p.fig, { a: -1 }), 'the curve moves with the slider');
  assert.ok(Q.checkSlider(p, 2).ok); assert.ok(Q.checkSlider(p, 2.2).ok); assert.equal(Q.checkSlider(p, 1.5).ok, false);
  assert.match(Q.checkSlider(p, NaN).nudge, /slider/);
  const sk = q => Q.validate(withQ({ ...base, kind: 'slider', ...q })).skipped.join('\n');
  assert.match(sk({ min: 0, max: 10, answer: 11 }), /between min and max/);
  assert.match(sk({ min: 5, max: 1, answer: 3 }), /more than min/);
  assert.match(sk({ min: 0, max: 1e6, step: 1, answer: 3 }), /10,000 steps/);
  assert.match(sk({ min: 0, max: 1 }), /needs numbers/);
  assert.match(sk({ min: 0, max: 5, answer: 1, bind: 'a' }), /needs a drawn graph/);
  assert.match(sk({ min: 0, max: 5, answer: 1, bind: 'x', figure: fig }), /one letter/);
  assert.match(sk({ min: 0, max: 5, answer: 1, figure: fig }), /a\*x\^2/, 'a letter the graph uses must be bound');
});
test('drawn graphs: numbers and labels only, all text escaped', () => {
  const go = g => Q.validate(withQ({ ...base, kind: 'tf', answer: true, figure: { graph: g, alt: 'graph' } }));
  const set = go({ window: { x: [0, 10], y: [0, 5], grid: 1 }, fns: [{ fn: 'sqrt(x)', dash: true }], points: [[4, 2, '<b>P</b>']], segs: [[0, 0, 4, 2]], polys: [[[0, 0], [1, 0], [0, 1]]], labels: [[5, 4, 'y = √x & "more"']] }).set;
  const f = Q.build(set.qs[0], set).f;
  assert.match(f, /class="gf dash"/); assert.match(f, /<polygon class="gp"/); assert.match(f, /class="gs"/);
  assert.ok(!/<b>/.test(f)); assert.match(f, /y = √x and &#39;more&#39;/);
  assert.match(go({ window: { x: [0, 1] } }).skipped[0], /window/);
  assert.match(go({ window: { x: [0, 1], y: [0, 1] }, fns: ['alert(1)'] }).skipped[0], /fns\[0\]/);
  assert.match(go({ window: { x: [0, 100], y: [0, 1], grid: 1 } }).skipped[0], /60 grid lines/);
  assert.match(go({ window: { x: [0, 1], y: [0, 1] }, points: [['a', 1]] }).skipped[0], /points\[0\]/);
});
test('number lines: points and rays, open or closed, any order, snapped', () => {
  const set = Q.validate(withQ({ ...base, kind: 'numline', min: -5, max: 5, answer: [{ from: 2, dir: 'right', open: true }, { at: -1 }] })).set;
  const p = Q.build(set.qs[0], set);
  assert.deepEqual(p.nl.ans, [{ k: 'r', v: 2, open: true }, { k: 'p', v: -1, open: false }]);
  assert.ok(Q.checkNumline(p, [{ k: 'p', v: -1 }, { k: 'r', v: 2, open: true }]).ok);
  assert.equal(Q.checkNumline(p, [{ k: 'r', v: 2, open: false }, { k: 'p', v: -1 }]).ok, false, 'closed is not open');
  assert.equal(Q.checkNumline(p, [{ k: 'r', v: 2, open: true }]).ok, false, 'missing the point');
  assert.equal(Q.checkNumline(p, [{ k: 'r', v: 2, open: true }, { k: 'p', v: -1 }, { k: 'p', v: 3 }]).ok, false, 'extra mark');
  assert.match(Q.checkNumline(p, []).nudge, /number line/);
  assert.match(p.ah, /class="nl ans"/); assert.match(p.ah, /ray from 2 to the right \(open\); closed point at -1/);
  assert.match(p.bh, /^<svg viewBox="0 0 600 110" class="nl"/);
  const sk = q => Q.validate(withQ({ ...base, kind: 'numline', min: 0, max: 10, ...q })).skipped.join('\n');
  assert.match(sk({ answer: [{ at: 11 }] }), /off the line/);
  assert.match(sk({ answer: [{ from: 1, dir: 'up' }] }), /left" or "right/);
  assert.match(sk({ answer: [] }), /1–4 points/);
  assert.match(sk({ ticks: 0.1, answer: [{ at: 1 }] }), /40 ticks/);
});
test('hot spots: shapes on a picture or a graph, one marker per right region', () => {
  const png = 'data:image/png;base64,' + 'A'.repeat(400);
  const set = Q.validate(withQ({ ...base, kind: 'hotspot', pick: 2, figure: { image: png, w: 400, h: 300, alt: 'a map' },
    regions: [{ shape: 'circle', x: 100, y: 100, r: 30, right: true }, { shape: 'rect', x: 200, y: 50, w: 80, h: 60, right: true }, { shape: 'poly', pts: [[10, 250], [90, 250], [50, 290]] }] })).set;
  const p = Q.build(set.qs[0], set);
  assert.equal(p.f, '', 'the picture is drawn in the answer area, not above it');
  assert.ok(Q.checkHot(p, [[110, 95], [240, 80]]).ok);
  assert.ok(Q.checkHot(p, [[240, 80], [110, 95]]).ok);
  const two = Q.checkHot(p, [[110, 95], [100, 110]]);
  assert.equal(two.ok, false, 'two markers in one region'); assert.deepEqual(two.marks, [true, true]);
  assert.deepEqual(Q.checkHot(p, [[50, 270], [240, 80]]).marks, [false, true]);
  assert.match(Q.checkHot(p, [[110, 95]]).nudge, /exactly 2/);
  assert.ok(Q.inReg(p.hs.rs[2], 50, 260)); assert.equal(Q.inReg(p.hs.rs[2], 5, 200), false);
  assert.equal((p.ah.match(/class="hok"/g) || []).length, 2);
  const g = Q.validate(withQ({ ...base, kind: 'hotspot', figure: { graph: { window: { x: [-4, 4], y: [-4, 4] }, fns: ['x^2-1'] }, alt: 'parabola' },
    regions: [{ shape: 'circle', x: 0, y: -1, r: 0.5, right: true }] })).set;
  const pg = Q.build(g.qs[0], g);
  assert.ok(Q.checkHot(pg, [[0.2, -1.1]]).ok);
  const F = Q.frame(pg.fig), s = F.S(0, -1), back = F.M(s[0], s[1]);
  assert.ok(Math.abs(back[0]) < 1e-9 && Math.abs(back[1] + 1) < 1e-9, 'screen and graph coordinates round-trip');
  const sk = q => Q.validate(withQ({ ...base, kind: 'hotspot', ...q })).skipped.join('\n');
  assert.match(sk({ regions: [{ shape: 'circle', x: 1, y: 1, r: 1, right: true }] }), /picture to tap on/);
  assert.match(sk({ figure: { image: png, alt: 'x' }, regions: [{ shape: 'blob' }] }), /circle/);
  assert.match(sk({ figure: { image: png, alt: 'x' }, regions: [{ shape: 'circle', x: 1, y: 1, r: 1 }] }), /pick/);
});
test('graph questions: each tool builds its family from the handles and is checked against the answer', () => {
  const W = { x: [-10, 10], y: [-10, 10] };
  const mk = (tool, answer, extra = {}) => { const r = Q.validate(withQ({ ...base, kind: 'graph', window: W, tool, answer, ...extra })); assert.deepEqual(r.skipped, [], tool); return Q.build(r.set.qs[0], r.set); };
  const ok = (p, H, ex) => Q.checkGraph(p, H, ex).ok;
  let p = mk('line', { fn: '2x + 1' });
  assert.ok(ok(p, [[0, 1], [1, 3]])); assert.ok(ok(p, [[-2, -3], [3, 7]])); assert.equal(ok(p, [[0, 1], [1, 4]]), false);
  assert.match(Q.checkGraph(p, [[0, 1]]).nudge, /Place 2 points/);
  p = mk('line', { x: 3 }); assert.ok(ok(p, [[3, 0], [3, 5]])); assert.equal(ok(p, [[3, 0], [4, 5]]), false);
  p = mk('line', { points: [[0, 1], [2, 2]] }); assert.ok(ok(p, [[4, 3], [-2, 0]]));
  p = mk('points', { points: [[1, 2], [-3, 4]] }); assert.ok(ok(p, [[-3, 4], [1, 2]])); assert.equal(ok(p, [[1, 2]]), false); assert.equal(ok(p, [[1, 2], [-3, 4], [0, 0]]), false);
  p = mk('segment', { points: [[0, 0], [4, 2]] }); assert.ok(ok(p, [[4, 2], [0, 0]])); assert.equal(ok(p, [[0, 0], [8, 4]]), false);
  p = mk('ray', { points: [[0, 0], [4, 2]] }); assert.ok(ok(p, [[0, 0], [2, 1]])); assert.equal(ok(p, [[0, 0], [-2, -1]]), false, 'opposite way'); assert.equal(ok(p, [[4, 2], [0, 0]]), false);
  p = mk('parabola', { fn: '(x-1)^2 - 3' }); assert.ok(ok(p, [[1, -3], [2, -2]])); assert.ok(ok(p, [[1, -3], [-1, 1]])); assert.equal(ok(p, [[1, -3], [2, -1]]), false);
  assert.match(Q.checkGraph(p, [[1, -3], [1, 2]]).nudge, /can’t make/);
  p = mk('abs', { fn: '-2abs(x+3) + 4' }); assert.ok(ok(p, [[-3, 4], [-2, 2]])); assert.equal(ok(p, [[-3, 4], [-2, 6]]), false);
  p = mk('sqrt', { fn: 'sqrt(x-2) + 1' }); assert.ok(ok(p, [[2, 1], [6, 3]])); assert.equal(ok(p, [[2, 1], [-2, 3]]), false, 'reflected the wrong way');
  p = mk('sqrt', { fn: '-sqrt(-x)' }); assert.ok(ok(p, [[0, 0], [-4, -2]]));
  p = mk('sin', { fn: '3sin(x)', snap: Math.PI / 2, window: { x: [-2 * Math.PI, 2 * Math.PI], y: [-4, 4] } });
  assert.ok(ok(p, [[0, 0], [Math.PI / 2, 3]])); assert.ok(ok(p, [[Math.PI, 0], [3 * Math.PI / 2, -3]]), 'any midline start works'); assert.equal(ok(p, [[0, 0], [Math.PI, 3]]), false);
  p = mk('exp', { fn: '2^x - 3' }); assert.ok(ok(p, [[5, -3], [0, -2], [1, -1]])); assert.equal(ok(p, [[5, -4], [0, -2], [1, -1]]), false);
  assert.match(Q.checkGraph(p, [[5, -3], [0, -4], [1, -1]]).nudge, /same side of the asymptote/);
  p = mk('log', { fn: 'log(x+1)/log(2)' }); assert.ok(ok(p, [[-1, 5], [0, 0], [1, 1]])); assert.ok(ok(p, [[-1, -7], [3, 2], [7, 3]]));
  p = mk('region', { ineq: 'y < 2x + 1' });
  assert.ok(ok(p, [[0, 1], [1, 3]], { side: 'b', dash: true })); assert.equal(ok(p, [[0, 1], [1, 3]], { side: 'b', dash: false }), false, 'solid is ≤');
  assert.equal(ok(p, [[0, 1], [1, 3]], { side: 'a', dash: true }), false); assert.match(Q.checkGraph(p, [[0, 1], [1, 3]], {}).nudge, /side to shade/);
  p = mk('region', { ineq: 'x >= -2' }); assert.ok(ok(p, [[-2, 0], [-2, 5]], { side: 'a' }));
  assert.match(p.ah, /class="gans gshade"/); assert.match(p.bh, /class="qfig gq"/);
});
test('graph questions: bad answers are refused with a reason', () => {
  const sk = q => Q.validate(withQ({ ...base, kind: 'graph', window: { x: [-5, 5], y: [-5, 5] }, ...q })).skipped.join('\n');
  assert.match(sk({ tool: 'spiral', answer: {} }), /tool: must be one of/);
  assert.match(sk({ tool: 'line', answer: { fn: 'alert(1)' } }), /answer\.fn/);
  assert.match(sk({ tool: 'point', answer: { points: [[0.5, 1]] } }), /snap grid/);
  assert.match(sk({ tool: 'point', answer: { points: [[9, 1]] } }), /outside the window/);
  assert.match(sk({ tool: 'parabola', answer: { fn: 'x^2 + 100' } }), /not drawn anywhere/);
  assert.match(sk({ tool: 'region', answer: { ineq: 'y < x^2' } }), /straight line/);
  assert.match(sk({ tool: 'region', answer: { ineq: '2 < 3' } }), /must be like/);
  assert.match(sk({ tool: 'line', answer: { fn: 'x' }, figure: { graph: { window: { x: [0, 1], y: [0, 1] } }, alt: 'g' } }), /leave it out/);
  assert.match(sk({ tool: 'line', answer: { fn: 'x' }, snap: 0.001 }), /200 steps/);
});
test('typed expressions: equal values, forms, nudges', () => {
  const mk = q => { const r = Q.validate(withQ({ ...base, kind: 'expr', ...q })); assert.deepEqual(r.skipped, [], JSON.stringify(q)); return Q.build(r.set.qs[0], r.set); };
  let p = mk({ answer: '(x+3)(x-2)', form: 'factored' });
  assert.ok(Q.checkExpr(p, '(x-2)(x+3)').ok); assert.ok(Q.checkExpr(p, '(X + 3)*(x − 2)').ok, 'capitals, spaces, unicode minus');
  assert.match(Q.checkExpr(p, 'x^2+x-6').nudge, /factored/); assert.equal(Q.checkExpr(p, '(x+3)(x+2)').ok, false);
  assert.match(Q.checkExpr(p, '(x+3)(x-').nudge, /can’t read/); assert.match(Q.checkExpr(p, 'z').nudge, /unknown name "z"/); assert.match(Q.checkExpr(p, ' ').nudge, /Type/);
  assert.match(p.ah, /katex/);
  p = mk({ answer: 'x^2 + x - 6', form: 'expanded' });
  assert.ok(Q.checkExpr(p, '-6 + x + x²').ok); assert.match(Q.checkExpr(p, '(x+3)(x-2)').nudge, /multiply out/); assert.match(Q.checkExpr(p, 'x^2 - (2 - x) - 4').nudge, /multiply out/);
  p = mk({ answer: '5x - 2', form: 'simplified' });
  assert.ok(Q.checkExpr(p, '-2 + 5x').ok); assert.match(Q.checkExpr(p, '3x + 2x - 2').nudge, /like terms/); assert.match(Q.checkExpr(p, '5x - 1 - 1').nudge, /like terms/);
  p = mk({ answer: '6x^5', form: 'simplified' }); assert.ok(Q.checkExpr(p, '6x^5').ok); assert.match(Q.checkExpr(p, '2x^2 * 3x^3').nudge, /like terms/);
  p = mk({ answer: 'sqrt(x^2)' }); assert.ok(Q.checkExpr(p, '|x|').ok); assert.equal(Q.checkExpr(p, 'x').ok, false, 'differs for negative x');
  p = mk({ answer: 'x/(x-1)', at: [{ x: 1.5 }] }); assert.ok(Q.checkExpr(p, '1 + 1/(x-1)').ok);
  p = mk({ answer: '2xy + y', vars: ['x', 'y'] }); assert.ok(Q.checkExpr(p, 'y(2x+1)').ok); assert.equal(Q.checkExpr(p, 'x(2y+1)').ok, false);
  assert.equal(Q.texOf(Q.parseX('3x^2 - (x+1)/2 + √(x)')), '3x^{2} - \\dfrac{x + 1}{2} + \\sqrt{x}');
  assert.equal(Q.exTeX('(x+3)(x-2', ['x']), null);
  const sk = q => Q.validate(withQ({ ...base, kind: 'expr', ...q })).skipped.join('\n');
  assert.match(sk({ answer: 'x^2+x-6', form: 'factored' }), /isn’t in factored form itself/);
  assert.match(sk({ answer: 'x', vars: ['e'] }), /single letters/);
  assert.match(sk({ answer: 'x', form: 'tidy' }), /form: must be one of/);
  assert.match(sk({ answer: 'sqrt(-1-x^2)' }), /undefined at almost every/);
  assert.match(sk({ answer: 'alert(1)' }), /unknown name/);
});
test('typed expressions: the preview keeps the student’s parentheses, once', () => {
  assert.equal(Q.texOf(Q.parseX('(x+3)(x-2)')), '\\left(x + 3\\right)\\left(x - 2\\right)');
  assert.equal(Q.texOf(Q.parseX('2(x+1)^2')), '2\\left(x + 1\\right)^{2}');
  assert.equal(Q.texOf(Q.parseX('-(x-1)')), '-\\left(x - 1\\right)');
  assert.equal(Q.texOf(Q.parseX('x - (2 - x)')), 'x - \\left(2 - x\\right)');
});
