// daily.js — günlük kart, Bu hafta ve Yaklaşan kartları, madde ayarları. Hesaplar daily-calc.js'te, yazmalar db.js'te.
import { gunGuncelle, ayarKaydet, alanSil, bugun, diziyeEkle, dizidenCikar } from './db.js';
import { degisti, el, svgEl, bildir, pencereAc, onayIste, konfeti, sayiAnimasyonu } from './ui.js';
import {
  HAREKET, bolmeleriOynat, donemGecisi, duzeniOynat, duzeniYakala, goruneneBagla, gunuKutla, nefes, patlat, tikiOynat,
} from './motion.js';
import { gunEkle, haftaBasi, haftaGunu, tarihGecerli } from './date.js';
import {
  aktifMaddeler, degerlendirmePazari, gunTamam, maddeDurumu, oncelikPazari, sayiOku, siradaki, temelTamam, yaklasanlar,
} from './daily-calc.js';
import { tarihYaz } from './stats.js';
import { diniOranlar, diniYuzde, isaretListesi, HEDEF_MADDELERI } from './faith.js';
import { hizliSayfa } from './books.js';

const $ = (id) => document.getElementById(id);
const canliCizimler = new Set(); // açık pencerelerin yeniden çizim işlevleri
const EN_COK_MADDE = 5;
const CIFT_DOKUNMA_MS = 400; // sıradaki madde değişince yanlışlıkla ikinci dokunuş yeni maddeyi işaretlemesin
const TURLER = [['elle', 'Kendim işaretlerim'], ['din', 'Din (kendiliğinden)'], ['kitap', 'Kitap (kendiliğinden)'], ['beden', 'Beden'], ['is', 'Günün işi']];
const KENDILIGINDEN = ['din', 'kitap'];
const KARTLAR = ['gunluk-kart', 'hafta-kart', 'yaklasan-kart', 'ayar-gunluk']; // bu dosyanın yeniden çizdiği kartlar
const EN_COK_ONCELIK = 3;
const KISA_METIN = 80; // öncelik ve yaklaşan tarih metni

let durum = { gunler: new Map(), ayarlar: {}, bugun: '' };
let sonBugun = '';
let gorunenGun = '';       // günlük kartta görünen gün (bugün ya da dün)
let ozet = null;           // son çizimin özeti; hareketler önceki ve yeni özetin farkından bulunur
let sonImza = '';          // son çizilen verinin imzası
let siradakiDegisti = -Infinity; // sıradaki, bu cihazdaki bir kayıtla en son ne zaman değişti

/* ---------- Durumlar ---------- */
const gun = (t) => durum.gunler.get(t) || {};
const tumMaddeler = () => durum.ayarlar.dailyItems || [];
const sayfaHedefi = () => durum.ayarlar.goals?.dailyPages || 20;
const diniEsik = () => durum.ayarlar.goals?.streakFaithPct ?? 80;

export function gunDurumlari({ gunler, ayarlar }, tarih) {
  const g = gunler.get(tarih) || {};
  const baglam = {
    dailyPages: ayarlar.goals?.dailyPages || 20,
    faithPct: diniYuzde(g, ayarlar),
    faithThreshold: ayarlar.goals?.streakFaithPct ?? 80,
    faithMinMet: temelTamam(diniOranlar(g, { ...ayarlar, faithGoalItems: ayarlar.faithMinItems || [] })),
  };
  const maddeler = aktifMaddeler(ayarlar.dailyItems || [], tarih);
  const durumlar = Object.fromEntries(maddeler.map((m) => [m.id, maddeDurumu(m, g, baglam)]));
  return { maddeler, durumlar, tamam: gunTamam(maddeler, durumlar) };
}

/* ---------- Kayıt ----------
   Kayıt önce db.js'e gider; ekran, veritabanından yanıt beklemeden aynı değişiklikle hemen çizilir.
   Böylece art arda hızlı dokunuşlar da son duruma göre çalışır. */
function gunYaz(t, parca, degistir) {
  gunGuncelle(t, parca);
  const g = structuredClone(gun(t));
  degistir(g);
  durum.gunler.set(t, g);
  hepsiniCiz(true);
}

// parca: db.js'e giden değer; yeni: ekranda hemen görünecek liste. Ekleme ve silme yalnızca o maddeyi yazar:
// bu cihazdaki liste eskiyse diğer cihazda girilen maddeler silinmez.
function maddeleriYaz(parca, maddeler) {
  ayarKaydet({ dailyItems: parca });
  durum.ayarlar = { ...durum.ayarlar, dailyItems: maddeler };
  hepsiniCiz(false);
}

// shortcut: düzenleme ve sıralama bütün listeyi yazar, iki çevrimiçi cihazda son kayıt kalır; sorun olursa transaction'a geç.
// Çevrimdışıyken liste eski olabileceği için ikisi de yapılmaz.
function listeYazilabilir() {
  if (navigator.onLine) return true;
  bildir('Düzenlemek ve sıralamak için internet gerekir');
  return false;
}

