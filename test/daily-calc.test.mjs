import assert from 'node:assert/strict';
import { gunEkle, haftaBasi, tarihGecerli, gunDilimi } from '../js/date.js';
import * as h from '../js/daily-calc.js';

// Tarih: yıl geçişi, Pazar/Pazartesi, geçersiz gün, gece saatleri
assert.equal(gunEkle('2026-12-31', 1), '2027-01-01');
assert.equal(haftaBasi('2026-11-29'), '2026-11-23'); // Pazar
assert.equal(haftaBasi('2026-11-30'), '2026-11-30'); // Pazartesi
assert.equal(haftaBasi('2027-01-01'), '2026-12-28');
assert.equal(tarihGecerli('2026-02-30'), false);
assert.equal(tarihGecerli('2028-02-29'), true);
assert.deepEqual([0, 4, 5, 10, 11, 16, 17, 21, 22, 24].map(gunDilimi),
  ['gece', 'gece', 'sabah', 'sabah', 'gunduz', 'gunduz', 'aksam', 'aksam', 'gece', 'gece']);

// Madde durumu
const b = { dailyPages: 20, faithPct: 0, faithThreshold: 80, faithMinMet: false };
const kitap = { id: 'k', type: 'kitap' };
const kitapla = (total) => h.maddeDurumu(kitap, { reading: { total } }, b);
assert.deepEqual([-1, 0, 1, 19, 20].map(kitapla), [null, null, 'min', 'min', 'full']);
const din = { id: 'd', type: 'din' };
assert.equal(h.maddeDurumu(din, {}, { ...b, faithThreshold: 0 }), null);
assert.equal(h.maddeDurumu(din, {}, { ...b, faithPct: 79 }), null);
assert.equal(h.maddeDurumu(din, {}, { ...b, faithPct: 79, faithMinMet: true }), 'min');
assert.equal(h.maddeDurumu(din, {}, { ...b, faithPct: 80 }), 'full');
const is = { id: 'i', type: 'is' };
assert.equal(h.maddeDurumu(is, { daily: { i: 'full' }, job: '  ' }, b), null);
assert.equal(h.maddeDurumu(is, { daily: { i: 'full' }, job: 'Örnek iş' }, b), 'full');
assert.equal(h.maddeDurumu({ id: 'e', type: 'elle' }, { daily: { e: 'bozuk' } }, b), null);

// Dini temel: seçim yoksa ya da listesi boş olduğu için oran yoksa tamam sayılmaz
assert.equal(h.temelTamam({}), false);
assert.equal(h.temelTamam({ prayers: 0.8 }), false);
assert.equal(h.temelTamam({ prayers: 1, quran: 1 }), true);

// Sıradaki: dün kaçırılan önce gelir; dün listede olmayan madde kaçırılmış sayılmaz
const m = [{ id: 'a', start: '2026-11-01' }, { id: 'b', start: '2026-11-01' }, { id: 'c', start: '2026-11-29' }];
assert.equal(h.siradaki(m, {}, { a: 'min' }, '2026-11-28').id, 'b');
assert.equal(h.siradaki(m, { b: 'min' }, { a: 'min' }, '2026-11-28').id, 'a');
assert.equal(h.siradaki(m, { a: 'min', b: 'full', c: 'min' }, {}, '2026-11-28'), null);
assert.deepEqual(h.aktifMaddeler(m, '2026-11-28').map((x) => x.id), ['a', 'b']);

// Gün tamam: boş liste tamam değildir, silinen maddenin eski işareti sayılmaz
assert.equal(h.gunTamam([], {}), false);
assert.equal(h.gunTamam([m[0]], { silinen: 'full' }), false);
assert.equal(h.gunTamam([m[0]], { a: 'min', silinen: null }), true);

// Hafta ve yaklaşan
assert.equal(h.degerlendirmePazari('2026-11-29'), '2026-11-29');
assert.equal(h.degerlendirmePazari('2026-11-30'), '2026-11-29');
assert.equal(h.oncelikPazari('2026-11-29'), '2026-11-22');
assert.equal(h.oncelikPazari('2026-11-30'), '2026-11-29');
const y = ['2026-12-09', '2026-11-28', '2026-11-29', '2027-01-02', '2026-12-01'].map((date) => ({ date }));
assert.deepEqual(h.yaklasanlar(y, '2026-11-29').map((x) => x.date), ['2026-11-29', '2026-12-01', '2026-12-09']);

// Sayı girişi
assert.equal(h.sayiOku(''), null);
assert.equal(h.sayiOku('80,5'), 80.5);
assert.equal(h.sayiOku('0', { tam: true, sifirOlur: true }), 0);
for (const [metin, secenek] of [['0'], ['-1'], ['abc'], ['1,5', { tam: true }]]) assert.ok(Number.isNaN(h.sayiOku(metin, secenek)));
console.log('Tüm testler geçti');
