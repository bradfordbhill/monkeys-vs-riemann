// Class game names: a monkey first name plus a mathematician's surname, e.g. "Mango Noether".
// Students can't type a name, only roll one, so every name in a class is from these lists. Shared by
// server.js (which checks names and serves the lists at /api/names) and the join dialog.
'use strict';
const FIRST = ['Banjo', 'Bingo', 'Biscuit', 'Bo', 'Bongo', 'Bubbles', 'Cappucino', 'Cashew', 'Coco', 'Cocoa',
  'Darshan', 'Door', 'Fettucini', 'Fig', 'Floor', 'Ginger', 'Glorbatron', 'Jelly', 'Jojo', 'Kidney', 'Kiki',
  'Linguini', 'Mango', 'Maple', 'Mocha', 'Momo', 'Mongoose', 'Morbius', 'Muffin', 'Noodle', 'Nutmeg', 'Pappardelle',
  'Peanut', 'Pepe', 'Pepper', 'Pickles', 'Pip', 'Pippin', 'Pretzel', 'Quigley', 'Slurpee', 'Sprout', 'Squidward',
  'Taffy', 'Tango', 'Toffee', 'Tuberculosis', 'Waffles', 'Winston', 'Wrigley', 'Ziggy', 'Zuzu'];
const LAST = ['Agnesi', 'Archimedes', 'Aryabhata', 'Banneker', 'Bernoulli', 'Blackwell', 'Cantor', 'Cauchy', 'Conway', 'Descartes',
  'Erdos', 'Euclid', 'Euler', 'Fermat', 'Fibonacci', 'Galois', 'Gauss', 'Germain', 'Hilbert', 'Hypatia', 'Johnson', 'Khayyam',
  'Lagrange', 'Laplace', 'Leibniz', 'Lovelace', 'Mirzakhani', 'Napier', 'Nash', 'Newton', 'Noether', 'Pascal', 'Poincare',
  'Pythagoras', 'Ramanujan', 'Riemann', 'Somerville', 'Tao', 'Turing', 'Vaughan'];
const FS = new Set(FIRST), LS = new Set(LAST);
const isName = s => { const m = /^(\S+) (\S+)$/.exec(String(s || '')); return !!m && FS.has(m[1]) && LS.has(m[2]); };
const pick = a => a[Math.floor(Math.random() * a.length)];
// A random name nobody in `taken` (lower-cased names) has; null if the class has used them all.
function freeName(taken) {
  for (let i = 0; i < 200; i++) { const n = pick(FIRST) + ' ' + pick(LAST); if (!taken.has(n.toLowerCase())) return n; }
  for (const f of FIRST) for (const l of LAST) if (!taken.has((f + ' ' + l).toLowerCase())) return f + ' ' + l;
  return null;
}
module.exports = { FIRST, LAST, isName, freeName };