function isaretle(m, seviye, t) {
  const ayni = gun(t).daily?.[m.id] === seviye;
  gunYaz(t, { daily: { [m.id]: ayni ? alanSil() : seviye } }, (g) => {
    g.daily ||= {};
    if (ayni) delete g.daily[m.id]; else g.daily[m.id] = seviye;
  });
}

// Metin penceresi açıldığı günü (t) saklar; gece yarısından sonra da o güne yazar
function metinPenceresi(baslik, etiket, deger, yaz) {
  const kutu = el('input', { class: 'input', maxLength: 120, value: deger || '' });
  const p = pencereAc(baslik, el('form', { class: 'stack', onsubmit: (olay) => {
    olay.preventDefault();
    p.kapat();
    yaz(kutu.value.trim().slice(0, 120));
  } },
  el('label', { class: 'field' }, el('span', { text: etiket }), kutu),
  el('button', { class: 'btn btn--green', type: 'submit', text: 'Kaydet' })));
  kutu.focus();
}

function isPenceresi(m, t) {
  metinPenceresi('Günün işi', 'Tek bir iş yaz (boş bırakırsan silinir)', gun(t).job, (metin) => {
    if (metin) gunYaz(t, { job: metin }, (g) => { g.job = metin; });
    else {
      gunYaz(t, { job: alanSil(), daily: { [m.id]: alanSil() } }, (g) => {
        delete g.job;
        if (g.daily) delete g.daily[m.id];
      });
    }
  });
}

function agriPenceresi(t) {
  metinPenceresi('Ağrı notu', 'Kısa not (boş bırakırsan silinir)', gun(t).pain, (metin) => {
    gunYaz(t, { pain: metin || alanSil() }, (g) => { if (metin) g.pain = metin; else delete g.pain; });
  });
}

/* ---------- Günlük kart ---------- */
const nefesDugumu = el('span', { class: 'nefes', 'aria-hidden': 'true' }); // tek düğüm taşınır: çizimde baştan başlamaz

function dugme(sinif, metin, tikla, odak, ek = {}) {
  return el('button', { class: sinif, type: 'button', text: metin, onclick: tikla, dataset: { odak }, ...ek });
}

function isaret(m, seviye) {
  return el('span', { class: 'isaret', 'aria-hidden': 'true', dataset: { isaret: m.id, ...(seviye && { durum: seviye }) } },
    el('span', { class: 'isaret__dolgu' }),
    svgEl('svg', { viewBox: '0 0 24 24' }, svgEl('path', { d: 'M5 12.5l4.5 4.5L19 7.5' })));
}

function baslikDugumu(m, seviye, buyuk = false) {
  return el('div', { class: 'baslik', dataset: { flipId: `baslik-${m.id}` } },
    isaret(m, seviye), el('strong', { class: buyuk ? 'baslik__buyuk' : null, text: m.name }));
}

function bolmeler(sayi, toplam, etiket) {
  return el('div', { class: 'bolmeler', role: 'progressbar', 'aria-label': etiket,
    'aria-valuemin': 0, 'aria-valuemax': toplam, 'aria-valuenow': sayi },
  Array.from({ length: toplam }, (_, i) => el('span', { class: `bolme ${i < sayi ? 'is-dolu' : ''}` },
    el('span', { class: 'bolme__dolgu' }), el('span', { class: 'bolme__isilti', 'aria-hidden': 'true' }))));
}

// "3 / 5" sayacı: eski sayıdan yenisine sayar
function sayac(eski, yeni) {
  const sayi = el('strong', { dataset: { deger: String(eski) } });
  sayiAnimasyonu(sayi, yeni, '', HAREKET.bolme.saymaSure * 1000);
  return sayi;
}

function seviyeDugmeleri(m, seviye, t, buyuk = false) {
  return [['min', 'En az', 'btn btn--ghost'], ['full', 'Tam', 'btn btn--green']].map(([kod, ad, sinif]) => dugme(
    buyuk ? sinif : 'secim', ad, (olay) => {
      // Dokunuşun kendi zamanına bakılır: yavaş telefonda geç işlenen ikinci dokunuş da yakalanır
      if (buyuk && olay.timeStamp - siradakiDegisti < CIFT_DOKUNMA_MS) return;
      isaretle(m, kod, t);
    }, `${m.id}-${kod}`, { 'aria-pressed': String(seviye === kod), 'aria-label': `${m.name}: ${ad}` }));
}

function bedenBolumu(t) {
  const g = gun(t);
  return [
    el('div', { class: 'chips' },
      dugme(`chip ${g.gym ? 'is-on' : ''}`, 'Salona gittim', () => {
        const acik = !gun(t).gym;
        gunYaz(t, { gym: acik || alanSil() }, (x) => { if (acik) x.gym = true; else delete x.gym; });
      }, 'salon', { 'aria-pressed': String(Boolean(g.gym)) }),
      dugme(`chip ${g.pain ? 'is-on' : ''}`, 'Ağrı', () => agriPenceresi(t), 'agri', { 'aria-label': g.pain ? 'Ağrı notunu düzenle' : 'Ağrı notu ekle' })),
    g.pain ? el('p', { class: 'madde__alt muted', text: g.pain }) : null,
  ];
}

