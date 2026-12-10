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
    { ...base, kind: 'slider', min: 0, max: 1 },
    { ...base, kind: 'tf', answer: true, topic: 'nope' },
    { ...base, kind: 'tf', answer: true, tier: 7 },
    { ...base, kind: 'tf', answer: true, id: 'same' }, { ...base, kind: 'tf', answer: false, id: 'same' },
    { ...base, kind: 'tf', answer: true }));
  assert.ok(r.set);
  assert.equal(r.set.qs.length, 2);
  const s = r.skipped.join('\n');
  for (const re of [/not a choice number/, /two choices are the same/, /right choice numbers/, /must be a number/, /accepted answers/, /blanks\.2: is missing/,
    /must be one of/, /later update/, /not one of the topics/, /tier: must be/, /"same" is used twice/]) assert.match(s, re);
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
