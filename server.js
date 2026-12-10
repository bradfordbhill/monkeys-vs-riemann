// Monkeys vs. Riemann: class server. No dependencies: `node server.js`.
// Serves ./public and a small JSON API. All game state lives in memory; rooms vanish when idle or on restart.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');

const PORT = +process.env.PORT || 8080;
const PUB = path.join(__dirname, 'public');
const MAX_PLAYERS = 36, MAX_ROOMS = 300, ROOM_IDLE_MS = 6 * 3600e3, PLAYER_STALE_MS = 20e3;
const CODE_CHARS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels: codes never spell words
const STAGES = 8, AVATARS = 18 * 6; // avatar = icon (0-17: 7 monkeys, then banana, palm tree, coconut, math emoji, then the 🐈 easter egg) * 6 + colour (0-5); keep in step with AV_M in public/*.html
// Topic packs (courses): each one's topic ids in the game's order, and its unit numbers. Keep in step with PACKS in
// public/index.html and public/host.html (test/packs.test.js checks). The teacher picks one when starting a game; 'geo' is the default.
const PACKS = {
  geo: { ids: ['ang', 'cong', 'quad', 'sim', 'pyt', 'spec', 'trig', 'uc', 'law', 'vol', 'coord', 'circ'], units: [1, 2, 3, 4, 5, 6, 7] },
  pcr: { ids: ['rdyeval', 'rdyexp', 'rdypoly', 'rdyspec', 'rdyfac', 'rdyrat', 'rdycfr', 'rdyrad', 'rdyrtz', 'rdyrxp', 'rdycx'], units: [1, 2, 3, 4, 5, 6] },
  facts: { ids: ['fadd', 'fsub', 'fmul', 'fdiv', 'fiad', 'fimd', 'fmix'], units: [1, 2, 3, 4] },
  palg: { ids: ['pafr', 'pazero', 'paof', 'paconv', 'padm', 'padd', 'pasq', 'parad'], units: [1, 2, 3] },
  vc: { ids: ['vcvoc', 'vcops', 'vcfield', 'vcderiv', 'vcint', 'vcthm'], units: [1, 2, 3] },
};
const packOf = r => r.xp || PACKS[r.pack] || PACKS.geo;
// Teachers' own question sets (docs/question-import-spec.md). The validator is the QSET block of public/index.html, run here in a
// sandbox, so the game, the teacher screen and the server all read a set the same way. A room holds at most one set.
const SET_MAX = 4.5 * 1024 * 1024;
let QSET = null;
function qset() {
  if (QSET) return QSET;
  const h = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'), m = h.match(/\/\* -{10} question sets[\s\S]*?\/\* -{10} end question sets -{10} \*\//);
  if (!m) throw new Error('question-set code not found in index.html');
  const ctx = {}; vm.createContext(ctx); vm.runInContext(m[0] + ';globalThis.QSET=QSET', ctx, { timeout: 5000 });
  return (QSET = ctx.QSET);
}
// Emotes: students tap their name badge to pop one of these up on the teacher's board. Only this fixed list can be sent
// (no typed text), by its index. Keep in step with EMOTES in public/index.html and public/host.html (test/packs.test.js checks).
const EMOTES = [
  'Skill issue!', 'Need more banana!', "I'm locked in monkey style.", "It's giving primate.", 'Ape-solutely slaying.',
  'This problem is bananas fr fr.', 'Main chimpacter energy.', 'Lowkey going ape.', "Orangutan't stop me now.",
  'Gorilla grindset.', 'Return to monke.', 'Big brain ape moment.',
];
const EMOTE_GAP_MS = 5000; // one emote per student every 5 s, so the board doesn't turn into a wall of bubbles
// Timer options (score-affecting, so the teacher sets them for everyone when starting the game; students can't change them).
// pace: how much slower every idle clock runs than the original (1 brisk, 2.5 normal, 5 relaxed). nt: no time limits at all.
// dis: distraction slump, esc: runaway monkeys, mom: the momentum answer clock. Interruption events stay the separate `ev` flag.
const PACES = [1, 2.5, 5];
function cleanOpts(o) {
  o = o && typeof o === 'object' ? o : {};
  const on = (v, d) => v === undefined ? d : !!v;
  return { pace: PACES.includes(+o.pace) ? +o.pace : 2.5, nt: on(o.nt, false), dis: on(o.dis, true), esc: on(o.esc, true), mom: on(o.mom, true) };
}