const isMetni = (m, t) => el('div', { class: 'row row--between' },
  el('p', { class: 'madde__alt', text: gun(t).job }),
  dugme('link-btn', 'Düzenle', () => isPenceresi(m, t), `${m.id}-duzenle`, { 'aria-label': 'Günün işini düzenle' }));

function siradakiKarti(m, t) {
  const g = gun(t);
  const adim = (etiket, metin) => (metin ? el('p', {}, el('b', { text: `${etiket}: ` }), metin) : null);
  let adimlar = [adim('En az', m.min), adim('Tam', m.full)];
  let eylem = el('div', { class: 'ikili' }, seviyeDugmeleri(m, null, t, true));
  if (m.type === 'kitap') {
    adimlar = [adim('En az', '1 sayfa'), adim('Tam', `${sayfaHedefi()} sayfa`)];
    eylem = dugme('btn btn--blue', '+ Sayfa', hizliSayfa, `${m.id}-sayfa`);
  } else if (m.type === 'din') {
    adimlar = [adim('Tam', `dini hedef %${diniEsik()}`),
      el('p', { text: `Şu an %${diniYuzde(g, durum.ayarlar)}. Dini sekmesinden kendiliğinden gelir.` })];
    eylem = dugme('btn btn--green', 'Dini sekmesini aç', () => { location.hash = 'dini'; }, `${m.id}-dini`);
  } else if (m.type === 'is' && !g.job) {
    adimlar = [el('p', { text: 'Bugünün tek işi henüz yazılmadı.' })];
    eylem = dugme('btn btn--green', 'İşi yaz', () => isPenceresi(m, t), `${m.id}-yaz`);
  }
  return el('div', { class: 'siradaki', dataset: { madde: m.id } },
    nefesDugumu,
    el('span', { class: 'zemin' }),
    el('span', { class: 'plaka', dataset: { flipId: `plaka-${m.id}` } }),
    el('p', { class: 'siradaki__etiket', text: 'Sıradaki' }),
    baslikDugumu(m, null, true),
    m.type === 'is' && g.job ? isMetni(m, t) : null,
    el('div', { class: 'siradaki__adimlar' }, adimlar),
    eylem,
    m.type === 'beden' ? bedenBolumu(t) : null);
}

function maddeSatiri(m, seviye, t) {
  const g = gun(t);
  let sag;
  if (KENDILIGINDEN.includes(m.type)) {
    const ilerleme = m.type === 'kitap' ? `${g.reading?.total || 0}/${sayfaHedefi()} sayfa` : `%${diniYuzde(g, durum.ayarlar)}`;
    sag = el('span', { class: 'madde__durum', text: [{ min: 'en az', full: 'tam' }[seviye], ilerleme].filter(Boolean).join(' · ') });
  } else if (m.type === 'is' && !g.job) {
    sag = dugme('secim', 'İşi yaz', () => isPenceresi(m, t), `${m.id}-yaz`);
  } else {
    sag = seviyeDugmeleri(m, seviye, t);
  }
  return el('li', { class: `madde ${seviye ? 'is-tamam' : ''}`, dataset: { madde: m.id, flipId: `satir-${m.id}` } },
    el('span', { class: 'plaka', dataset: { flipId: `plaka-${m.id}` } }),
    el('div', { class: 'madde__ust' }, baslikDugumu(m, seviye), el('div', { class: 'madde__sag' }, sag)),
    m.type === 'is' && g.job ? isMetni(m, t) : null,
    m.type === 'beden' ? bedenBolumu(t) : null);
}

function gunlukYaz(once) {
  const kart = $('gunluk-kart');
  const odak = kart.contains(document.activeElement) ? document.activeElement.dataset.odak : null;
  const bugunMu = gorunenGun === durum.bugun;
  const { maddeler, durumlar, sayi, tamam } = ozet;
  kart.hidden = false;

  if (!tumMaddeler().length) {
    kart.replaceChildren(el('h2', { text: 'Bugün' }),
      el('p', { class: 'muted', text: 'Her gün takip edeceğin en fazla 5 maddeyi seç.' }),
      dugme('btn btn--green btn--block', 'Maddelerini ekle', ayarlaraGit, 'maddelerini-ekle'));
    return;
  }

  const sonraki = bugunMu ? maddeler.find((m) => m.id === ozet.siradaki) : null;
  nefesDugumu.remove();
  kart.replaceChildren(...[
    el('div', { class: 'row row--between gunluk__ust' },
      el('h2', { text: bugunMu ? 'Bugün' : 'Dün' }),
      el('div', { class: 'row' },
        dugme('btn btn--ghost btn--small', bugunMu ? 'Dün' : 'Bugüne dön', gunuDegistir, 'gun-degistir'),
        el('p', { class: 'big-num' }, sayac(once?.gun === gorunenGun ? once.sayi : sayi, sayi), ` / ${maddeler.length}`))),
    bolmeler(sayi, maddeler.length, 'Tamamlanan maddeler'),
    sonraki && siradakiKarti(sonraki, gorunenGun),
    bugunMu && tamam && el('div', { class: 'tamam' },
      el('strong', { class: 'tamam__yazi', text: 'Bugün tamam' }),
      el('p', { text: 'Bütün maddeler işaretlendi.' })),
    !bugunMu && el('p', { class: 'muted', text: maddeler.length
      ? 'Dünün elle girilen maddelerini düzeltebilirsin.' : 'Dün listende madde yoktu.' }),
    el('ul', { class: 'maddeler' }, maddeler.filter((m) => m !== sonraki).map((m) => maddeSatiri(m, durumlar[m.id], gorunenGun))),
  ].filter(Boolean));
  if (odak) [...kart.querySelectorAll('[data-odak]')].find((d) => d.dataset.odak === odak)?.focus({ preventScroll: true });
}

