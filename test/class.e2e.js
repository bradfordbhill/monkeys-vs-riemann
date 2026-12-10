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
const ICONS = [0, 1, 7, 10]; // monkey, monkey, banana, abacus
const N_STUDENTS = 4, STUDENTS = []; // names are rolled in the join dialog and filled in below

async function startServer() {
  if (process.env.BASE_URL) return { base: process.env.BASE_URL.replace(/\/$/, ''), stop() {} };
  const port = 20000 + Math.floor(Math.random() * 20000);
  const p = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: port, DUEL_PEEK: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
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
  const tErrors = []; teacher.on('pageerror', e => tErrors.push(e.message));
  await teacher.goto(srv.base + '/host');
  // Timer options are the teacher's: this game has no time limits, so the other timer settings grey out.
  await teacher.waitForSelector('#sTmL:not([hidden])');
  await teacher.check('#sNt');
  assert.ok(await teacher.isChecked('#sTut'), 'Tutorial Mode is on by default for class games');
  assert.ok(await teacher.isDisabled('#sPace') && await teacher.isDisabled('#sEv'), 'no time limits greys out the other timers');
  await teacher.click('#sLive');
  await teacher.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('jCode').textContent));
  const code = await teacher.textContent('#jCode');
  const shown = await teacher.textContent('#jUrl');
  assert.ok(shown.endsWith('/' + code), `teacher screen shows the full link (got "${shown}")`);
  const { key } = await teacher.evaluate(() => JSON.parse(localStorage.getItem('monkeys-host')));

  // Students open site/CODE on their own devices (separate contexts = separate localStorage).
  const pages = await Promise.all(Array.from({ length: N_STUDENTS }, async (_, i) => {
    // Student 1 has a short phone: the join box is taller than the screen, so it must scroll to reach Join.
    const ctx = await browser.newContext({ viewport: i === 1 ? { width: 360, height: 640 } : { width: 390, height: 844 } });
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
    // First and last names re-roll separately: each die changes only its half.
    await pg.click('#jRollF'); const n1 = await pg.textContent('#jName');
    assert.notEqual(n1.split(' ')[0], name.split(' ')[0], 'new first name'); assert.equal(n1.split(' ')[1], name.split(' ')[1], 'same last name');
    await pg.click('#jRollL'); const n2 = await pg.textContent('#jName');
    assert.equal(n2.split(' ')[0], n1.split(' ')[0], 'same first name'); assert.notEqual(n2.split(' ')[1], n1.split(' ')[1], 'new last name');
    assert.ok(NAMES.isName(n2), `"${n2}" is from the lists`);
    await pg.click(`#jForm .avm button[data-m="${ICONS[i]}"]`); // student i picks icon ICONS[i], colour 2
    await pg.click('#jForm .avc button[data-c="2"]');
    await pg.click('#jGo', { timeout: 5e3 }); // fails if the button is stuck below the bottom of the screen
    await pg.waitForURL(u => u.search === '?c=' + code);
    await pg.waitForFunction(() => /^#\d+\/\d+$/.test(document.getElementById('clsT').textContent), null, { timeout: 15e3 });
    // Tutorial Mode is on for this class (the teacher's default): Mr. Bananaford Peel starts the tour; skip it.
    await pg.waitForSelector('#tutBub:not([hidden]) [data-a="end"]', { timeout: 15e3 });
    assert.ok(await pg.isVisible('#tutB'), `${name}: the tutorial banana is in the top bar`);
    await pg.click('#tutBub [data-a="end"]'); await pg.waitForSelector('#tutBub', { state: 'hidden' });
    assert.deepEqual(errors, [], `${name}: no page errors`);
    STUDENTS[i] = await pg.evaluate(() => JSON.parse(localStorage.getItem('monkeys-class')).name);
    // On a phone the assembly line sits under the lab: type › ferry › sift, the student's own numbers and % efficient, like their card.
    assert.ok(await pg.isVisible('#alM'), `${name}: the pipeline row shows on a phone`);
    assert.equal(await pg.locator('#alM .ast canvas').count(), 3, `${name}: three stage sparklines`);
    assert.match(await pg.textContent('#alM [data-k=sv]'), /^✓\d+$/, `${name}: problems solved in the pipeline row`);
    assert.ok(!(await pg.locator('#room .pipe').count()), `${name}: the old pipeline chips are gone from the lab picture`);
    // The student sees their own class name and monkey in a badge at the top, clear of the problem area.
    assert.ok(await pg.isVisible('#me'), `${name}: name badge is showing`);
    assert.equal(await pg.textContent('#meN'), STUDENTS[i], `${name}: badge shows the class name`);
    assert.equal(await pg.textContent('#me .avt'), ['🐵', '🐒', '🍌', '🧮'][i], `${name}: badge shows the picked monkey`);
    const [hb, sb] = await Promise.all(['.hud', '#p-solve'].map(s => pg.locator(s).boundingBox()));
    const mb = await pg.locator('#me').boundingBox();
    assert.ok(mb.y + mb.height <= hb.y + hb.height && mb.x + mb.width <= (i === 1 ? 360 : 390) && mb.y + mb.height <= sb.y, `${name}: badge sits inside the top bar, above the problem`);
    return pg;
  }));

  // Everyone is on the teacher's board.
  assert.equal(new Set(STUDENTS).size, N_STUDENTS, 'no repeated names');
  await teacher.waitForFunction(n => document.querySelectorAll('#grid .tile').length === n, STUDENTS.length, { timeout: 15e3 });
  const st = await post(srv.base, 'host/state', { code, key });
  assert.deepEqual(st.body.players.map(p => p.name).sort(), [...STUDENTS].sort());
  assert.ok(st.body.players.every(p => p.online), 'every student is syncing');
  for (const [i, name] of STUDENTS.entries()) assert.equal(st.body.players.find(p => p.name === name).av, ICONS[i] * 6 + 2, `${name}'s avatar`);
  assert.equal(await teacher.locator('#grid .tile .avt').count(), STUDENTS.length, 'avatars on the teacher board');
  // Students report their pipeline rates and purchases; every card shows the type › ferry › sift line with a sparkline per stage.
  assert.ok(st.body.players.every(p => ['ty', 'fe', 'sf', 'buys'].every(k => typeof p.st[k] === 'number')), 'typing, ferrying, sifting and items bought are synced');
  assert.equal(await teacher.locator('#grid .tile .ln .sg canvas').count(), STUDENTS.length * 3, 'type, ferry and sift sparklines on every card');
  assert.equal(await teacher.locator('#grid .tile .tp').count(), 0, 'the old throughput triple bar is gone');
  assert.match(await teacher.locator('#grid .tile .tf .d').first().textContent(), /^⚙(\d+%|–)$/, '% efficient on the card');

  // Typed or made-up names are refused; a taken name is refused with a fresh one suggested.
  for (const bad of ['Ada', 'Mango', 'Mango Smith', 'Rude Word', ' Mango Euler', 'Mango  Euler']) {
    const r = await post(srv.base, 'join', { code, name: bad });
    assert.equal(r.status, 400, `"${bad}" refused`); assert.ok(NAMES.isName(r.body.suggest));
  }
  const dup = await post(srv.base, 'join', { code, name: STUDENTS[0] });
  assert.equal(dup.status, 409); assert.ok(NAMES.isName(dup.body.suggest) && !STUDENTS.includes(dup.body.suggest), 'suggests an unused name');
  assert.equal((await post(srv.base, 'join', { code, name: STUDENTS[0].toLowerCase() })).status, 400, 'case must match the lists');

  // The teacher's timer options reach students, who can see them in Options but not change them.
  assert.equal(st.body.room.opts.nt, true, 'room has no time limits');
  await teacher.waitForSelector('#tmPill:not([hidden])'); assert.equal(await teacher.textContent('#tmPill'), 'no time limits');
  const s0 = pages[0];
  assert.deepEqual(await s0.evaluate(() => [GO().nt, optOn('dis'), optOn('esc'), optOn('mom'), optOn('ev')]), [true, false, false, false, false]);
  await s0.click('#optB'); await s0.waitForSelector('#optOv.on');
  assert.match(await s0.textContent('#oBody'), /set by your teacher/);
  assert.ok(await s0.isDisabled('#oBody [data-o=nt]'), 'students cannot switch timer options');
  assert.equal(await s0.getAttribute('#oBody [data-o=nt]', 'aria-checked'), 'true');
  assert.ok(!(await s0.isDisabled('#oBody [data-o=mute]')), 'sound stays the student\'s own');
  await s0.click('#oClose');
  assert.equal((await post(srv.base, 'host/create', { opts: { pace: 99, nt: 'yes', dis: 0 } })).body.opts.pace, 2.5, 'bad pace falls back to normal');

  // Graphs tab: the server keeps a history per student, and the teacher's graph has a legend row per student.
  const hist = await post(srv.base, 'host/hist', { code, key });
  assert.equal(hist.body.players.length, N_STUDENTS, 'a history per student');
  assert.ok(hist.body.players.every(p => p.h.length >= 1 && p.h[0].length === 5), 'samples are [t, pages, solved, wrong, score]');
  assert.equal((await post(srv.base, 'host/hist', { code, key: 'nope' })).status, 403, 'only the host reads history');
  await teacher.click('#tabG');
  await teacher.waitForFunction(n => document.querySelectorAll('#gleg button').length === n, N_STUDENTS);
  assert.ok(await teacher.isHidden('#grid'), 'cards are hidden on the graphs tab');
  assert.equal(await teacher.textContent('#gT'), 'log(pages reviewed)', 'log pages is the default view');
  for (const v of ['sol', 'acc', 'prog', 'll']) await teacher.click(`#gViews [data-v=${v}]`);
  assert.equal(await teacher.textContent('#gT'), 'log(log(pages reviewed))');
  await teacher.click('#tabC');
  assert.ok(await teacher.isVisible('#grid'), 'back to the cards');

  // Emotes: a student taps their name badge, picks one, and it pops up on their card on the teacher's board.
  await s0.click('#me'); await s0.waitForSelector('#clsOv.on .emg button');
  assert.equal(await s0.locator('.emg button').count(), 12, 'every emote is offered');
  await s0.click('.emg button[data-i="0"]');
  await s0.waitForSelector('#me .mesay'); assert.equal(await s0.textContent('#me .mesay'), 'Skill issue!', 'the student sees what they sent');
  assert.ok(!(await s0.isVisible('#clsOv.on')), 'the picker closes');
  const t0 = teacher.locator('#grid .tile', { hasText: STUDENTS[0] });
  await t0.locator('.say').waitFor({ timeout: 5e3 });
  assert.equal(await t0.locator('.say').textContent(), 'Skill issue!', 'the emote shows on the student\'s card');
  const me0 = await s0.evaluate(() => JSON.parse(localStorage.getItem('monkeys-class')));
  const emo = i => post(srv.base, 'emote', { code, id: me0.id, token: me0.token, i });
  assert.equal((await emo(1)).status, 429, 'one emote every few seconds');
  assert.equal((await post(srv.base, 'emote', { code, id: me0.id, token: 'nope', i: 1 })).status, 403, 'only the student sends their emotes');
  assert.equal((await post(srv.base, 'emote', { code, id: me0.id, token: me0.token, i: 99 })).status, 400, 'only listed emotes');
  await teacher.click('#bEmo'); await teacher.waitForFunction(() => document.getElementById('bEmo').textContent === 'Emotes off');
  await new Promise(r => setTimeout(r, 5100));
  assert.equal((await emo(1)).status, 403, 'the teacher can turn emotes off');
  await s0.waitForFunction(() => document.getElementById('meH').hidden, null, { timeout: 5e3 });
  await teacher.click('#bEmo'); await teacher.waitForFunction(() => document.getElementById('bEmo').textContent === 'Emotes on');
  assert.equal((await emo(1)).status, 200);

  // Runaway alarm: when a student's monkeys head for the exit (or strike), their card on the teacher's board goes red with a banner.
  // Student 3 leaves, and we send their syncs by hand so the game's own syncs can't race ours.
  const who = STUDENTS[3], me = await pages[3].evaluate(() => JSON.parse(localStorage.getItem('monkeys-class'))); await pages[3].close();
  const base3 = (await post(srv.base, 'host/state', { code, key })).body.players.find(p => p.name === who).st;
  const sync3 = st => post(srv.base, 'sync', { code, id: me.id, token: me.token, st: { ...base3, ...st } });
  const alarm = () => teacher.evaluate(n => { const t = [...document.querySelectorAll('#grid .tile')].find(t => t.textContent.includes(n)); return t.classList.contains('esc') ? t.querySelector('.alrt').textContent : '' }, who);
  assert.equal(await alarm(), '', 'no alarm to start with');
  await sync3({ esc: 4 });
  await teacher.waitForFunction(n => [...document.querySelectorAll('#grid .tile.esc')].some(t => t.textContent.includes(n)), who, { timeout: 10e3 });
  assert.match(await alarm(), /4 ESCAPING/);
  assert.equal((await post(srv.base, 'host/state', { code, key })).body.players.find(p => p.name === who).st.esc, 4, 'server keeps the escape count');
  await sync3({ stk: 1 });
  await teacher.waitForFunction(n => [...document.querySelectorAll('#grid .tile.esc')].some(t => t.textContent.includes(n) && /ON STRIKE/.test(t.textContent)), who, { timeout: 10e3 });
  await sync3({});
  await teacher.waitForFunction(n => ![...document.querySelectorAll('#grid .tile.esc')].some(t => t.textContent.includes(n)), who, { timeout: 10e3 });

  // The teacher's pause reaches students.
  await post(srv.base, 'host/cmd', { code, key, cmd: 'pause', on: true });
  await pages[0].waitForSelector('#clsPause.on', { timeout: 10e3 });
  await post(srv.base, 'host/cmd', { code, key, cmd: 'pause', on: false });

  // End session: podium with the top 3 and a report row for every student; students see their final place.
  teacher.once('dialog', d => d.accept());
  await teacher.click('#bEnd');
  // The award show comes first when anyone won something; Escape skips to the podium.
  await teacher.waitForSelector('#podium.on, #show.on');
  if (await teacher.isVisible('#show.on')) {
    assert.match(await teacher.textContent('#shSlide'), new RegExp(`Game ${code}[\\s\\S]*awards go to`), 'the opening slide names the game');
    await teacher.keyboard.press('Escape');
  }
  await teacher.waitForSelector('#podium.on');
  assert.equal(await teacher.locator('#pod .pn:not(:empty)').count(), 3, 'three students on the podium');
  assert.equal(await teacher.locator('#pod .avt').count(), 3, 'podium avatars');
  assert.equal(await teacher.locator('#awards .aw').count(), 5, 'five awards under the podium');
  assert.deepEqual(await teacher.locator('#awards .an').allTextContents(), ['Smartypants', "Teacher's Pet Monkey", 'Minmaxxer', 'Efficient', 'Inefficient']);
  const rows = await teacher.locator('#rep tbody tr').allTextContents();
  assert.equal(rows.length, STUDENTS.length, 'one report row per student');
  for (const n of STUDENTS) assert.ok(rows.some(r => r.includes(n)), `${n} in the report`);
  const [dl] = await Promise.all([teacher.waitForEvent('download'), teacher.click('#pCsv')]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8').trim().split('\n');
  assert.equal(csv.length, STUDENTS.length + 1, 'CSV has a header and a row per student');
  await pages[1].waitForFunction(() => document.getElementById('cH').textContent === 'Time!', null, { timeout: 10e3 });

  // Restart: the teacher closes the game, students are sent out with a clear message, and a new game gets a new code.
  teacher.once('dialog', d => d.accept());
  await teacher.click('#pNew');
  await teacher.waitForSelector('#setup #sLive:not([hidden])');
  assert.match(await teacher.textContent('#sIntro'), new RegExp(`Game ${code} is closed`));
  assert.equal((await post(srv.base, 'host/state', { code, key })).status, 404, 'old game is gone');
  await pages[2].waitForFunction(() => /closed this game/.test(document.getElementById('cBody').textContent), null, { timeout: 10e3 });
  await pages[2].click('#jNew'); await pages[2].waitForSelector('#clsOv.on #jCode');
  await teacher.click('#sLive');
  await teacher.waitForFunction(old => /^[A-Z]{4}$/.test(document.getElementById('jCode').textContent) && document.getElementById('jCode').textContent !== old, code);
  assert.equal(await teacher.textContent('#count'), '0/36', 'new game starts empty');

  // A wrong code gives a clear message instead of "Not found".
  const lost = await (await browser.newContext()).newPage();
  await lost.addInitScript(() => localStorage.setItem('monkeys-intro', '1'));
  await lost.goto(srv.base + '/ZZZZ');
  await lost.waitForFunction(() => / /.test(document.getElementById('jName').textContent)); await lost.click('#jGo');
  await lost.waitForFunction(() => /No game with that code/.test(document.getElementById('jErr').textContent));
  assert.deepEqual(tErrors, [], 'no errors on the teacher screen');
});