const NAMES = require('./names');
const DUELS = require('./duels');
const rooms = new Map();
const closed = new Map(); // code -> when the teacher closed it (restart). Students still syncing get a clear message.
const rnd = n => crypto.randomBytes(n).toString('hex');
const now = () => Date.now();

function newCode() {
  for (let i = 0; i < 1000; i++) {
    let c = ''; for (let j = 0; j < 4; j++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!rooms.has(c) && !closed.has(c)) return c;
  }
  throw new Error('no codes left');
}

// Numbers from clients are untrusted: keep them finite and in range.
const num = (v, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo; };
function cleanState(s, TOPICS) {
  s = s && typeof s === 'object' ? s : {};
  const arr = (a, n, f) => Array.from({ length: n }, (_, i) => f(Array.isArray(a) ? a[i] : 0));
  return {
    prob: Math.round(num(s.prob, 0, 99)), stage: Math.round(num(s.stage, 0, STAGES)), prog: num(s.prog, 0, 1), proof: num(s.proof, 0, 1e300),
    rate: num(s.rate, 0, 1e300), co: num(s.co, 0, 1), solved: Math.round(num(s.solved, 0, 1e7)), wrong: Math.round(num(s.wrong, 0, 1e7)),
    streak: Math.round(num(s.streak, 0, 1e7)), best: Math.round(num(s.best, 0, 1e7)), rep: num(s.rep, 0, 1),
    rv: num(s.rv, 0, 1e300), mom: Math.round(num(s.mom, 0, 200)), momx: num(s.momx, 1, 1e12), dis: s.dis ? 1 : 0,
    // runaways: esc = monkeys heading for the exit right now, stk = on strike, ovp = stampedes so far (the teacher's card alarm)
    esc: Math.round(num(s.esc, 0, 1e6)), stk: s.stk ? 1 : 0, ovp: Math.round(num(s.ovp, 0, 1e7)),
    monkeys: Math.round(num(s.monkeys, 0, 1e9)),
    // duels: bananas on hand, typing monkeys, and the price of the next typing monkey (sets the minimum wager)
    ban: num(s.ban, 0, 1e300), mk: Math.round(num(s.mk, 0, 1e9)), wp: num(s.wp, 0, 1e300),
    // pipeline rates (pages/s) for the throughput balance on the teacher's cards, and items bought for the Minmaxxer award
    ty: num(s.ty, 0, 1e300), fe: num(s.fe, 0, 1e300), sf: num(s.sf, 0, 1e300), buys: Math.round(num(s.buys, 0, 1e12)), buff: ['fr', 'eu', ''].includes(s.buff) ? s.buff : '',
    lv: arr(s.lv, TOPICS, v => Math.round(num(v, 0, 5))),
    tr: arr(s.tr, TOPICS, v => [Math.round(num(v && v[0], 0, 1e6)), Math.round(num(v && v[1], 0, 1e6))]),
    ls: s.ls && typeof s.ls === 'object' ? { n: Math.round(num(s.ls.n, 0, 1e6)), ok: !!s.ls.ok, a: String(s.ls.a ?? '').slice(0, 24), ms: Math.round(num(s.ls.ms, 0, 36e5)) } : null,
  };
}
// Progress history for the teacher's graphs: one sample per player at most every HIST_MS, [t, pages reviewed, solved, wrong, score].
// Past HIST_MAX samples, every other one is dropped (oldest half first), so a long game keeps its whole shape in bounded memory.
const HIST_MS = 5e3, HIST_MAX = 720;
function record(p, force) {
  const h = p.h || (p.h = []), t = now(), last = h[h.length - 1];
  if (!force && last && t - last[0] < HIST_MS) return;
  h.push([t, p.st.rv, p.st.solved, p.st.wrong, Math.round(score(p.st) * 1e3) / 1e3]);
  const b = balance(p.st); if (b != null) { p.bs = (p.bs || 0) + b; p.bn = (p.bn || 0) + 1; }
  if (h.length > HIST_MAX) { const half = h.length >> 1; p.h = h.slice(0, half).filter((_, i) => i % 2 === 0).concat(h.slice(half)); }
}
// Throughput balance: slowest of typing, ferrying and sifting over the fastest (1 = all three keep pace). null until a monkey is typing.
// The podium's Efficient / Inefficient awards use its average over the game (sampled with the history, every 5 s).
function balance(st) { const m = Math.max(st.ty, st.fe, st.sf); return st.ty > 0 && m > 0 ? Math.min(st.ty, st.fe, st.sf) / m : null; }
const score = st => (st.prob || 0) * (STAGES + 1) + st.stage + st.prog; // each proved Millennium Problem counts as a full board