function gunuDegistir() {
  gorunenGun = gorunenGun === durum.bugun ? gunEkle(durum.bugun, -1) : durum.bugun;
  hepsiniCiz(false);
  donemGecisi($('gunluk-kart'), gorunenGun === durum.bugun ? 1 : -1);
}

function ayarlaraGit() {
  window.addEventListener('hashchange', () => $('ayar-gunluk').scrollIntoView({ block: 'start' }), { once: true });
  location.hash = 'ayarlar';
}

/* ---------- Bu hafta ---------- */
// Pazartesi–Pazar, gelecek günler hariç
function haftaOzeti(pazar) {
  const bas = gunEkle(pazar, -6);
  const gunler = Array.from({ length: 7 }, (_, i) => gunEkle(bas, i)).filter((t) => t <= durum.bugun);
  return {
    salon: gunler.filter((t) => gun(t).gym).length,
    tamam: gunler.filter((t) => gunDurumlari(durum, t).tamam).length,
  };
}

const bedenMaddesi = () => tumMaddeler().find((m) => m.type === 'beden');

function haftaYaz(once) {
  const kart = $('hafta-kart');
  const odak = kart.contains(document.activeElement);
  const beden = bedenMaddesi();
  const oncelikler = gun(oncelikPazari(durum.bugun)).weekReview?.priorities || [];
  const pazarMi = haftaGunu(durum.bugun) === 6;
  const { salon } = ozet;
  kart.hidden = false;
  kart.replaceChildren(...[
    el('h2', { text: 'Bu hafta' }),
    oncelikler.length
      ? el('ul', { class: 'oncelikler' }, oncelikler.map((metin) => el('li', { text: metin })))
      : el('p', { class: 'muted', text: 'Bu hafta için öncelik yazılmadı.' }),
    beden && el('div', { class: 'row row--between' },
      el('span', { text: 'Salon' }),
      el('p', { class: 'big-num' }, sayac(once?.bugun === ozet.bugun ? once.salon : salon, salon), ` / ${beden.weeklyTarget}`)),
    beden && bolmeler(Math.min(salon, beden.weeklyTarget), beden.weeklyTarget, 'Bu haftaki salon sayısı'),
    dugme(`btn btn--block ${pazarMi ? 'btn--green' : 'btn--ghost'}`, 'Haftayı değerlendir', degerlendirmePenceresi, 'degerlendir'),
  ].filter(Boolean));
  if (odak) kart.querySelector('[data-odak="degerlendir"]').focus({ preventScroll: true });
}