test('throughput balance is averaged over the game for the podium awards', { timeout: 30e3 }, async t => {
  const srv = await startServer(); t.after(() => srv.stop());
  if (process.env.BASE_URL) return; // needs a fresh room it can fill with fake syncs
  const { code, key } = (await post(srv.base, 'host/create', {})).body;
  const j = (await post(srv.base, 'join', { code, name: NAMES.freeName(new Set()) })).body;
  const sync = st => post(srv.base, 'sync', { code, id: j.id, token: j.token, st });
  await sync({ ty: 0, fe: 5, sf: 5 });
  let p = (await post(srv.base, 'host/state', { code, key })).body.players[0];
  assert.equal(p.bal, null, 'no balance until a monkey types');
  await new Promise(r => setTimeout(r, 5200)); // the server samples every 5 s
  await sync({ ty: 100, fe: 50, sf: 25, buys: 7, solved: 3 });
  p = (await post(srv.base, 'host/state', { code, key })).body.players[0];
  assert.equal(p.bal, 0.25, 'slowest over fastest'); assert.equal(p.st.buys, 7);
  assert.equal((await sync({ ty: 'x', fe: -1, sf: 1e301, buys: 1e99 })).status, 200);
  p = (await post(srv.base, 'host/state', { code, key })).body.players[0];
  assert.deepEqual([p.st.ty, p.st.fe, p.st.sf, p.st.buys], [0, 0, 1e300, 1e12], 'bad numbers are clamped');
});