function roomMeta(r) {
  let ls = null;
  if (r.ls) { let answered = 0; for (const p of r.players.values()) if (p.st.ls && p.st.ls.n === r.ls.n) answered++; ls = { ...r.ls, answered }; }
  return { code: r.code, locked: r.locked, paused: r.paused, ended: r.ended, pack: r.pack, units: r.units, topics: r.topics || null, ev: !!r.ev, tut: !!r.tut, du: r.du === true && !r.set, set: r.set ? { id: r.set.id, title: r.set.title, hash: r.set.hash, bytes: r.set.raw.length } : null, emo: r.emo !== false, opts: r.opts || cleanOpts(), n: r.players.size, ls, now: now() };
}
function ranks(r) {
  const ps = [...r.players.values()].sort((a, b) => score(b.st) - score(a.st) || b.st.solved - a.st.solved);
  const m = new Map(); ps.forEach((p, i) => m.set(p.id, i + 1)); return m;
}

const routes = {
  'GET /api/ping': () => ({ ok: true, app: 'monkeys-riemann' }),
  'GET /api/names': () => ({ first: NAMES.FIRST, last: NAMES.LAST }),

  'POST /api/host/create': (b) => {
    for (const [c, r] of rooms) if (now() - r.touched > ROOM_IDLE_MS) rooms.delete(c);
    for (const [c, t] of closed) if (now() - t > ROOM_IDLE_MS) closed.delete(c);
    if (rooms.size >= MAX_ROOMS) return [503, { error: 'Server is full. Try again later.' }];
    const code = newCode(), key = rnd(16), pack = b && typeof b.pack === 'string' && Object.hasOwn(PACKS, b.pack) ? b.pack : 'geo';
    rooms.set(code, { code, key, created: now(), touched: now(), locked: false, paused: false, ended: false, pack, units: null, ev: !!(b && b.ev), tut: !!(b && b.tut), du: !!(b && b.du), packIds: PACKS[pack].ids, opts: cleanOpts(b && b.opts), players: new Map(), banned: new Set() });
    return { code, key, pack, opts: rooms.get(code).opts };
  },

  'POST /api/host/state': (b, r) => {
    r.touched = now(); const rk = ranks(r);
    return { room: roomMeta(r), players: [...r.players.values()].map(p => ({ id: p.id, name: p.name, av: p.av, joined: p.joined, online: now() - p.seen < PLAYER_STALE_MS, rank: rk.get(p.id), bal: p.bn ? p.bs / p.bn : null, em: p.em || null, st: p.st })), duels: DUELS.forHost(r) };
  },

  'POST /api/host/hist': (b, r) => {
    r.touched = now();
    return { now: now(), start: r.created, players: [...r.players.values()].map(p => ({ id: p.id, h: p.h || [] })) };
  },

  // the teacher's own question set: checked with the game's validator, kept in the room, fetched once by each student
  'POST /api/host/set': (b, r) => {
    r.touched = now();
    if (r.players.size && !r.paused) return [409, { error: 'Pause the game before changing the course.' }];
    const raw = typeof b.set === 'string' ? b.set : '';
    if (!raw || raw.length > SET_MAX) return [413, { error: 'The question set is missing or larger than 4 MB.' }];
    let v; try { v = qset().validate(raw, { quick: true }); } catch (e) { v = { errors: ['The question set could not be read.'] }; }
    if (!v.set) return [400, { error: v.errors[0] || 'The question set could not be read.' }];
    const st = v.set;
    r.set = { id: st.id, title: st.title, raw, hash: crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16) };
    r.pack = 'x-' + st.id; r.xp = { ids: st.topics.map(t => st.id + '/' + t.id), units: st.units.map(u => u.id) }; r.packIds = r.xp.ids;
    r.units = null; r.topics = null; r.ls = null; r.du = false;
    for (const p of r.players.values()) p.st = cleanState(p.st, r.xp.ids.length);
    return { room: roomMeta(r) };
  },
  'POST /api/set': (b, r) => {
    if (!r.set) return [404, { error: 'This game uses a built-in course.' }];
    if (b.hash && b.hash !== r.set.hash) return [409, { error: 'The course changed. Try again.', hash: r.set.hash }];
    return { hash: r.set.hash, set: r.set.raw };
  },

  'POST /api/host/cmd': (b, r) => {
    r.touched = now();
    switch (b.cmd) {
      case 'lock': r.locked = !!b.on; break;
      case 'pause': r.paused = !!b.on; break;
      case 'emo': r.emo = !!b.on; break;
      case 'duel': r.du = !!b.on && !r.set; DUELS.tick(r); break; // turning duels off calls off any that are running (wagers go back)
      case 'end': r.ended = !!b.on; r.paused = false; break;
      case 'units': r.units = Array.isArray(b.units) ? [...new Set(b.units.map(u => Math.round(num(u, 1, 99))))].filter(u => packOf(r).units.includes(u)).sort((x, y) => x - y) : null; if (r.units && !r.units.length) r.units = null; r.topics = null; break;
      case 'topics': r.topics = Array.isArray(b.topics) ? packOf(r).ids.filter(id => b.topics.includes(id)) : null; if (r.topics && !r.topics.length) r.topics = null; r.units = null; break;
      case 'ls': // lockstep: everyone gets the same seeded problem
        if (!b.on) { r.ls = null; break; }
        if (!packOf(r).ids.includes(b.topic)) return [400, { error: 'unknown topic' }];
        r.ls = { n: (r.lsN = (r.lsN || 0) + 1), seed: crypto.randomInt(2 ** 31), topic: b.topic, tier: Math.round(num(b.tier, 1, 4)), start: now(), dur: Math.round(num(b.dur, 0, 600)), reveal: false };
        break;
      case 'reveal': if (r.ls) r.ls.reveal = true; break;
      case 'close': // restart: everyone is sent out and the code stops working; the teacher starts a new game for a new code
        rooms.delete(r.code); closed.set(r.code, now()); return { closed: true };
      case 'kick': { const p = r.players.get(String(b.id)); if (p) { r.banned.add(p.token); r.players.delete(p.id); } break; }
      default: return [400, { error: 'unknown command' }];
    }
    return { room: roomMeta(r) };
  },

  'POST /api/join': (b, r) => {
    r.touched = now();
    if (b.id && b.token) { // rejoin after a reload
      const p = r.players.get(String(b.id));
      if (p && p.token === b.token) { p.seen = now(); return { id: p.id, token: p.token, name: p.name, av: p.av, room: roomMeta(r) }; }
      if (r.banned.has(b.token)) return [403, { error: 'The host removed you from this game.' }];
    }
    if (r.ended) return [403, { error: 'That game has ended.' }];
    if (r.locked) return [403, { error: 'The host has locked this game.' }];
    if (r.players.size >= MAX_PLAYERS) return [403, { error: `This game is full (${MAX_PLAYERS} players).` }];
    // Names come only from the monkey + mathematician lists (no typed names), and each is used once per class.
    const name = String(b.name || ''), taken = new Set([...r.players.values()].map(p => p.name.toLowerCase()));
    if (!NAMES.isName(name)) return [400, { error: 'Roll a name with the dice.', suggest: NAMES.freeName(taken) }];
    if (taken.has(name.toLowerCase())) return [409, { error: 'Someone just took that name. Here is a new one.', suggest: NAMES.freeName(taken) }];
    const av = Number.isInteger(b.av) && b.av >= 0 && b.av < AVATARS ? b.av : crypto.randomInt(AVATARS);
    const p = { id: rnd(6), token: rnd(16), name, av, joined: now(), seen: now(), st: cleanState({}, packOf(r).ids.length) };
    r.players.set(p.id, p); record(p, true);
    return { id: p.id, token: p.token, name: p.name, av: p.av, room: roomMeta(r) };
  },

  'POST /api/sync': (b, r) => {
    const p = r.players.get(String(b.id));
    if (!p || p.token !== b.token) return [403, { error: r.banned.has(b.token) ? 'kicked' : 'unknown player', gone: true }];
    p.seen = r.touched = now(); p.st = cleanState(b.st, packOf(r).ids.length); record(p);
    // pet-the-cat easter egg: a player may switch to the cat avatar (icon 17), and only to that
    if (Number.isInteger(b.av) && b.av >= 0 && b.av < AVATARS && Math.floor(b.av / 6) === 17) p.av = b.av;
    return { room: roomMeta(r), rank: ranks(r).get(p.id), ...DUELS.forSync(r, p, b.dk) };
  },

  'POST /api/duel': (b, r) => r.set ? [400, { error: 'Duels use the built-in courses for now.' }] : DUELS.api(b, r),

  'POST /api/emote': (b, r) => {
    const p = r.players.get(String(b.id));
    if (!p || p.token !== b.token) return [403, { error: 'unknown player' }];
    if (r.emo === false) return [403, { error: 'Your teacher turned emotes off.' }];
    if (r.ended) return [403, { error: 'That game has ended.' }];
    const i = b.i;
    if (!Number.isInteger(i) || i < 0 || i >= EMOTES.length) return [400, { error: 'unknown emote' }];
    const t = now(), wait = p.em ? p.em.t + EMOTE_GAP_MS - t : 0;
    if (wait > 0) return [429, { error: 'Easy, monkey. One emote every 5 seconds.', wait }];
    p.seen = r.touched = t; p.em = { n: (p.em ? p.em.n : 0) + 1, i, t };
    return { ok: true, em: p.em };
  },
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(body);
}