// Pencere, açıldığı andaki haftanın Pazar gününü saklar ve ona yazar
function degerlendirmePenceresi() {
  const pazar = degerlendirmePazari(durum.bugun);
  const eski = gun(pazar).weekReview || {};
  const beden = bedenMaddesi();
  const { salon, tamam } = haftaOzeti(pazar);
  const kisa = (t) => tarihYaz(t, { day: 'numeric', month: 'short' });
  const girdi = (name, deger, ek = {}) => el('input', { class: 'input', name, value: deger, ...ek });
  const sayi = (deger) => (deger == null ? '' : String(deger).replace('.', ','));
  const alan = (etiket, kutu) => el('label', { class: 'field' }, el('span', { text: etiket }), kutu);
  const satir = (etiket, deger) => el('div', { class: 'stat' }, el('span', { class: 'stat__label', text: etiket }), el('strong', { class: 'stat__value', text: deger }));
  const yayin = girdi('yayin', sayi(eski.published), { inputMode: 'numeric' });
  const kilo = girdi('kilo', sayi(eski.weightKg), { inputMode: 'decimal' });
  const bel = girdi('bel', sayi(eski.waistCm), { inputMode: 'decimal' });
  const oncelikler = Array.from({ length: EN_COK_ONCELIK }, (_, i) => girdi(`oncelik${i + 1}`, eski.priorities?.[i] || '', { maxLength: KISA_METIN }));

  const p = pencereAc('Haftayı değerlendir', el('form', { class: 'stack', onsubmit: (olay) => {
    olay.preventDefault();
    const sayilar = {
      published: sayiOku(yayin.value, { tam: true, sifirOlur: true }),
      weightKg: sayiOku(kilo.value),
      waistCm: sayiOku(bel.value),
    };
    if (Object.values(sayilar).some(Number.isNaN)) { bildir('Sayıları kontrol et (ör. 2 ya da 80,5)'); return; }
    const liste = oncelikler.map((k) => k.value.trim().slice(0, KISA_METIN)).filter(Boolean);
    const yeni = { ...sayilar, priorities: liste.length ? liste : null };
    p.kapat();
    gunYaz(pazar, { weekReview: Object.fromEntries(Object.entries(yeni).map(([k, v]) => [k, v ?? alanSil()])) }, (g) => {
      g.weekReview = Object.fromEntries(Object.entries({ ...g.weekReview, ...yeni }).filter(([, v]) => v != null));
    });
    bildir('Değerlendirme kaydedildi');
  } },
  el('p', { class: 'muted', text: `${kisa(gunEkle(pazar, -6))} – ${kisa(pazar)} · Bütün alanlar isteğe bağlı` }),
  beden && satir('Salon', `${salon} / ${beden.weeklyTarget}`),
  satir('Tamamlanan gün', `${tamam} / 7`),
  alan('Yayınlanan iş sayısı', yayin), alan('Kilo (kg)', kilo), alan('Bel ölçüsü (cm)', bel),
  oncelikler.map((kutu, i) => alan(`Gelecek haftanın ${i + 1}. önceliği`, kutu)),
  el('button', { class: 'btn btn--green', type: 'submit', text: 'Kaydet' })));
}

/* ---------- Yaklaşan ---------- */
const tumTarihler = () => durum.ayarlar.upcoming || [];

// parca: db.js'e giden ekleme ya da çıkarma işlemi; yeni: ekranda hemen görünecek liste
function tarihleriYaz(parca, yeni) {
  ayarKaydet({ upcoming: parca });
  durum.ayarlar = { ...durum.ayarlar, upcoming: yeni };
  hepsiniCiz(false);
}

function tarihSatiri(k, sag = null) {
  return el('div', { class: 'row list-item tarih', dataset: { flipId: `tarih-${k.id}` } },
    el('strong', { class: 'tarih__gun', text: tarihYaz(k.date, { day: 'numeric', month: 'short' }) }),
    el('span', { class: 'list-item__text', text: k.text }), sag);
}

function yaklasanYaz() {
  if (!degisti('yaklasan', [durum.bugun, tumTarihler()])) return;
  const kart = $('yaklasan-kart');
  const odak = kart.contains(document.activeElement);
  const yakin = yaklasanlar(tumTarihler(), durum.bugun);
  kart.hidden = false;
  kart.replaceChildren(
    el('div', { class: 'row row--between' }, el('h2', { text: 'Yaklaşan' }),
      dugme('btn btn--ghost btn--small', '+ Ekle', tarihPenceresi, 'tarih-ekle', { 'aria-label': 'Yaklaşan tarih ekle' })),
    yakin.length
      ? el('div', { class: 'tarihler' }, yakin.map((k) => tarihSatiri(k)))
      : el('p', { class: 'muted', text: 'Sınav, ödeme ya da teslim tarihlerini buraya ekle.' }));
  if (odak) kart.querySelector('[data-odak="tarih-ekle"]').focus({ preventScroll: true });
}

function tarihPenceresi() {
  const tarih = el('input', { class: 'input', name: 'tarih', type: 'date', min: durum.bugun });
  const metin = el('input', { class: 'input', name: 'metin', maxLength: KISA_METIN });
  const p = pencereAc('Tarih ekle', el('form', { class: 'stack', noValidate: true, onsubmit: (olay) => {
    olay.preventDefault();
    const text = metin.value.trim().slice(0, KISA_METIN);
    if (!tarihGecerli(tarih.value) || tarih.value < bugun()) { bildir('Bugün ya da sonrası için geçerli bir tarih seç'); return; }
    if (!text) { bildir('Kısa bir açıklama yaz'); return; }
    const kayit = { id: crypto.randomUUID(), date: tarih.value, text };
    p.kapat();
    tarihleriYaz(diziyeEkle(kayit), [...tumTarihler(), kayit]);
  } },
  el('label', { class: 'field' }, el('span', { text: 'Tarih' }), tarih),
  el('label', { class: 'field' }, el('span', { text: 'Ne var?' }), metin),
  el('button', { class: 'btn btn--green', type: 'submit', text: 'Ekle' })));
  tarih.focus();
}