test('the award show clicks through one award per slide and ends on the podium', { timeout: 60e3 }, async t => {
  const srv = await startServer(); t.after(() => srv.stop());
  const browser = await chromium.launch(); t.after(() => browser.close());
  const pg = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = []; pg.on('pageerror', e => errors.push(e.message));
  await pg.goto(srv.base + '/host?demo');
  await pg.waitForFunction(() => document.querySelectorAll('#grid .tile').length >= 20, null, { timeout: 20e3 });
  await pg.waitForTimeout(2500); // demo students solve a few problems and the balance gets sampled
  assert.ok(await pg.locator('#grid .tile .sg.lo').count() > 0, 'some cards flag their bottleneck stage in red');
  assert.ok(/bottleneck/.test(await pg.locator('#grid .tile .tf .d.lo').first().getAttribute('title')), 'the % efficient tooltip names the bottleneck');
  pg.once('dialog', d => d.accept());
  await pg.click('#bEnd');
  await pg.waitForSelector('#show.on');
  assert.match(await pg.textContent('#shSlide'), /awards go to/);
  const seen = [];
  for (let i = 0; i < 12 && !(await pg.isVisible('#podium.on')); i++) {
    await pg.keyboard.press('Space'); // first press: next award (drumroll); second: reveal straight away
    if (await pg.isVisible('#show.drum')) { seen.push(await pg.textContent('#shSlide .sh-n')); await pg.keyboard.press('Space'); await pg.waitForSelector('#show.won .sh-w .who'); }
  }
  assert.ok(await pg.isVisible('#podium.on'), 'the show ends on the podium');
  assert.deepEqual(seen, ['Smartypants', "Teacher's Pet Monkey", 'Minmaxxer', 'Efficient', 'Inefficient'], 'one slide per award, in order');
  assert.equal(await pg.locator('#awards .aw:not(.none)').count(), 5, 'the podium recaps every award');
  await pg.click('#pShow'); await pg.waitForSelector('#show.on');
  await pg.keyboard.press('Escape'); await pg.waitForSelector('#podium.on');
  assert.deepEqual(errors, []);
});

