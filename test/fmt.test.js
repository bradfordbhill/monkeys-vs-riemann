// Number display: checks fmt()/fmtD() from public/index.html across every notation, without a browser.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const h = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const lib = h.match(/<script>\/\*! break_eternity[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g, '');
const grab = re => { const m = h.match(re); assert.ok(m, 'missing ' + re); return m[0]; };
const F = new Function('window', 'S', lib + ';const Decimal=window.Decimal;' +
  [/const SUF=\[[^\n]*/, /const dec=x=>[^\n]*/, /function expStr[^\n]*/, /function fmtD[^\n]*/, /const saveD=[^\n]*/, /let exC=[^\n]*/, /const LIFT=[^\n]*/, /function fmt\(n\)[^\n]*/, /function fmtN\(n\)[^\n]*/].map(grab).join('\n') +
  ';return {fmt,saveD,loadD,big:dec,Decimal}')({}, { numf: 'short' });
const { fmt, big, saveD, loadD, Decimal } = F;

test('doubles keep the old suffix notation', () => {
  assert.equal(fmt(5), '5');
  assert.equal(fmt(1234), '1.23K');
  assert.equal(fmt(1.5e12), '1.50T');
  assert.equal(fmt(big(1.5e12)), '1.50T');
});
test('past 1e308: mantissa and exponent, then stacked exponents, then towers', () => {
  assert.equal(fmt(big('1e4521.5')), '3.16e4,521');
  assert.equal(fmt(big('ee45.08')), 'e1.20e45');
  assert.equal(fmt(big('eee12')), 'ee1.00e12');
  assert.equal(fmt(Decimal.tetrate(10, 7.38)), '10↑↑7.38');
  assert.equal(fmt(big('-1e400')), '−1.00e400');
});
test('in Era II amounts are shown raised to the Insight exponent', () => {
  const G = new Function('window', 'S', lib + ';const Decimal=window.Decimal;' +
    [/const SUF=\[[^\n]*/, /const dec=x=>[^\n]*/, /function expStr[^\n]*/, /function fmtD[^\n]*/, /let exC=[^\n]*/, /const LIFT=[^\n]*/, /function fmt\(n\)[^\n]*/, /function fmtN\(n\)[^\n]*/].map(grab).join('\n') +
    ';return fmt')({}, { numf: 'short', ex: 2 });
  assert.equal(G(1e100), '1.00e200');
  assert.equal(G(1e200), '1.00e400');
  assert.equal(G(1234), '1.23K'); // counts stay as they are
});
test('in Era III the exponent is a tower, 10↑↑H', () => {
  const G = new Function('window', 'S', lib + ';const Decimal=window.Decimal;' +
    [/const SUF=\[[^\n]*/, /const dec=x=>[^\n]*/, /function expStr[^\n]*/, /function fmtD[^\n]*/, /let exC=[^\n]*/, /const LIFT=[^\n]*/, /function fmt\(n\)[^\n]*/, /function fmtN\(n\)[^\n]*/].map(grab).join('\n') +
    ';return fmt')({}, { numf: 'short', ex: 420, tH: 4.53 });
  assert.match(G(1e255), /^10↑↑5\.5\d$/);
  assert.equal(G(250), '250');
});
test('saves round-trip, and bad values fall back', () => {
  assert.ok(loadD(saveD(big('ee45'))).eq(big('ee45')));
  assert.equal(loadD('garbage', 3).toNumber(), 3);
  assert.equal(loadD(null, 0).toNumber(), 0);
});