// Bütün kayıtlar (geçmiştekiler de) buradan silinebilir
function tarihleriAc() {
  const govde = el('div', { class: 'stack' });
  const yaz = () => {
    const liste = [...tumTarihler()].sort((a, b) => a.date.localeCompare(b.date));
    const duzen = govde.isConnected ? duzeniYakala(govde) : null;
    govde.replaceChildren(...(liste.length
      ? liste.map((k) => tarihSatiri(k, dugme('link-btn link-btn--danger', 'Sil', async () => {
        if (!(await onayIste(`"${k.text}" silinsin mi?`, 'Sil', true))) return;
        tarihleriYaz(dizidenCikar(k), tumTarihler().filter((x) => x.id !== k.id));
      }, `tarih-sil-${k.id}`, { 'aria-label': `${k.text}: sil` })))
      : [el('p', { class: 'muted', text: 'Kayıtlı tarih yok.' })]));
    duzeniOynat(duzen, govde);
  };
  yaz();
  const p = pencereAc('Yaklaşan tarihler', govde);
  canliCizimler.add(yaz);
  p.pencere.addEventListener('close', () => canliCizimler.delete(yaz));
}

/* ---------- Ayarlar: günlük maddeler ---------- */
function tasi(id, yon) {
  if (!listeYazilabilir()) return;
  const liste = [...tumMaddeler()];
  const i = liste.findIndex((m) => m.id === id);
  if (i < 0 || !liste[i + yon]) return;
  [liste[i], liste[i + yon]] = [liste[i + yon], liste[i]];
  maddeleriYaz(liste, liste);
}

async function maddeSil(m) {
  if (!(await onayIste(`"${m.name}" silinsin mi? Geçmiş günlerdeki kayıtlar silinmez.`, 'Sil', true))) return;
  maddeleriYaz(dizidenCikar(m), tumMaddeler().filter((x) => x.id !== m.id));
}

// madde verilmezse yeni madde ekler; var olan maddenin türü değişmez
function maddePenceresi(madde) {
  if (madde && !listeYazilabilir()) return;
  const bosTurler = TURLER.filter(([kod]) => kod === 'elle' || !tumMaddeler().some((m) => m.type === kod));
  const alan = (etiket, girdi) => el('label', { class: 'field' }, el('span', { text: etiket }), girdi);
  const tur = madde ? null : el('select', { class: 'input', name: 'tur' }, bosTurler.map(([kod, ad]) => el('option', { value: kod, text: ad })));
  const ad = el('input', { class: 'input', name: 'ad', maxLength: 40, value: madde?.name || '' });
  const enAz = el('input', { class: 'input', name: 'enaz', maxLength: 120, value: madde?.min || '' });
  const tam = el('input', { class: 'input', name: 'tam', maxLength: 120, value: madde?.full || '' });
  const hedef = el('input', { class: 'input', name: 'hedef', inputMode: 'numeric', value: String(madde?.weeklyTarget ?? '') });
  const seciliTur = () => madde?.type || tur.value;
  const adimlar = [alan('En az (kötü günde yeten)', enAz), alan('Tam (normal gün)', tam)];
  const hedefAlani = alan('Haftalık salon hedefi (1–7)', hedef);
  const bilgi = el('p', { class: 'muted', text: 'Bu madde kayıtlarından kendiliğinden işaretlenir.' });
  const alanlariGoster = () => {
    const kendiliginden = KENDILIGINDEN.includes(seciliTur());
    adimlar.forEach((a) => { a.hidden = kendiliginden; });
    bilgi.hidden = !kendiliginden;
    hedefAlani.hidden = seciliTur() !== 'beden';
  };
  tur?.addEventListener('change', alanlariGoster);
  alanlariGoster();

  const p = pencereAc(madde ? 'Maddeyi düzenle' : 'Madde ekle', el('form', { class: 'stack', onsubmit: (olay) => {
    olay.preventDefault();
    const type = seciliTur();
    const name = ad.value.trim().slice(0, 40);
    if (!name) { bildir('Maddenin adını yaz'); return; }
    const kendiliginden = KENDILIGINDEN.includes(type);
    const yeni = { name, min: kendiliginden ? '' : enAz.value.trim().slice(0, 120), full: kendiliginden ? '' : tam.value.trim().slice(0, 120) };
    if (type === 'beden') {
      yeni.weeklyTarget = sayiOku(hedef.value, { tam: true });
      if (!(yeni.weeklyTarget >= 1 && yeni.weeklyTarget <= 7)) { bildir('Haftalık hedef 1–7 arası tam sayı olmalı'); return; }
    }
    const liste = tumMaddeler(); // pencere açıkken liste başka cihazda değişmiş olabilir
    if (madde) {
      if (!liste.some((m) => m.id === madde.id)) { bildir('Bu madde silinmiş'); p.kapat(); return; }
      if (!listeYazilabilir()) return;
      const duzenlenen = liste.map((m) => (m.id === madde.id ? { ...m, ...yeni } : m));
      maddeleriYaz(duzenlenen, duzenlenen);
    } else {
      if (liste.length >= EN_COK_MADDE) { bildir(`En fazla ${EN_COK_MADDE} madde ekleyebilirsin`); return; }
      if (type !== 'elle' && liste.some((m) => m.type === type)) { bildir('Bu türden bir madde zaten var'); return; }
      const eklenen = { id: crypto.randomUUID(), type, ...yeni, start: bugun() };
      maddeleriYaz(diziyeEkle(eklenen), [...liste, eklenen]);
    }
    p.kapat();
  } },
  tur && alan('Tür', tur), alan('Ad', ad), adimlar, bilgi, hedefAlani,
  el('button', { class: 'btn btn--green', type: 'submit', text: 'Kaydet' })));
  ad.focus();
}

