// Class names: the server only accepts monkey first name + mathematician last name from names.js.
const test = require('node:test'), assert = require('node:assert');
const { FIRST, LAST, isName, freeName } = require('../names');

test('name lists are unique single words', () => {
  for (const L of [FIRST, LAST]) {
    assert.equal(new Set(L).size, L.length, 'no repeats');
    for (const n of L) assert.match(n, /^[A-Z][a-z]+$/, n);
  }
});
test("Bren's added monkey names are accepted", () => {
  for (const f of ['Kidney', 'Slurpee', 'Morbius', 'Winston', 'Tuberculosis', 'Door', 'Floor', 'Mongoose', 'Cappucino', 'Mocha',
    'Squidward', 'Bo', 'Quigley', 'Wrigley', 'Glorbatron', 'Darshan', 'Pappardelle', 'Fettucini', 'Linguini', 'Pepe']) {
    assert.ok(FIRST.includes(f), f); assert.ok(isName(f + ' Euler'), f + ' Euler');
  }
  assert.ok(!isName('Euler Kidney') && !isName('kidney Euler') && !isName('Kidney'), 'order, case and both parts matter');
  assert.ok(isName(freeName(new Set())));
});