test('duels: wager, accept, race to the answer, steal a typing monkey', { timeout: 90e3 }, async t => {
  if (process.env.BASE_URL) return; // needs DUEL_PEEK on a local server to see the answer key
  const srv = await startServer(); t.after(() => srv.stop());
  const browser = await chromium.launch(); t.after(() => browser.close());
  const teacher = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const terr = []; teacher.on('pageerror', e => terr.push(e.message));
  await teacher.goto(srv.base + '/host');
  await teacher.waitForSelector('#sDuL:not([hidden])');
  assert.ok(!(await teacher.isChecked('#sDu')), 'duels are off by default');
  await teacher.uncheck('#sTut'); await teacher.selectOption('#sPack', 'facts');
  await teacher.click('#sLive');
  await teacher.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('jCode').textContent));
  const { code, key } = await teacher.evaluate(() => JSON.parse(localStorage.getItem('monkeys-host')));
  assert.equal(await teacher.textContent('#bDuel'), 'Duels off');

  // Two students, each with 5,000 bananas and 3 typing monkeys.
  const taken = new Set(), kids = [];
  for (let i = 0; i < 2; i++) {
    const name = NAMES.freeName(taken); taken.add(name);
    const j = (await post(srv.base, 'join', { code, name, av: i * 6 })).body;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(([c, j, name]) => {
      if (localStorage.getItem('monkeys-class')) return;
      localStorage.setItem('monkeys-intro', '1');
      localStorage.setItem('monkeys-opts', JSON.stringify({ tut: 0 }));
      localStorage.setItem('monkeys-class', JSON.stringify({ code: c, id: j.id, token: j.token, name, av: j.av }));
      localStorage.setItem(`monkeys-class-${c}-${j.id}`, JSON.stringify({ coins: 5000, g: { mk: 3 }, pack: 'facts' }));
    }, [code, j, name]);
    const pg = await ctx.newPage(); const errors = []; pg.on('pageerror', e => errors.push(e.message));
    await pg.goto(`${srv.base}/?c=${code}`);
    await pg.waitForFunction(() => /^#\d+\/\d+$/.test(document.getElementById('clsT').textContent), null, { timeout: 15e3 });
    kids.push({ pg, j, name, errors });
  }
  const [A, B] = kids, save = k => k.pg.evaluate(id => JSON.parse(localStorage.getItem(id)), `monkeys-class-${code}-${k.j.id}`);
  const duel = (k, b) => post(srv.base, 'duel', { code, id: k.j.id, token: k.j.token, ...b });
  assert.ok(await A.pg.isHidden('#duelB'), 'no duel button while duels are off');
  assert.equal((await duel(A, { act: 'challenge', to: B.j.id })).status, 409, 'the server refuses duels while they are off');

  // The teacher turns duels on; the ⚔️ button appears for students.
  await teacher.click('#bDuel'); await teacher.waitForFunction(() => document.getElementById('bDuel').textContent === 'Duels on');
  await A.pg.waitForSelector('#duelB:not([hidden])', { timeout: 10e3 });

  // A challenges B from the list; B gets the invitation and the board shows the challenge.
  await A.pg.click('#duelB'); await A.pg.waitForSelector('#duL button');
  const wager = +(await duel(A, { act: 'list' })).body.w;
  assert.equal(wager, 1250, 'wager is a quarter of the challenger\'s bananas');
  assert.match(await A.pg.textContent('#duL'), new RegExp(B.name));
  await A.pg.click('#duL button');
  await A.pg.waitForFunction(() => /Challenge sent/.test(document.getElementById('cH').textContent));
  await B.pg.waitForFunction(() => /challenged/.test(document.getElementById('cH').textContent), null, { timeout: 10e3 });
  assert.match(await B.pg.textContent('#cBody'), new RegExp(A.name));
  await teacher.waitForSelector('#duels .dl.ask', { timeout: 10e3 });
  assert.equal((await duel(A, { act: 'challenge', to: B.j.id })).status, 409, 'one duel at a time');

  // B accepts: both get the same problem, without its answer.
  await B.pg.click('#duY');
  for (const k of kids) await k.pg.waitForSelector('#dub:not([hidden])', { timeout: 10e3 });
  assert.equal(await A.pg.textContent('#q'), await B.pg.textContent('#q'), 'same problem for both');
  const stA = (await post(srv.base, 'host/state', { code, key })).body.players.find(p => p.id === A.j.id).st;
  const sync = (await post(srv.base, 'sync', { code, id: A.j.id, token: A.j.token, st: stA, dk: 0 })).body;
  assert.ok(sync.duel.prob && !('a' in sync.duel.prob) && !('ans' in sync.duel), 'the answer never goes to the phones');
  await teacher.waitForSelector('#duels .dl:not(.ask)'); assert.equal(await teacher.locator('#grid .tile.duel').count(), 2, 'both duelists glow on the board');
  const live = (await post(srv.base, 'host/state', { code, key })).body.duels.live[0];
  const ans = live.key.a, wrong = String(ans === 7 ? 8 : 7);
  assert.equal((await duel(A, { act: 'answer', ans: '1/0' })).body.nudge !== undefined, true, 'unreadable answers get a nudge, not a loss');

  // A misses (one shot only), then B types the right answer.
  const type = async (pg, a) => { for (const c of a) await pg.click(`#pad button[data-k="${c === '-' ? '-' : c}"]`); await pg.click('#pad button[data-k="go"]'); };
  await type(A.pg, wrong);
  await A.pg.waitForFunction(() => /out/.test(document.getElementById('fb').textContent), null, { timeout: 5e3 });
  await B.pg.waitForFunction(() => /missed/.test(document.getElementById('dub').textContent), null, { timeout: 5e3 });
  await type(B.pg, String(ans).replace('−', '-'));
  await B.pg.waitForFunction(() => /You beat/.test(document.getElementById('fb').textContent), null, { timeout: 5e3 });
  await A.pg.waitForFunction(() => /got there first/.test(document.getElementById('fb').textContent), null, { timeout: 10e3 });
  await teacher.waitForSelector('#dsp.on', { timeout: 10e3 });
  assert.match(await teacher.textContent('#dsp'), new RegExp(`${B.name} beats ${A.name}`));
  assert.match(await teacher.textContent('#feed'), /stole a typing monkey/);

  // The books: B gains A's wager and a monkey; A loses both.
  await B.pg.waitForFunction(id => (JSON.parse(localStorage.getItem(id)).g.mk === 4), `monkeys-class-${code}-${B.j.id}`, { timeout: 10e3 });
  await A.pg.waitForFunction(id => (JSON.parse(localStorage.getItem(id)).g.mk === 2), `monkeys-class-${code}-${A.j.id}`, { timeout: 10e3 });
  const [sa, sb] = [await save(A), await save(B)];
  assert.ok(sa.coins <= 5000 - wager + 1 && sb.coins >= 5000 + wager - 1, `wager moved (${sa.coins}, ${sb.coins})`);
  // Ledger entries are applied once, even after a reload.
  await B.pg.reload(); await B.pg.waitForTimeout(3000);
  assert.equal((await save(B)).g.mk, 4, 'no double steal after a reload');

  // Cooldown for the challenger; a declined challenge blocks that pair for a while.
  assert.match((await duel(A, { act: 'challenge', to: B.j.id })).body.error, /Catch your breath/);
  await new Promise(r => setTimeout(r, 4000)); // B's result screen clears
  assert.equal((await duel(B, { act: 'challenge', to: A.j.id })).status, 200);
  await A.pg.waitForSelector('#duN', { timeout: 10e3 }); await A.pg.click('#duN');
  await teacher.waitForFunction(() => /turned down/.test(document.getElementById('feed').textContent), null, { timeout: 10e3 });

  // Only the player can act for themselves.
  assert.equal((await post(srv.base, 'duel', { code, id: A.j.id, token: 'nope', act: 'list' })).status, 403);
  assert.equal((await duel(A, { act: 'challenge', to: A.j.id })).status, 409 /* cooldown first */);

  // Duels off: the button disappears.
  await teacher.click('#bDuel'); await A.pg.waitForSelector('#duelB[hidden]', { state: 'attached', timeout: 10e3 });
  for (const k of kids) assert.deepEqual(k.errors, [], `${k.name}: no page errors`);
  assert.deepEqual(terr, [], 'no errors on the teacher screen');
});