function ayarlariYaz() {
  if (!degisti('ayar-gunluk', [tumMaddeler(), durum.ayarlar.faithMinItems])) return;
  const kok = $('ayar-gunluk');
  const odak = kok.contains(document.activeElement) ? document.activeElement.dataset.odak : null;
  const maddeler = tumMaddeler();
  const dolu = maddeler.length >= EN_COK_MADDE;
  const temel = durum.ayarlar.faithMinItems || [];
  kok.replaceChildren(...[
    el('h2', { text: 'Günlük maddeler' }),
    el('div', { class: 'stack' }, maddeler.map((m, i) => el('div', { class: 'list-item sirala', dataset: { flipId: `ayar-${m.id}` } },
      el('div', { class: 'list-item__text' }, el('strong', { text: m.name }),
        el('p', { class: 'muted', text: TURLER.find(([kod]) => kod === m.type)?.[1] || '' })),
      el('div', { class: 'row' },
        dugme('icon-btn', '↑', () => tasi(m.id, -1), `yukari-${m.id}`, { 'aria-label': `${m.name}: yukarı taşı`, disabled: i === 0 }),
        dugme('icon-btn', '↓', () => tasi(m.id, 1), `asagi-${m.id}`, { 'aria-label': `${m.name}: aşağı taşı`, disabled: i === maddeler.length - 1 }),
        dugme('link-btn', 'Düzenle', () => maddePenceresi(m), `duzenle-${m.id}`, { 'aria-label': `${m.name}: düzenle` }),
        dugme('link-btn link-btn--danger', 'Sil', () => maddeSil(m), `sil-${m.id}`, { 'aria-label': `${m.name}: sil` }))))),
    dugme('btn btn--ghost btn--block', '+ Madde ekle', () => maddePenceresi(), 'madde-ekle', { id: 'madde-ekle', disabled: dolu }),
    dolu && el('p', { class: 'muted', text: `En fazla ${EN_COK_MADDE} madde olabilir. Yenisi için önce birini sil.` }),
    dugme('btn btn--ghost btn--block', 'Yaklaşan tarihler', tarihleriAc, 'yaklasan-duzenle'),
    ...(maddeler.some((m) => m.type === 'din') ? [
      el('h2', { text: 'Din maddesinin "en az" hâli' }),
      el('p', { class: 'muted', text: 'Seçtiklerinin hepsi tamamlanınca "en az" sayılır. Hiçbiri seçili değilse yalnızca "tam" olabilir.' }),
      isaretListesi(HEDEF_MADDELERI.map(([id, name]) => ({ id, name })), temel, (id, ac) => {
        ayarKaydet({ faithMinItems: ac ? diziyeEkle(id) : dizidenCikar(id) });
      }, '', 'temel'),
    ] : []),
  ].filter(Boolean));
  if (odak) [...kok.querySelectorAll('[data-odak]')].find((d) => d.dataset.odak === odak)?.focus({ preventScroll: true });
}

/* ---------- Çizim ---------- */
function ozetCikar() {
  const bugunku = gunDurumlari(durum, durum.bugun);
  const dun = gunEkle(durum.bugun, -1);
  const dunku = gunDurumlari(durum, dun);
  const { maddeler, durumlar } = gorunenGun === durum.bugun ? bugunku : dunku;
  return {
    bugun: durum.bugun, gun: gorunenGun, maddeler, durumlar,
    sayi: maddeler.filter((m) => durumlar[m.id]).length,
    tamam: bugunku.tamam,
    siradaki: siradaki(bugunku.maddeler, bugunku.durumlar, dunku.durumlar, dun)?.id ?? null,
    salon: haftaOzeti(gunEkle(haftaBasi(durum.bugun), 6)).salon,
  };
}

// Kartlarda görünen her şey. Aynıysa yeniden çizilmez: sunucu onayı ve puan kaydı gibi ek bildirimler süren hareketi kesmesin.
function imzaCikar() {
  const g = gun(gorunenGun);
  return JSON.stringify([ozet, g.daily, g.job, g.pain, g.gym, g.reading?.total, diniYuzde(g, durum.ayarlar), sayfaHedefi(), diniEsik(),
    tumMaddeler(), durum.ayarlar.faithMinItems, tumTarihler(), gun(oncelikPazari(durum.bugun)).weekReview?.priorities]);
}