function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/' ) p = '/index.html';
  if (p === '/host' || p === '/teacher') p = '/host.html';
  // Students type the code as a path (site.com/GXNF): send them to the game with the join dialog filled in.
  const m = /^\/([A-Za-z]{4})\/?$/.exec(p);
  if (m) { res.writeHead(302, { Location: '/?c=' + m[1].toUpperCase(), 'Cache-Control': 'no-store' }); return res.end(); }
  const f = path.normalize(path.join(PUB, p));
  if (!f.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
  });
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), route = routes[`${req.method} ${u.pathname}`];
  if (!u.pathname.startsWith('/api/')) return req.method === 'GET' || req.method === 'HEAD' ? serveStatic(req, res) : (res.writeHead(405), res.end());
  if (!route) return send(res, 404, { error: 'not found' });
  let body = '';
  const cap = u.pathname === '/api/host/set' ? SET_MAX + 4096 : 16384;
  req.on('data', c => { body += c; if (body.length > cap) { send(res, 413, { error: 'too large' }); req.destroy(); } });
  req.on('end', () => {
    if (res.writableEnded) return;
    let b = {};
    try { if (body) b = JSON.parse(body); } catch { return send(res, 400, { error: 'bad json' }); }
    let room = null;
    if (!/create|ping|names/.test(u.pathname)) {
      room = rooms.get(String(b.code || '').toUpperCase());
      if (!room) return send(res, 404, { error: closed.has(String(b.code || '').toUpperCase()) ? 'Your teacher closed this game and started a new one. Ask for the new code.' : 'No game with that code.', gone: true });
      if (u.pathname.startsWith('/api/host/') && b.key !== room.key) return send(res, 403, { error: 'not the host' });
    }
    try {
      const out = route(b, room);
      Array.isArray(out) ? send(res, out[0], out[1]) : send(res, 200, out);
    } catch (e) { console.error(e); send(res, 500, { error: 'server error' }); }
  });
}).listen(PORT, () => {
  try { qset(); } catch (e) { console.error('Question sets unavailable:', e.message); }
  try { DUELS.gen(); } catch (e) { console.error('Duel problems unavailable:', e.message); }
  console.log(`Monkeys vs. Riemann on http://localhost:${PORT}  (teacher screen: /host)`);
});
