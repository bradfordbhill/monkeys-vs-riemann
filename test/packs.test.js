// Topic packs: the game (index.html), the teacher screen (host.html) and the class server (server.js) each keep a list of
// every pack's topics. A class game breaks quietly if they disagree, so this checks ids, order, names, units and codes match.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const idx = read('public/index.html'), host = read('public/host.html'), srv = read('server.js');
const block = (src, re, what) => { const m = src.match(re); assert.ok(m, 'missing ' + what); return m[1]; };

// index.html: each pack's topic table is a const X_TOP=[ … ]; with one {id,u,c,n,…} row per line
const tables = {};
for (const m of idx.matchAll(/const (\w+_TOP)=\[\n([\s\S]*?)\];\n/g))
  tables[m[1]] = [...m[2].matchAll(/\{id:'([\w-]+)',u:(\d+),c:'([^']*)',n:'([^']*)'/g)].map(r => ({ id: r[1], u: +r[2], c: r[3], n: r[4] }));
const G = new Function(...Object.keys(tables), 'return {' + block(idx, /const PACKS=\{\n([\s\S]*?)\};\n/, 'PACKS in index.html') + '}');
const game = G(...Object.values(tables));
const hostP = new Function('return {' + block(host, /const PACKS=\{\n([\s\S]*?)\};\n/, 'PACKS in host.html') + '}')();
const srvP = new Function('return {' + block(srv, /const PACKS = \{\n([\s\S]*?)\};\n/, 'PACKS in server.js') + '}')();

test('the same packs everywhere, geometry first', () => {
  assert.deepEqual(Object.keys(hostP), Object.keys(game));
  assert.deepEqual(Object.keys(srvP), Object.keys(game));
  assert.equal(Object.keys(game)[0], 'geo');
});
for (const k of Object.keys(game)) test(`pack ${k}: topics and units agree`, () => {
  const g = game[k];
  assert.ok(g.top.length > 0, 'no topics');
  assert.equal(hostP[k].n, g.n, 'course name');
  assert.deepEqual(hostP[k].top, g.top.map(t => [t.id, t.n, t.u, t.c]), 'host topics');
  assert.deepEqual(hostP[k].units, g.units, 'host units');
  assert.equal(!!hostP[k].ul, !!g.ul, 'unit labels');
  assert.deepEqual(srvP[k].ids, g.top.map(t => t.id), 'server topic ids');
  assert.deepEqual(srvP[k].units, Object.keys(g.units).map(Number), 'server units');
  for (const t of g.top) assert.ok(g.units[t.u], `${t.id} is in unit ${t.u}, which the pack doesn't list`);
  for (const u of g.def) assert.ok(g.units[u], `default unit ${u} missing`);
});
test('topic ids are unique across packs (mastery is saved by topic id)', () => {
  const ids = Object.values(game).flatMap(p => p.top.map(t => t.id));
  assert.equal(new Set(ids).size, ids.length);
});

// Emotes: students send an index into this list, so all three copies must be the same list in the same order.
test('the same emotes everywhere', () => {
  const list = (src, re, what) => new Function('return [' + block(src, re, what) + ']')();
  const g = list(idx, /const EMOTES=\[\n([\s\S]*?)\];\n/, 'EMOTES in index.html');
  assert.ok(g.length >= 3 && g.every(t => typeof t === 'string' && t.length <= 32), 'short emotes');
  assert.deepEqual(list(host, /const EMOTES=\[\n([\s\S]*?)\];\n/, 'EMOTES in host.html'), g);
  assert.deepEqual(list(srv, /const EMOTES = \[\n([\s\S]*?)\];\n/, 'EMOTES in server.js'), g);
  for (const t of ['Skill issue!', 'Need more banana!', "I'm locked in monkey style."]) assert.ok(g.includes(t), t);
});

// Avatars are icon*6+colour indexes: the game, teacher screen and server must agree on the icon list.
test('the same avatar icons everywhere', () => {
  const icons = src => new Function('return ' + block(src, /const AV_M=(\[[^\]]*\])/, 'AV_M'))();
  const g = icons(idx);
  assert.deepEqual(icons(host), g);
  assert.equal(new Function('return ' + block(srv, /AVATARS = ([^;]*);/, 'AVATARS'))(), g.length * 6);
  assert.deepEqual(g.slice(0, 7), ['🐵', '🐒', '🙈', '🙉', '🙊', '🦍', '🦧'], 'monkeys keep their old numbers');
  for (const e of ['🍌', '🌴', '🧮']) assert.ok(g.includes(e), e);
});

// Missed-question headlines: Bren's rule is that every topic in every course gets its own stinging set (write one whenever a
// course is added), and the generic jabs name the course's subject instead of assuming geometry.
test('every topic has its own missed-question headlines', () => {
  const head = new Function('return ' + block(idx, /const HEAD=(\{\n[\s\S]*?\});/, 'HEAD in index.html'))();
  const subj = new Function('return ' + block(idx, /const SUBJ=(\{[^}]*\})/, 'SUBJ in index.html'))();
  for (const [k, p] of Object.entries(game)) {
    assert.ok(subj[k], `${k}: a subject word for the generic headlines`);
    for (const t of p.top) {
      const h = head[t.id];
      assert.ok(Array.isArray(h) && h.length >= 4, `${k}/${t.id} (${t.n}) needs at least 4 headlines`);
      for (const x of h) assert.ok(x === x.toUpperCase() || /[a-zπ²³]/.test(x), `${t.id}: headline in caps: ${x}`);
    }
  }
  assert.doesNotMatch(block(idx, /(const SKIPH=[^\n]*)/, 'SKIPH'), /GEOMETRY|TRIANGLE/, 'skip headlines fit every course');
});

// Flair: students send hat/title indexes and the server checks they were earned, so all three lists must match.
test('the same hats and titles everywhere', () => {
  const list = (src, name, sp) => new Function('return [' + block(src, new RegExp(`const ${name}${sp}=${sp}\\[\\n([\\s\\S]*?)\\];\\n`), name) + ']')();
  for (const name of ['HATS', 'TITLES']) {
    const g = list(idx, name, '');
    assert.deepEqual(list(host, name, ''), g, name + ' in host.html');
    assert.deepEqual(list(srv, name, ' '), g, name + ' in server.js');
    assert.equal(g[0][g[0].length - 1], 0, name + ': the first one is free');
    for (const r of g) assert.ok(['s', 'b', 'g'].includes(r[r.length - 2]) && Number.isInteger(r[r.length - 1]), JSON.stringify(r));
  }
});