// yerel: çizim bu cihazdaki bir gün kaydından mı geliyor
function hepsiniCiz(yerel) {
  const once = ozet;
  ozet = ozetCikar();
  const imza = imzaCikar();
  if (imza === sonImza) return;
  sonImza = imza;
  const ayniGun = once && once.bugun === ozet.bugun;
  if (yerel && ayniGun && once.siradaki !== ozet.siradaki) siradakiDegisti = performance.now();

  const bolum = [$('tab-bugun'), $('tab-ayarlar')].find((b) => !b.hidden);
  const ayniGorunum = ayniGun && once.gun === ozet.gun;
  const duzen = bolum && ayniGorunum ? duzeniYakala(bolum, KARTLAR.map($)) : null;
  gunlukYaz(once);
  haftaYaz(once);
  yaklasanYaz();
  ayarlariYaz();
  canliCizimler.forEach((f) => f());
  nefes(nefesDugumu.isConnected ? nefesDugumu : null);
  if (bolum) {
    duzeniOynat(duzen, bolum);
    if (bolum.id === 'tab-bugun' && ayniGorunum) degisimiOynat(once, yerel);
    if (bolum.id === 'tab-bugun' && ayniGun) bolmeleriOynat($('hafta-kart'), once.salon, ozet.salon);
    goruneneBagla(bolum);
  }
  if (!ozet.tamam) bekleyenKutlama = null;
  else if (yerel && ayniGun && !once.tamam && !kutlandiMi()) bekleyenKutlama = { konfeti: !document.querySelector('.confetti') };
  kutlamayiOyna();
}

// Yalnızca durumu değişen madde oynar; patlama yalnızca bu cihazda elle yapılan işarette
function degisimiOynat(once, yerel) {
  const kart = $('gunluk-kart');
  bolmeleriOynat(kart, once.sayi, ozet.sayi);
  ozet.maddeler.forEach((m) => {
    const seviye = ozet.durumlar[m.id];
    const eski = once.durumlar[m.id];
    if (eski === undefined || seviye === eski) return; // undefined: madde yeni eklendi
    const dugum = [...kart.querySelectorAll('[data-isaret]')].find((d) => d.dataset.isaret === m.id);
    if (seviye && yerel && !KENDILIGINDEN.includes(m.type)) patlat(dugum, seviye);
    tikiOynat(dugum, Boolean(seviye));
  });
}

/* ---------- Gün kutlaması ----------
   Yalnızca bu cihazdaki kayıt günü tamamlarsa ve günde bir kez. Bugün kartı görünmüyorsa (başka sekme, Dün,
   açık pencere) kart görününce oynar; böylece Dini sekmede yeni konfeti yağmaz. */
let bekleyenKutlama = null;
const kutlananlar = new Set(); // yerel depolama kapalıysa da aynı oturumda tekrarlanmasın
const kutlamaAnahtari = () => `gun-tamam-${durum.bugun}`;

function kutlandiMi() {
  if (kutlananlar.has(durum.bugun)) return true;
  try { return Boolean(localStorage.getItem(kutlamaAnahtari())); } catch { return false; }
}

export function kutlamayiOyna(gecikme = 0) {
  if (!bekleyenKutlama || $('tab-bugun').hidden || gorunenGun !== durum.bugun || document.querySelector('dialog[open]')) return;
  const konfetiOlsun = bekleyenKutlama.konfeti && !document.querySelector('.confetti'); // çakışmada tek konfeti
  bekleyenKutlama = null;
  kutlananlar.add(durum.bugun);
  try { localStorage.setItem(kutlamaAnahtari(), '1'); } catch { /* gizli sekmede kayıt yok */ }
  if (konfetiOlsun) konfeti(); // hareket azaltma açıksa kendisi oynamaz
  gunuKutla($('gunluk-kart'), gecikme);
}

// "close" olayı yukarı taşınmaz; pencere sayfadan kalktıktan sonra bekleyen kutlama oynar
document.addEventListener('close', () => setTimeout(kutlamayiOyna), true);

// Kartlar, aralarından biri büyüyüp küçülünce yeni yerine kayabilsin
['tab-bugun', 'tab-ayarlar'].forEach((ad) => [...$(ad).children].forEach((kart, i) => { kart.dataset.flipId = `${ad}-${i}`; }));

export function gunlukCiz(yeniDurum) {
  durum = yeniDurum;
  if (!durum.veriHazir) { // ayarlar ve günler birlikte gelmeden boş liste gösterilmez, karşılaştırma yapılmaz
    ozet = null;
    sonImza = '';
    bekleyenKutlama = null;
    return;
  }
  // İlk açılışta ve gece yarısı geçişinde bugüne dön (durum nesnesi hep aynı olduğu için son gün ayrıca tutulur)
  if (durum.bugun !== sonBugun) {
    sonBugun = durum.bugun;
    gorunenGun = durum.bugun;
    bekleyenKutlama = null;
  }
  hepsiniCiz(Boolean(durum.yerelGunDegisti));
}
