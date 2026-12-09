// Duels (class games only): a student wagers bananas to challenge a classmate. The classmate must accept. Both get the same
// problem, built and checked here on the server (the answer never goes to either phone until it's over). First right answer
// wins and steals one typing monkey from the loser, if the loser has one. The wager is escrowed when the duel starts: the
// challenger gets it back on a win or a draw, and the defender gets it on the challenger's loss.
//
// Bananas and monkeys live in each student's own game, so the server can't take them directly. It keeps a ledger per player
// (bananas ±, typing monkeys ±); each phone applies new entries once and acknowledges them on its next sync.
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const ASK_MS = 20e3, DUEL_MS = 90e3, CD_MS = 45e3, BLOCK_MS = 180e3, SHOW_MS = 10e3, STALE_MS = 20e3, HIST = 20;
// tests only (npm run test:class): the teacher's poll also carries each live duel's answer key, so a scripted student can win
const PEEK = process.env.DUEL_PEEK === '1';
const WAGER_FRAC = 0.25, WAGER_MONKEYS = 5, TIER = 2; // wager: a quarter of your bananas, but never less than 5 typing monkeys' worth
const wagerOf = st => Math.ceil(Math.max(WAGER_FRAC * (st.ban || 0), WAGER_MONKEYS * (st.wp || 10)));