test('duel problems: every course builds them on the server and the checker accepts the answer', () => {
  const D = require('../duels');
  const srv = require('fs').readFileSync(require('path').join(__dirname, '..', 'server.js'), 'utf8');
  const packs = new Function('return {' + srv.match(/const PACKS = \{\n([\s\S]*?)\};\n/)[1] + '}')();
  for (const [k, pk] of Object.entries(packs)) for (const id of pk.ids) for (let seed = 1; seed <= 20; seed++) {
    const p = D.gen().make(id, 2, seed * 7919);
    const key = { a: p.a, ch: p.ch ? p.ch.length : 0, round: !!p.round, exact: !!p.exact };
    assert.equal(D.check(key, p.ch ? p.a : String(p.a)).ok, true, `${k}/${id} seed ${seed}: right answer accepted (${p.q})`);
    if (p.ch) assert.equal(D.check(key, (p.a + 1) % p.ch.length).ok, false, `${k}/${id}: wrong choice refused`);
    assert.ok(pk.units.includes(D.gen().unitOf(id)), `${id} unit`);
  }
});

test('card text streams keep typing when a student publishes a lemma', { timeout: 60e3 }, async t => {
  const srv = await startServer(); t.after(() => srv.stop());
  if (process.env.BASE_URL) return; // fills a fresh room with fake syncs
  const browser = await chromium.launch(); t.after(() => browser.close());
  const { code, key } = (await post(srv.base, 'host/create', {})).body;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(([code, key]) => { localStorage.setItem('monkeys-host', JSON.stringify({ code, key })); window.__frames = 0; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(n => { window.__frames++; f(n) }) }, [code, key]);
  const pg = await ctx.newPage(); const errors = []; pg.on('pageerror', e => errors.push(e.message));
  await pg.goto(srv.base + '/host');
  await pg.click('#sLive:has-text("Back to game")');
  const j = (await post(srv.base, 'join', { code, name: NAMES.freeName(new Set()) })).body;
  const sync = stage => post(srv.base, 'sync', { code, id: j.id, token: j.token, st: { monkeys: 50, rate: 1e9, co: 1, stage } });
  await sync(4); await pg.waitForSelector('#grid .tile .sr .cur', { timeout: 10e3 });
  // Lemma 5's line is longer than lemma 2's: switching mid-line used to read past the end, throw, and freeze every card.
  for (let i = 0; i < 6; i++) { await sync(i % 2 ? 4 : 1); await pg.waitForTimeout(1300); }
  const f0 = await pg.evaluate(() => window.__frames); await pg.waitForTimeout(1000);
  assert.ok(await pg.evaluate(() => window.__frames) > f0 + 10, 'the teacher screen keeps animating');
  assert.ok(!/undefined/.test(await pg.textContent('#grid .tile .sr')), 'no "undefined" in the stream');
  assert.deepEqual(errors, []);
});

