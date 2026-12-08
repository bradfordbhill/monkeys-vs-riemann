// End-to-end check of class games: starts server.js, opens the teacher screen, and joins students
// in separate browsers through the short link (site/CODE), the way a class would.
// Run: npm run test:class   (needs Playwright: npm i -D playwright && npx playwright install chromium)
// Against a deployed copy instead of a local server: BASE_URL=https://your-site.onrender.com npm run test:class
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('playwright');

const NAMES = require('../names');
const N_STUDENTS = 4, STUDENTS = []; // names are rolled in the join dialog and filled in below

async function startServer() {
  if (process.env.BASE_URL) return { base: process.env.BASE_URL.replace(/\/$/, ''), stop() {} };
  const port = 20000 + Math.floor(Math.random() * 20000);
  const p = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, bad) => { p.stdout.on('data', d => /localhost/.test(d) && ok()); p.on('exit', c => bad(new Error('server exited ' + c))); });
  return { base: `http://localhost:${port}`, stop: () => p.kill() };
}

const post = (base, p, b) => fetch(`${base}/api/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
  .then(async r => ({ status: r.status, body: await r.json() }));

test('students join a class game from the short link', { timeout: 120e3 }, async t => {
  const srv = await startServer(); t.after(() => srv.stop());
  const browser = await chromium.launch(); t.after(() => browser.close());

  await t.test('site/CODE redirects to the game with the code filled in', async () => {
    for (const [from, to] of [['/GXNF', '/?c=GXNF'], ['/gxnf/', '/?c=GXNF']]) {
      const r = await fetch(srv.base + from, { redirect: 'manual' });
      assert.equal(r.status, 302, from); assert.equal(r.headers.get('location'), to);
    }
    for (const p of ['/host', '/teacher']) assert.equal((await fetch(srv.base + p)).status, 200, p);
  });

  // Teacher starts a game.
  const teacher = await (await browser.newContext()).newPage();
  await teacher.goto(srv.base + '/host');
  await teacher.click('#sLive');
  await teacher.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('jCode').textContent));
  const code = await teacher.textContent('#jCode');
  const shown = await teacher.textContent('#jUrl');
  assert.ok(shown.endsWith('/' + code), `teacher screen shows the full link (got "${shown}")`);
  const { key } = await teacher.evaluate(() => JSON.parse(localStorage.getItem('monkeys-host')));

  // Students open site/CODE on their own devices (separate contexts = separate localStorage).
  const pages = await Promise.all(Array.from({ length: N_STUDENTS }, async (_, i) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => localStorage.setItem('monkeys-intro', '1'));
    const pg = await ctx.newPage();
    const errors = []; pg.on('pageerror', e => errors.push(e.message));
    await pg.goto(`${srv.base}/${code.toLowerCase()}`);
    await pg.waitForSelector('#clsOv.on #jCode');
    assert.equal(await pg.inputValue('#jCode'), code, `student ${i}: code is pre-filled`);
    assert.equal(await pg.locator('#jForm input').count(), 1, 'only the code can be typed, not the name');
    await pg.waitForFunction(() => / /.test(document.getElementById('jName').textContent));
    const first = await pg.textContent('#jName');
    await pg.click('#jRoll');
    const name = await pg.textContent('#jName');
    assert.notEqual(name, first, 'the dice roll a new name'); assert.ok(NAMES.isName(name), `"${name}" is from the lists`);
    await pg.click(`#jForm .avm button[data-m="${i}"]`); // student i picks monkey i, colour 2
    await pg.click('#jForm .avc button[data-c="2"]');
    await pg.click('#jGo');
    await pg.waitForURL(u => u.search === '?c=' + code);
    await pg.waitForFunction(() => /^#\d+\/\d+$/.test(document.getElementById('clsT').textContent), null, { timeout: 15e3 });
    assert.deepEqual(errors, [], `${name}: no page errors`);
    STUDENTS[i] = await pg.evaluate(() => JSON.parse(localStorage.getItem('monkeys-class')).name);
    return pg;
  }));

  // Everyone is on the teacher's board.
  assert.equal(new Set(STUDENTS).size, N_STUDENTS, 'no repeated names');
  await teacher.waitForFunction(n => document.querySelectorAll('#grid .tile').length === n, STUDENTS.length, { timeout: 15e3 });
  const st = await post(srv.base, 'host/state', { code, key });
  assert.deepEqual(st.body.players.map(p => p.name).sort(), [...STUDENTS].sort());
  assert.ok(st.body.players.every(p => p.online), 'every student is syncing');
  for (const [i, name] of STUDENTS.entries()) assert.equal(st.body.players.find(p => p.name === name).av, i * 6 + 2, `${name}'s avatar`);
  assert.equal(await teacher.locator('#grid .tile .avt').count(), STUDENTS.length, 'avatars on the teacher board');

  // Typed or made-up names are refused; a taken name is refused with a fresh one suggested.
  for (const bad of ['Ada', 'Mango', 'Mango Smith', 'Rude Word', ' Mango Euler', 'Mango  Euler']) {
    const r = await post(srv.base, 'join', { code, name: bad });
    assert.equal(r.status, 400, `"${bad}" refused`); assert.ok(NAMES.isName(r.body.suggest));
  }
  const dup = await post(srv.base, 'join', { code, name: STUDENTS[0] });
  assert.equal(dup.status, 409); assert.ok(NAMES.isName(dup.body.suggest) && !STUDENTS.includes(dup.body.suggest), 'suggests an unused name');
  assert.equal((await post(srv.base, 'join', { code, name: STUDENTS[0].toLowerCase() })).status, 400, 'case must match the lists');

  // The teacher's pause reaches students.
  await post(srv.base, 'host/cmd', { code, key, cmd: 'pause', on: true });
  await pages[0].waitForSelector('#clsPause.on', { timeout: 10e3 });
  await post(srv.base, 'host/cmd', { code, key, cmd: 'pause', on: false });

  // End session: podium with the top 3 and a report row for every student; students see their final place.
  teacher.once('dialog', d => d.accept());
  await teacher.click('#bEnd');
  await teacher.waitForSelector('#podium.on');
  assert.equal(await teacher.locator('#pod .pn:not(:empty)').count(), 3, 'three students on the podium');
  assert.equal(await teacher.locator('#pod .avt').count(), 3, 'podium avatars');
  const rows = await teacher.locator('#rep tbody tr').allTextContents();
  assert.equal(rows.length, STUDENTS.length, 'one report row per student');
  for (const n of STUDENTS) assert.ok(rows.some(r => r.includes(n)), `${n} in the report`);
  const [dl] = await Promise.all([teacher.waitForEvent('download'), teacher.click('#pCsv')]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8').trim().split('\n');
  assert.equal(csv.length, STUDENTS.length + 1, 'CSV has a header and a row per student');
  await pages[1].waitForFunction(() => document.getElementById('cH').textContent === 'Time!', null, { timeout: 10e3 });

  // A wrong code gives a clear message instead of "Not found".
  const lost = await (await browser.newContext()).newPage();
  await lost.addInitScript(() => localStorage.setItem('monkeys-intro', '1'));
  await lost.goto(srv.base + '/ZZZZ');
  await lost.waitForFunction(() => / /.test(document.getElementById('jName').textContent)); await lost.click('#jGo');
  await lost.waitForFunction(() => /No game with that code/.test(document.getElementById('jErr').textContent));
});
