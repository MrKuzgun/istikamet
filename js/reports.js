// reports.js — haftalık ve aylık rapor. Her sayı gün kayıtlarından hesaplanır; yorum cümlesi üretilmez.
import { degisti, el } from './ui.js';
import { donemGecisi } from './motion.js';
import { gunEkle, tarihYaz, cubukGrafik } from './stats.js';
import { VAKITLER } from './faith.js';

const kok = document.getElementById('tab-rapor');
let durum = { kitaplar: [], gunler: new Map(), ayarlar: {}, bugun: '', gunPuani: () => ({ readPct: 0, faithPct: 0 }) };
let tur = 'hafta';   // 'hafta' | 'ay'
let kaydirma = 0;    // 0 = bu dönem, -1 = bir önceki …

/* ---------- Dönem hesabı ---------- */
function donem(kay) {
  const b = durum.bugun;
  if (tur === 'hafta') {
    const haftaGunu = (new Date(`${b}T00:00:00Z`).getUTCDay() + 6) % 7; // Pazartesi = 0
    const bas = gunEkle(b, -haftaGunu + kay * 7);
    return { bas, bit: gunEkle(bas, 6) };
  }
  const d = new Date(Date.UTC(Number(b.slice(0, 4)), Number(b.slice(5, 7)) - 1 + kay, 1));
  const bas = d.toISOString().slice(0, 10);
  const son = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  return { bas, bit: son };
}

function gunListesi(bas, bit) {
  const liste = [];
  for (let t = bas; t <= bit; t = gunEkle(t, 1)) liste.push(t);
  return liste;
}

/* ---------- Sayılar ---------- */
function hesapla(gunler) {
  const s = { sayfa: 0, vaktinde: 0, vakit: gunler.length * VAKITLER.length, kaza: 0, kuran: 0, zikir: 0, oruc: 0, ilim: 0, gun: gunler.length };
  gunler.forEach((t) => {
    const g = durum.gunler.get(t) || {};
    s.sayfa += g.reading?.total || 0;
    s.vaktinde += VAKITLER.filter(([k]) => g.prayers?.[k] === 'vaktinde').length;
    s.kaza += g.kazaPrayed || 0;
    s.kuran += g.quranPages || 0;
    s.zikir += Object.values(g.zikir || {}).reduce((a, b) => a + b, 0);
    s.oruc += g.fast ? 1 : 0;
    s.ilim += Object.values(g.ilim || {}).reduce((a, b) => a + b, 0);
  });
  s.ortSayfa = s.gun ? Math.round((s.sayfa / s.gun) * 10) / 10 : 0;
  s.vaktindeOran = s.vakit ? Math.round((s.vaktinde / s.vakit) * 100) : 0;
  return s;
}

function fark(simdi, once, birim = '') {
  if (simdi === once) return el('span', { class: 'delta', text: '= aynı' });
  const yon = simdi > once ? '↑' : '↓';
  const mutlak = Math.round(Math.abs(simdi - once) * 10) / 10;
  const yuzde = once > 0 ? ` (%${Math.round((Math.abs(simdi - once) / once) * 100)})` : '';
  return el('span', { class: `delta ${simdi > once ? 'delta--up' : 'delta--down'}`, text: `${yon} ${mutlak}${birim}${yuzde}`,
    'aria-label': `Önceki döneme göre ${simdi > once ? 'arttı' : 'azaldı'}: ${mutlak}${birim}${yuzde}` });
}

const satir = (etiket, deger, farkDugumu) => el('div', { class: 'stat' },
  el('span', { class: 'stat__label', text: etiket }),
  // Yalnızca sayı olan değerler sayarak gelir ("Pazartesi, 3 Kasım · %80" gibi metinler değil)
  el('strong', { class: 'stat__value', text: String(deger), dataset: /^%?\d+(\.\d+)?$/.test(String(deger)) ? { say: '' } : {} }),
  farkDugumu || el('span'));