/* ---- problems: run the game's own generators (the same code the teacher screen's lockstep uses) in a sandbox ---- */
let G = null;
function gen() {
  if (G) return G;
  const h = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
  const i = h.indexOf('<script>\nmain:{'), j = h.indexOf('</script>', i);
  if (i < 0 || j < 0) throw new Error('game script not found');
  const stub = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : stub, apply: () => stub, construct: () => stub });
  let handler = null, last = null;
  const parent = { postMessage: m => { last = m; } };
  const ctx = { location: { search: '?gen', href: 'http://x/?gen' }, addEventListener: (t, f) => { if (t === 'message') handler = f; }, parent,
    document: stub, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: { userAgent: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(h.slice(i + 8, j), ctx, { timeout: 5000 });
  // the game's answer reader, for typed answers
  const grab = re => { const m = h.match(re); if (!m) throw new Error('missing ' + re); return m[0]; };
  vm.runInContext([/const gcd=[^\n]*/, /function sqf[^\n]*/, /const r1=x=>[^,]*/, /function parse\(s\)[^\n]*/].map(grab).join('\n') + '\n;globalThis.__chk={gcd,sqf,r1,parse}', ctx);
  if (!handler) throw new Error('generator did not start');
  const make = (id, t, seed) => { last = null; handler({ source: parent, data: { gen: [id, t, seed], rid: 0 } }); if (!last || !last.p) throw new Error('no problem'); return last.p; };
  const units = {}; // topic id -> unit, for rooms where the teacher picked units
  G = { make, chk: ctx.__chk, unitOf: id => units[id] ?? (units[id] = make(id, 1, 1).tp.u) };
  return G;
}
function topicsFor(r, ids) {
  if (r.topics && r.topics.length) return r.topics;
  if (r.units && r.units.length) { const g = gen(), t = ids.filter(id => r.units.includes(g.unitOf(id))); if (t.length) return t; }
  return ids;
}
// Same rules as the game's own checker: right value, simplified radicals, reduced fractions. Returns {ok} or {nudge}.
function check(k, a) {
  if (k.ch) { const i = +a; return Number.isInteger(i) && i >= 0 && i < k.ch ? { ok: i === k.a } : { nudge: 'Pick one of the choices.' }; }
  const { parse, sqf, gcd, r1 } = gen().chk, u = parse(String(a ?? '').slice(0, 16));
  if (!u) return { nudge: 'That isn’t a number the checker can read. Try forms like 12, −3/4, 5√2 or 3√2/2.' };
  const v = u.v, ok = k.round ? Math.abs(v - r1(k.a)) < .051 : Math.abs(v - k.a) < 1e-6 * Math.max(1, Math.abs(k.a));
  if (ok && u.rad && sqf(u.r)[0] > 1) return { nudge: `Right value, but simplify: √${u.r} has a perfect-square factor.` };
  if (ok && u.d > 1 && Number.isInteger(u.c) && gcd(u.c, u.d) > 1) return { nudge: 'Right value, but reduce the fraction.' };
  if (!ok && k.exact && !u.rad && Math.abs(v - k.a) < .06 * Math.max(1, Math.abs(k.a))) return { nudge: 'Close: that’s a decimal. Give the exact answer.' };
  return { ok };
}

/* ---- ledger ---- */
function owe(p, ban, mk, why) {
  p.led = p.led || []; p.ledN = (p.ledN || 0) + 1;
  p.led.push({ n: p.ledN, ban, mk, why });
}
// what the player has once their pending ledger lands
const pend = (p, k) => (p.led || []).reduce((s, e) => s + e[k], 0);
const mkOf = p => Math.max(0, (p.st.mk || 0) + pend(p, 'mk')), banOf = p => Math.max(0, (p.st.ban || 0) + pend(p, 'ban'));

/* ---- duels ---- */
const t = () => Date.now();
const room = r => { r.duels = r.duels || new Map(); r.dhist = r.dhist || []; r.dblock = r.dblock || new Map(); return r; };
const online = p => p && t() - p.seen < STALE_MS;
const busy = (r, p) => p.duel && r.duels.has(p.duel) && r.duels.get(p.duel).st !== 'done';

function finish(r, d, win, why) {
  if (d.st === 'done') return;
  const A = r.players.get(d.a), B = r.players.get(d.b), was = d.st;
  d.st = 'done'; d.win = win; d.why = why; d.end = t();
  if (was === 'on') {
    const W = win === 'a' ? A : win === 'b' ? B : null, L = win === 'a' ? B : win === 'b' ? A : null;
    // the wager: back to the challenger on a win or a draw, to the defender on the challenger's loss
    if (win === 'b') { if (B) owe(B, d.w, 0, `Won ${d.w} bananas from ${d.an}'s wager`); }
    else if (A) owe(A, d.w, 0, win === 'a' ? 'Wager back' : 'Wager back (draw)');
    if (W && L && mkOf(L) > 0) { owe(L, 0, -1, `${win === 'a' ? d.an : d.bn} stole one of your typing monkeys`); owe(W, 0, 1, 'Stole a typing monkey'); d.stole = 1; }
  }
  if (was === 'ask' && why === 'declined') r.dblock.set(d.a + '|' + d.b, t() + BLOCK_MS);
  if (A) A.dcd = t() + CD_MS;
  r.dhist.push({ n: d.n, a: d.a, b: d.b, an: d.an, bn: d.bn, w: d.w, st: was, win, why, stole: !!d.stole, t: d.end });
  if (r.dhist.length > HIST) r.dhist.shift();
}
// lazy clock: called on every sync and host poll
function tick(r) {
  room(r);
  const stop = r.du !== true ? 'off' : r.ended ? 'ended' : r.paused ? 'paused' : r.ls ? 'lockstep' : null;
  for (const [id, d] of r.duels) {
    if (d.st === 'done') { if (t() - d.end > SHOW_MS) r.duels.delete(id); continue; }
    const A = r.players.get(d.a), B = r.players.get(d.b);
    if (stop) finish(r, d, null, stop);
    else if (!A || !B) finish(r, d, null, 'left');
    else if (!online(A) || !online(B)) finish(r, d, null, 'offline');
    else if (t() > d.exp) finish(r, d, null, d.st === 'ask' ? 'expired' : 'time');
  }
  for (const [k, u] of r.dblock) if (t() > u) r.dblock.delete(k);
}

function view(r, p) {
  const d = p.duel && r.duels.get(p.duel); if (!d) return null;
  const me = d.a === p.id ? 'a' : 'b', op = me === 'a' ? 'b' : 'a';
  const o = { id: d.id, n: d.n, me, st: d.st, opp: { name: d[op + 'n'], av: d[op + 'v'] }, w: d.w, left: Math.max(0, d.exp - t()), dur: d.st === 'ask' ? ASK_MS : DUEL_MS };
  if (d.st !== 'ask' && d.prob) o.prob = d.prob;
  if (d.st === 'on') { o.out = !!d.wrong[me]; o.oppOut = !!d.wrong[op]; }
  if (d.st === 'done') { o.win = d.win === me ? 'me' : d.win === op ? 'opp' : null; o.why = d.why; o.stole = !!d.stole; if (d.prob) o.ans = d.ansStr; o.wasOn = !!d.prob; }
  return o;
}

function canChallenge(r, p) {
  if (r.du !== true) return 'Your teacher has duels turned off.';
  if (r.ended) return 'The game has ended.';
  if (r.paused) return 'The game is paused.';
  if (r.ls) return 'Not during a class problem.';
  if (busy(r, p)) return "You're already in a duel.";
  if ((p.dcd || 0) > t()) return `Catch your breath: you can challenge again in ${Math.ceil((p.dcd - t()) / 1000)} s.`;
  const w = wagerOf(p.st);
  if ((p.st.ban || 0) < w) return `A duel costs a wager of ${w} bananas. You have ${Math.floor(p.st.ban || 0)}.`;
  return null;
}

const routes = {
  list(b, r, p) {
    const why = canChallenge(r, p);
    return {
      w: wagerOf(p.st), why,
      opp: [...r.players.values()].filter(q => q.id !== p.id).map(q => ({
        id: q.id, name: q.name, av: q.av, mk: mkOf(q),
        no: !online(q) ? 'offline' : busy(r, q) ? 'in a duel' : (r.dblock.get(p.id + '|' + q.id) || 0) > t() ? 'said no' : null,
      })),
    };
  },
  challenge(b, r, p) {
    const why = canChallenge(r, p); if (why) return [409, { error: why }];
    const q = r.players.get(String(b.to));
    if (!q || q.id === p.id) return [404, { error: 'No such player.' }];
    if (!online(q)) return [409, { error: `${q.name} is offline.` }];
    if (busy(r, q)) return [409, { error: `${q.name} is already in a duel.` }];
    if ((r.dblock.get(p.id + '|' + q.id) || 0) > t()) return [409, { error: `${q.name} said no. Try someone else for now.` }];
    const d = { id: crypto.randomBytes(6).toString('hex'), n: (r.dN = (r.dN || 0) + 1), a: p.id, b: q.id, an: p.name, bn: q.name, av: p.av, bv: q.av,
      w: wagerOf(p.st), st: 'ask', t0: t(), exp: t() + ASK_MS, wrong: {} };
    r.duels.set(d.id, d); p.duel = q.duel = d.id;
    return { duel: view(r, p) };
  },
  cancel(b, r, p) { const d = p.duel && r.duels.get(p.duel); if (d && d.st === 'ask' && d.a === p.id) finish(r, d, null, 'cancelled'); return { duel: view(r, p) }; },
  decline(b, r, p) { const d = p.duel && r.duels.get(p.duel); if (d && d.st === 'ask' && d.b === p.id) finish(r, d, null, 'declined'); return { duel: view(r, p) }; },
  accept(b, r, p) {
    const d = p.duel && r.duels.get(p.duel);
    if (!d || d.st !== 'ask' || d.b !== p.id) return [409, { error: 'That challenge is over.' }];
    const A = r.players.get(d.a);
    if (!A || !online(A)) { finish(r, d, null, 'offline'); return [409, { error: 'They left.' }]; }
    if (banOf(A) < d.w) { finish(r, d, null, 'broke'); return [409, { error: `${d.an} can't cover the wager any more.` }]; }
    const ids = topicsFor(r, (r.packIds || [])), tp = ids[crypto.randomInt(ids.length)];
    let pr;
    try { pr = gen().make(tp, TIER, crypto.randomInt(2 ** 31)); } catch (e) { console.error('duel problem', e); finish(r, d, null, 'error'); return [500, { error: 'Could not build a problem.' }]; }
    d.prob = { q: pr.q, f: pr.f || '', ch: pr.ch || null, u: pr.u || '', tp: pr.tp, t: pr.t };
    d.key = { a: pr.a, ch: pr.ch ? pr.ch.length : 0, round: !!pr.round, exact: !!pr.exact }; d.ansStr = pr.ans;
    d.st = 'on'; d.start = t(); d.exp = t() + DUEL_MS;
    owe(A, -d.w, 0, `Wagered ${d.w} bananas on a duel with ${d.bn}`); // escrow
    return { duel: view(r, p) };
  },
  answer(b, r, p) {
    const d = p.duel && r.duels.get(p.duel);
    if (!d || d.st !== 'on') return { duel: d ? view(r, p) : null, over: true };
    const me = d.a === p.id ? 'a' : 'b', op = me === 'a' ? 'b' : 'a';
    if (d.wrong[me]) return [409, { error: 'You already answered.' }];
    const c = check(d.key, b.ans);
    if (c.nudge) return { nudge: c.nudge, duel: view(r, p) };
    if (c.ok) finish(r, d, me, 'right');
    else { d.wrong[me] = 1; if (d.wrong[op]) finish(r, d, null, 'both wrong'); }
    return { ok: !!c.ok, duel: view(r, p) };
  },
};

// POST /api/duel {code, id, token, act, ...}
function api(b, r) {
  const p = r.players.get(String(b.id));
  if (!p || p.token !== b.token) return [403, { error: 'unknown player' }];
  tick(r); p.seen = r.touched = t();
  const f = Object.hasOwn(routes, b.act) && routes[b.act];
  if (!f) return [400, { error: 'unknown duel action' }];
  return f(b, r, p);
}
// on sync: drop ledger entries the phone has applied, hand over the rest and the current duel
function forSync(r, p, ack) {
  tick(r);
  if (Number.isInteger(ack) && p.led) p.led = p.led.filter(e => e.n > ack);
  return { duel: view(r, p), led: p.led && p.led.length ? p.led : undefined };
}
// for the teacher's board
function forHost(r) {
  tick(r);
  const live = [...r.duels.values()].filter(d => d.st !== 'done').map(d => ({ n: d.n, a: d.a, b: d.b, an: d.an, bn: d.bn, w: d.w, st: d.st, left: Math.max(0, d.exp - t()), wrong: d.wrong, tp: d.prob ? d.prob.tp.n : null, ...(PEEK && d.key ? { key: d.key } : {}) }));
  return { live, done: r.dhist };
}

module.exports = { api, forSync, forHost, tick, wagerOf, check, gen, topicsFor, ASK_MS, DUEL_MS, CD_MS };