test('petting the cat 20 times turns a student into 🐈 on the teacher board, and sync accepts only that avatar change', { timeout: 30e3 }, async t => {
  const srv = await startServer(); t.after(() => srv.stop());
  const { body: room } = await post(srv.base, 'host/create', {});
  const { body: me } = await post(srv.base, 'join', { code: room.code, name: 'Momo Riemann', av: 2 * 6 + 3 });
  const avOf = async () => (await post(srv.base, 'host/state', { code: room.code, key: room.key })).body.players.find(p => p.id === me.id).av;
  const sync = av => post(srv.base, 'sync', { code: room.code, id: me.id, token: me.token, st: {}, av });
  assert.equal(await avOf(), 2 * 6 + 3);
  await sync(5 * 6 + 1); // not the cat: ignored
  assert.equal(await avOf(), 2 * 6 + 3);
  await sync(17 * 6 + 3); // the cat (icon 17), same colour
  assert.equal(await avOf(), 17 * 6 + 3);
});

test('a teacher\'s own question set: import on the teacher screen, students download it, lockstep select-all', { timeout: 90e3 }, async t => {
  const srv = await startServer(); t.after(() => srv.stop());
  const browser = await chromium.launch(); t.after(() => browser.close());
  const set = { format: 'monkeys-qset', version: 1, id: 'e2e-set', title: 'E2E Review', units: [{ id: 1, name: 'Only unit' }],
    topics: [{ id: 'm', unit: 1, name: 'Evens' }, { id: 'w', unit: 1, name: 'Words' }, { id: 'o', unit: 1, name: 'Ordering' }, { id: 'n', unit: 1, name: 'Lines' }, { id: 'h', unit: 1, name: 'Spots' }, { id: 'g', unit: 1, name: 'Graphs' }, { id: 'x', unit: 1, name: 'Algebra' }],
    questions: [
      { id: 'm1', kind: 'multi', topic: 'm', prompt: 'Which are even?', choices: ['2', '3', '4', '5'], answer: [0, 2], shuffle: false },
      { id: 'o1', kind: 'order', topic: 'o', prompt: 'Smallest first.', items: ['1', '2', '3'] },
      { id: 'n1', kind: 'numline', topic: 'n', prompt: 'Graph x = -1.', min: -3, max: 3, answer: [{ at: -1 }] },
      { id: 'h1', kind: 'hotspot', topic: 'h', prompt: 'Tap the origin.', figure: { graph: { window: { x: [-2, 2], y: [-2, 2] } }, alt: 'axes' },
        regions: [{ shape: 'circle', x: 0, y: 0, r: 0.3, right: true }, { shape: 'circle', x: 1, y: 1, r: 0.3 }] },
      { id: 'x1', kind: 'expr', topic: 'x', prompt: 'Factor x^2 - 1.', answer: '(x-1)(x+1)', form: 'factored' },
      { id: 'g1', kind: 'graph', topic: 'g', prompt: 'Graph y = 2x + 1.', window: { x: [-5, 5], y: [-5, 5] }, tool: 'line', answer: { fn: '2x+1' } },
      { id: 'w1', kind: 'text', topic: 'w', tier: 1, prompt: 'Spell the shape with three sides.', accept: ['triangle'] }] };
  const teacher = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const terr = []; teacher.on('pageerror', e => terr.push(e.message));
  await teacher.goto(srv.base + '/host');
  await teacher.waitForSelector('#sTmL:not([hidden])');
  await teacher.uncheck('#sTut');
  await teacher.selectOption('#sPack', '__imp');
  await teacher.fill('#sImpT', JSON.stringify(set)); await teacher.click('#sImpR');
  await teacher.waitForFunction(() => /Ready: E2E Review/.test(document.getElementById('sImpRep').textContent));
  assert.equal(await teacher.inputValue('#sPack'), 'x-e2e-set');
  assert.ok(await teacher.isHidden('#sDuL'), 'duels are not offered with an imported course');
  await teacher.click('#sLive');
  await teacher.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('jCode').textContent));
  const { code, key } = await teacher.evaluate(() => JSON.parse(localStorage.getItem('monkeys-host')));

  // the server checks sets with the game's own validator
  assert.equal((await post(srv.base, 'host/set', { code, key, set: '{"format":"nope"}' })).status, 400);
  assert.equal((await post(srv.base, 'host/set', { code, key: 'wrong', set: JSON.stringify(set) })).status, 403);
  const got = await post(srv.base, 'set', { code });
  assert.equal(got.status, 200); assert.deepEqual(JSON.parse(got.body.set), set);

  const taken = new Set(), kids = [];
  for (let i = 0; i < 2; i++) {
    const name = NAMES.freeName(taken); taken.add(name);
    const j = (await post(srv.base, 'join', { code, name, av: i * 6 })).body;
    assert.equal(j.room.pack, 'x-e2e-set'); assert.equal(j.room.du, false);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(([c, j, name]) => {
      if (localStorage.getItem('monkeys-class')) return;
      localStorage.setItem('monkeys-intro', '1'); localStorage.setItem('monkeys-opts', JSON.stringify({ tut: 0 }));
      localStorage.setItem('monkeys-class', JSON.stringify({ code: c, id: j.id, token: j.token, name, av: j.av }));
    }, [code, j, name]);
    const pg = await ctx.newPage(); const errors = []; pg.on('pageerror', e => errors.push(e.message));
    await pg.goto(`${srv.base}/?c=${code}`);
    await pg.waitForFunction(() => /Evens|Words|Ordering|Lines|Spots|Graphs|Algebra/.test(document.getElementById('topic').textContent), null, { timeout: 15e3 });
    kids.push({ pg, j, errors });
  }
  assert.equal((await post(srv.base, 'duel', { code, id: kids[0].j.id, token: kids[0].j.token, act: 'list' })).status, 400, 'no duels with an imported course');

  // lockstep: the teacher sends the select-all question; the board shows it, both phones get the same one
  assert.equal((await post(srv.base, 'host/cmd', { code, key, cmd: 'ls', on: true, topic: 'e2e-set/m', tier: 2, dur: 0 })).status, 200);
  await teacher.waitForFunction(() => /Which are even/.test((document.querySelector('#lsP .lsq') || {}).textContent || ''), null, { timeout: 10e3 });
  for (const k of kids) await k.pg.waitForFunction(() => !document.getElementById('lsb').hidden && /Which are even/.test(document.getElementById('q').textContent) && document.querySelector('#choices button[data-m]:not(:disabled)'), null, { timeout: 10e3 }); // the class problem, not a free-play copy of it
  const [A, B] = kids;
  await A.pg.click('#choices button[data-m="0"]'); await A.pg.click('#choices button[data-m="2"]'); await A.pg.click('#choices .mgo');
  await B.pg.click('#choices button[data-m="1"]'); await B.pg.click('#choices .mgo');
  assert.equal(await A.pg.locator('#choices button.right').count(), 0, 'no marks before the reveal');
  await teacher.waitForFunction(() => /50%/.test((document.querySelector('#lsR') || {}).textContent || ''), null, { timeout: 15e3 });
  assert.equal(await teacher.locator('#lsP .lsch div.ok').count(), 2, 'the board marks both right choices');
  await A.pg.waitForFunction(() => /Correct/.test(document.getElementById('fb').textContent), null, { timeout: 10e3 });
  await B.pg.waitForFunction(() => /Not quite/.test(document.getElementById('fb').textContent), null, { timeout: 10e3 });
  assert.equal(await B.pg.locator('#choices button.wrong').count(), 1);

  // lockstep sorting: the board lists the items; A sorts them with taps, B checks them as shuffled (never already in order)
  assert.equal((await post(srv.base, 'host/cmd', { code, key, cmd: 'ls', on: true, topic: 'e2e-set/o', tier: 2, dur: 0 })).status, 200);
  await teacher.waitForFunction(() => document.querySelectorAll('#lsP ol.lsar li').length === 3, null, { timeout: 10e3 });
  for (const k of kids) await k.pg.waitForFunction(() => !document.getElementById('lsb').hidden && document.querySelectorAll('#qa .ord .ait:not(:disabled)').length === 3, null, { timeout: 10e3 });
  const sortIt = async pg => { for (let a = 0; a < 3; a++) { const v = await pg.$$eval('#qa .ord .ait', bs => bs.map(b => +b.textContent.slice(1))); const m = v.indexOf(Math.min(...v.slice(a))); if (m !== a) { await pg.click(`#qa [data-o="${a}"]`); await pg.click(`#qa [data-o="${m}"]`); } } };
  await sortIt(A.pg); await A.pg.click('#qx .qgo'); await B.pg.click('#qx .qgo');
  await teacher.waitForFunction(() => /50%/.test((document.querySelector('#lsR') || {}).textContent || ''), null, { timeout: 15e3 });
  await A.pg.waitForFunction(() => /Correct/.test(document.getElementById('fb').textContent), null, { timeout: 10e3 });
  await B.pg.waitForFunction(() => document.querySelectorAll('#qa .ait.bad').length > 0, null, { timeout: 10e3 });

  // lockstep number line: the board draws the empty line; A types -1, B taps 2; marks only after the reveal
  assert.equal((await post(srv.base, 'host/cmd', { code, key, cmd: 'ls', on: true, topic: 'e2e-set/n', tier: 2, dur: 0 })).status, 200);
  await teacher.waitForFunction(() => !!document.querySelector('#lsP .lsarw svg.nl'), null, { timeout: 10e3 });
  for (const k of kids) await k.pg.waitForFunction(() => !document.getElementById('lsb').hidden && document.querySelector('#qa svg.nl.tap') && !document.querySelector('#qa .nlv').disabled, null, { timeout: 10e3 });
  await A.pg.fill('#qa .nlv', '-1'); await A.pg.press('#qa .nlv', 'Enter'); await A.pg.click('#qx .qgo');
  { const L = B.pg.locator('#qa svg.nl'), b = await L.boundingBox(); await L.click({ position: { x: (30 + 5 / 6 * 540) / 600 * b.width, y: b.height / 2 } }); }
  assert.equal(await B.pg.locator('#qa svg.nl circle').count(), 1); await B.pg.click('#qx .qgo');
  await teacher.waitForFunction(() => /50%/.test((document.querySelector('#lsR') || {}).textContent || ''), null, { timeout: 15e3 });
  assert.match(await teacher.innerHTML('#lsP .ans'), /class="nl ans"/, 'the board shows the answer on a number line');
  await A.pg.waitForFunction(() => /Correct/.test(document.getElementById('fb').textContent), null, { timeout: 10e3 });
  await B.pg.waitForFunction(() => !!document.querySelector('#qa .nlbox.bad'), null, { timeout: 10e3 });

  // lockstep hot spot: A taps the origin, B uses the keyboard on the wrong spot
  assert.equal((await post(srv.base, 'host/cmd', { code, key, cmd: 'ls', on: true, topic: 'e2e-set/h', tier: 2, dur: 0 })).status, 200);
  await teacher.waitForFunction(() => !!document.querySelector('#lsP .lsarw svg.hot'), null, { timeout: 10e3 });
  for (const k of kids) await k.pg.waitForFunction(() => !document.getElementById('lsb').hidden && document.querySelector('#qa svg.hot.tap'), null, { timeout: 10e3 });
  { const L = A.pg.locator('#qa svg.hot'), b = await L.boundingBox(); await L.click({ position: { x: b.width / 2 + 3, y: b.height / 2 - 2 } }); }
  await A.pg.click('#qx .qgo');
  await B.pg.focus('#qa .hreg[data-rg="1"]'); await B.pg.keyboard.press('Enter'); await B.pg.click('#qx .qgo');
  await teacher.waitForFunction(() => /50%/.test((document.querySelector('#lsR') || {}).textContent || ''), null, { timeout: 15e3 });
  await A.pg.waitForFunction(() => /Correct/.test(document.getElementById('fb').textContent), null, { timeout: 10e3 });
  await B.pg.waitForFunction(() => !!document.querySelector('#qa .hm.bad') && !!document.querySelector('#qa .hok'), null, { timeout: 10e3 });

  // lockstep graph: A taps two points on y = 2x + 1, B drags a point to the wrong place; B sees the right line after the reveal
  assert.equal((await post(srv.base, 'host/cmd', { code, key, cmd: 'ls', on: true, topic: 'e2e-set/g', tier: 2, dur: 0 })).status, 200);
  await teacher.waitForFunction(() => !!document.querySelector('#lsP .lsarw svg.gq'), null, { timeout: 10e3 });
  for (const k of kids) await k.pg.waitForFunction(() => !document.getElementById('lsb').hidden && document.querySelector('#qa svg.gq.tap'), null, { timeout: 10e3 });
  const gtap = async (pg, x, y) => { const L = pg.locator('#qa svg.gq'), b = await L.boundingBox(); await L.click({ position: { x: (x + 5) / 10 * b.width, y: (5 - y) / 10 * b.height } }); };
  await gtap(A.pg, 0, 1); await gtap(A.pg, 1, 3); await A.pg.click('#qx .qgo');
  await gtap(B.pg, 0, 0); await gtap(B.pg, 1, 1); await B.pg.click('#qx .qgo');
  await teacher.waitForFunction(() => /50%/.test((document.querySelector('#lsR') || {}).textContent || ''), null, { timeout: 15e3 });
  assert.match(await teacher.innerHTML('#lsP .ans'), /class="gans"/, 'the board draws the right graph');
  await A.pg.waitForFunction(() => /Correct/.test(document.getElementById('fb').textContent), null, { timeout: 10e3 });
  await B.pg.waitForFunction(() => !!document.querySelector('#qa .hotw.bad .gans'), null, { timeout: 10e3 });

  // lockstep typed expression: the expanded form gets a nudge (not an answer), then A factors it; B types a wrong product
  assert.equal((await post(srv.base, 'host/cmd', { code, key, cmd: 'ls', on: true, topic: 'e2e-set/x', tier: 2, dur: 0 })).status, 200);
  for (const k of kids) await k.pg.waitForFunction(() => !document.getElementById('lsb').hidden && document.querySelector('#qa .exin:not(:disabled)'), null, { timeout: 10e3 });
  await A.pg.fill('#qa .exin', 'x^2-1'); await A.pg.press('#qa .exin', 'Enter');
  await A.pg.waitForFunction(() => /factored/.test(document.getElementById('fb').textContent), null, { timeout: 5e3 });
  await A.pg.fill('#qa .exin', '(x+1)(x-1)'); await A.pg.press('#qa .exin', 'Enter');
  await B.pg.fill('#qa .exin', '(x+1)(x+1)'); await B.pg.click('#qx .qgo');
  await teacher.waitForFunction(() => /50%/.test((document.querySelector('#lsR') || {}).textContent || ''), null, { timeout: 15e3 });
  assert.match(await teacher.innerHTML('#lsP .ans'), /katex/, 'the board typesets the answer');
  await A.pg.waitForFunction(() => /Correct/.test(document.getElementById('fb').textContent), null, { timeout: 10e3 });
  await B.pg.waitForFunction(() => !!document.querySelector('#qa .exw.bad'), null, { timeout: 10e3 });

  // back to free play: the typed-word question works from the downloaded set
  await post(srv.base, 'host/cmd', { code, key, cmd: 'topics', topics: ['e2e-set/w'] });
  await post(srv.base, 'host/cmd', { code, key, cmd: 'ls', on: false });
  await A.pg.waitForFunction(() => /Spell the shape/.test(document.getElementById('q').textContent), null, { timeout: 15e3 });
  await A.pg.fill('#tin', 'Triangle'); await A.pg.press('#tin', 'Enter');
  await A.pg.waitForFunction(() => /Correct/.test(document.getElementById('fb').textContent), null, { timeout: 5e3 });
  for (const k of kids) assert.deepEqual(k.errors, []);
  assert.deepEqual(terr, []);
});