/* ---------- Çizim ---------- */
export function raporCiz(yeniDurum) {
  durum = yeniDurum;
  if (!durum.bugun) return;
  const d = donem(kaydirma);
  const enEski = gunEkle(durum.bugun, -371);
  // Dönemin bugüne kadar geçen günleri (gelecek günler hesaba katılmaz)
  const gunler = gunListesi(d.bas, d.bit > durum.bugun ? durum.bugun : d.bit);
  const o = donem(kaydirma - 1);
  const gorunen = [...durum.gunler].filter(([t]) => t >= o.bas && t <= d.bit);
  if (!degisti('rapor', [durum.bugun, tur, kaydirma, durum.ayarlar, durum.kitaplar.map(({ updatedAt, createdAt, ...k }) => k),
    gorunen.map(([t, { updatedAt, ...g }]) => [t, g, durum.gunPuani(t)])])) return;
  // Adil karşılaştırma: önceki dönemin aynı sayıda günü
  const oncekiGunler = gunListesi(o.bas, o.bit).slice(0, gunler.length);
  const simdi = hesapla(gunler);
  const once = hesapla(oncekiGunler);
  const oncekiVar = o.bas >= enEski;
  const f = (a, b, birim) => (oncekiVar ? fark(a, b, birim) : null);

  const bitenler = durum.kitaplar.filter((k) => k.status === 'bitti' && k.finishedAt >= d.bas && k.finishedAt <= d.bit);
  const oncekiBiten = durum.kitaplar.filter((k) => k.status === 'bitti' && k.finishedAt >= o.bas && k.finishedAt <= o.bit).length;

  // En tutarlı ve en zayıf gün: okuma ve dini yüzdenin ortalamasına göre
  const puanlar = gunler.map((t) => { const p = durum.gunPuani(t); return { t, puan: Math.round((p.readPct + p.faithPct) / 2) }; });
  const kayitVar = puanlar.some((p) => p.puan > 0);
  const enIyi = puanlar.reduce((a, b) => (b.puan > a.puan ? b : a), puanlar[0]);
  const enZayif = puanlar.reduce((a, b) => (b.puan < a.puan ? b : a), puanlar[0]);
  const gunAdi = (p) => `${tarihYaz(p.t, { weekday: 'long', day: 'numeric', month: 'long' })} · %${p.puan}`;

  const etiket = tur === 'hafta'
    ? `${tarihYaz(d.bas, { day: 'numeric', month: 'short' })} – ${tarihYaz(d.bit, { day: 'numeric', month: 'short' })}`
    : tarihYaz(d.bas, { month: 'long', year: 'numeric' });

  kok.replaceChildren(
    el('article', { class: 'card' },
      el('div', { class: 'segment segment--two', role: 'radiogroup', 'aria-label': 'Rapor türü' },
        [['hafta', 'Haftalık'], ['ay', 'Aylık']].map(([kod, ad]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(kod === tur), text: ad,
          onclick: () => { tur = kod; kaydirma = 0; raporCiz(durum); donemGecisi(kok, 0); } }))),
      el('div', { class: 'row row--between' },
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Önceki dönem', text: '‹', disabled: donem(kaydirma - 1).bit < enEski,
          onclick: () => { kaydirma -= 1; raporCiz(durum); donemGecisi(kok, -1); } }),
        el('div', { class: 'day-nav' }, el('strong', { text: etiket }),
          el('span', { class: 'muted', text: kaydirma === 0 ? `${gunler.length} gün geçti` : `${gunler.length} gün` })),
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sonraki dönem', text: '›', disabled: kaydirma >= 0,
          onclick: () => { kaydirma += 1; raporCiz(durum); donemGecisi(kok, 1); } })),
      oncekiVar ? el('p', { class: 'muted', text: `Oklar önceki ${tur === 'hafta' ? 'haftanın' : 'ayın'} ilk ${gunler.length} gününe göredir.` }) : null),

    el('article', { class: 'card' },
      el('h2', { text: 'Okuma' }),
      satir('Toplam sayfa', simdi.sayfa, f(simdi.sayfa, once.sayfa)),
      satir('Günlük ortalama', simdi.ortSayfa, f(simdi.ortSayfa, once.ortSayfa)),
      satir('Biten kitap', bitenler.length, oncekiVar ? fark(bitenler.length, oncekiBiten) : null),
      bitenler.length ? el('p', { class: 'muted', text: bitenler.map((k) => k.title).join(', ') }) : null,
      cubukGrafik({ veri: gunler.map((t) => ({ tarih: t, deger: durum.gunler.get(t)?.reading?.total || 0 })),
        hedef: durum.ayarlar.goals?.dailyPages || 20, renk: 'blue', birim: 'sayfa' })),

    el('article', { class: 'card' },
      el('h2', { text: 'Dini gelişim' }),
      satir('Vaktinde namaz', `%${simdi.vaktindeOran}`, f(simdi.vaktindeOran, once.vaktindeOran, ' puan')),
      el('p', { class: 'muted', text: `${simdi.vaktinde} / ${simdi.vakit} vakit` }),
      satir('Kılınan kaza', simdi.kaza, f(simdi.kaza, once.kaza)),
      satir('Kur\'an sayfası', simdi.kuran, f(simdi.kuran, once.kuran)),
      satir('Zikir toplamı', simdi.zikir, f(simdi.zikir, once.zikir)),
      satir('Tutulan oruç', simdi.oruc, f(simdi.oruc, once.oruc)),
      satir('İlim dakikası', simdi.ilim, f(simdi.ilim, once.ilim)),
      cubukGrafik({ veri: gunler.map((t) => ({ tarih: t, deger: durum.gunPuani(t).faithPct })), hedef: durum.ayarlar.goals?.streakFaithPct ?? 80, renk: 'green', birim: '(dini yüzde)', sadeceOrtalama: true })),

    el('article', { class: 'card' },
      el('h2', { text: 'Günler' }),
      kayitVar
        ? [satir('En tutarlı gün', gunAdi(enIyi)), satir('En zayıf gün', gunAdi(enZayif))]
        : el('p', { class: 'muted', text: 'Bu dönemde kayıt yok.' })));
}
