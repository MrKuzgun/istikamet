// motion.js — GSAP'ın yüklenmesi ve bütün GSAP sahneleri.
// GSAP sayfa açıldıktan sonra arka planda gelir. Gelmezse ya da hareket azaltma açıksa buradaki işlevler
// hareket oynatmaz; sitenin bütün özellikleri onsuz da çalışır.
import { el } from './ui.js';

/* global gsap, Flip — yüklenince window üzerinden gelirler */

/* Kullanıcının önizlemede onayladığı değerler (29 Kasım 2026). Süreler saniye, mesafeler piksel. */
export const HAREKET = {
  // 1. Arka plan (sürekli): her ışığın bir yöne gidiş süresi, yolu (ekran %) ve saydamlığı
  arkaPlan: {
    sureler: [22, 27, 32], yatay: 22, dikey: 12, olcek: 1.18, ease: 'sine.inOut', tonGecisi: 1.6,
    tonlar: { // dilim: üç ışığın [renk, güç] değerleri
      sabah: [['--green', 0.42], ['--blue', 0.12], ['--green', 0.26]],
      gunduz: [['--green', 0.26], ['--blue', 0.30], ['--blue', 0.18]],
      aksam: [['--blue', 0.40], ['--green', 0.16], ['--blue-strong', 0.26]],
      gece: [['--blue-strong', 0.34], ['--blue-strong', 0.38], ['--blue-strong', 0.30]],
    },
  },
  // 2. Sekme geçişi ve menü işareti
  sekme: { sure: 0.45, kayma: 56, ease: 'power3.out' },
  menu: { sure: 0.4, ease: 'back.out(1.5)', esneme: 1.5, ziplama: 9, ziplamaEase: 'back.out(3.2)' },
  // 3. Kartlar: açılışta sırayla, aşağıdakiler ekrana gelince bir kez
  kart: { sure: 0.5, yukselme: 32, olcek: 0.97, sira: 0.07, enCokGecikme: 0.28, ease: 'power3.out' },
  // 4. Düğmeler (dokunma tepkisi: en çok 0,4)
  dugme: { olcek: 0.93, basSure: 0.1, basEase: 'power2.out', birakSure: 0.3, birakEase: 'back.out(3)', dalgaSure: 0.4, dalgaGuc: 0.3, dalgaEase: 'power2.out' },
  // 5. Sıradaki adım: nefes (sürekli) ve kart uçuşu (en çok 0,5)
  nefes: { sure: 2.2, enAz: 0.3, enCok: 0.95, olcek: 1.012, ease: 'sine.inOut' },
  ucus: { sure: 0.5, ease: 'power3.inOut', kavis: 16, egim: 1.6, yaziGecikme: 0.18, yaziSure: 0.14, icerikSure: 0.26, icerikGecikme: 0.16, icerikKayma: 10, icerikEase: 'power2.out' },
  // 6. Madde işareti (dokunma tepkisi: en çok 0,4) ve patlama (en çok 16 parçacık)
  tik: { sure: 0.4, ease: 'back.out(3.4)', donus: -40, geriAlSure: 0.3, geriAlEase: 'power1.out' },
  patlama: { sure: 0.4, yolEase: 'power3.out', sonmeEase: 'power2.in',
    min: { adet: 8, uzaklik: 36, boy: 6 }, full: { adet: 16, uzaklik: 78, boy: 10 } },
  // 7. 3/5 ilerlemesi (salon sayacı da bunu kullanır)
  bolme: { sure: 0.4, ease: 'back.out(2.6)', bosalSure: 0.3, bosalEase: 'power2.out', saymaSure: 0.4 },
  // 8. Gün tamam (bütünü en çok 3)
  kutlama: { parlamaSure: 0.55, parlamaSira: 0.12, parlamaEase: 'sine.inOut', ziplama: 7,
    yaziGecikme: 0.35, yaziSure: 0.6, yaziOlcek: 0.4, yaziEase: 'back.out(2.2)', sekmeBekleme: 0.3, konfetiAdet: 70, konfetiSure: 3 },
  // 9. Halkalar ve seri (halka dolumu mevcut 0,9 sn; sayma mevcut 0,7 sn)
  halka: { dalgaGecikme: 0.6, dalgaSure: 0.8, dalgaOlcek: 1.3, dalgaGuc: 0.85, ease: 'power2.out' },
  nokta: { sure: 0.4, sira: 0.06, gecikme: 0.15, ease: 'back.out(2.4)' },
  sayma: { sure: 0.7 },
  // 10. Yaklaşan listesi (eklenen kayar, silinen küçülür)
  liste: { ekleSure: 0.4, ekleKayma: 40, ekleEase: 'power3.out', silSure: 0.35, silOlcek: 0.6, silEase: 'power2.in' },
  // 11. Kitaplar
  cubuk: { sure: 0.6, gecikme: 0.12, ease: 'power3.out' },
  yuzen: { sure: 1, yukselme: 72, ease: 'power2.out', sonmeEase: 'power2.in' },
  // 12. Dini sekmede yeni sahne yok: yalnızca mevcut hareketler + ortak kart ve düğme hareketleri
  // 13. Raporlar
  grafik: { sure: 0.5, sira: 0.05, enCokGecikme: 0.45, ease: 'back.out(1.5)' },
  donem: { sure: 0.4, kayma: 48, ease: 'power3.out' },
  // 14. Ayarlar: madde sırası "ucus" süresi ve eğrisiyle kayar. Bugün ↔ Dün geçişi "donem" değerlerini kullanır.
};

// Sürüm değişirse adres ve doğrulama kodları burada, adresler ayrıca sw.js'te güncellenir.
const GSAP_DOSYALARI = [
  ['https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/gsap.min.js', 'sha384-3vCAhD+a3BOliP3QqjQINn6ZWiZxoqu0WFxX5ZQZgqekDZuSb1mJBrrLMmu94H8f'],
  ['https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/Flip.min.js', 'sha384-xR88kf2b8M3o5d6ggk7esxOrWIOpcbo46xvxry4lyanM4R2V7ZMwCgrEwNOfsQt0'],
];

const azalt = window.matchMedia('(prefers-reduced-motion: reduce)');
const genisEkran = window.matchMedia('(min-width: 900px)');
const kokHtml = document.documentElement;
let yuklendi = false;
let aktifBolum = null;

export function hazirMi() { return yuklendi && !azalt.matches; }

/* ---------- Yükleme ---------- */
let yuklemeBasladi = false;
async function yukle() {
  if (yuklemeBasladi || azalt.matches) return;
  yuklemeBasladi = true;
  try {
    for (const [adres, kod] of GSAP_DOSYALARI) {
      await new Promise((tamam, hata) => {
        document.head.append(el('script', { src: adres, integrity: kod, crossOrigin: 'anonymous', onload: tamam, onerror: hata }));
      });
    }
    gsap.registerPlugin(Flip);
    yuklendi = true;
    ayariUygula();
  } catch { /* GSAP gelmezse site CSS hareketleriyle ve bütün özellikleriyle çalışır */ }
}

// GSAP hazır olunca ya da cihazın hareket azaltma ayarı değişince çalışır
function ayariUygula() {
  if (hazirMi()) {
    kokHtml.dataset.gsap = 'hazir';
    document.querySelectorAll('.is-entering').forEach((d) => d.classList.remove('is-entering')); // CSS girişiyle çakışmasın
  } else {
    hareketiDurdur();
    delete kokHtml.dataset.gsap;
    yukle(); // ayar kapalı başlayıp sonra değiştiyse
  }
  surekliyiAyarla();
}

/* ---------- Temizlik ---------- */
// Yeniden çizimden önce: içerideki hareketleri son hâline getirip siler (birikme ve asılı stil olmaz)
export function temizle(kok) {
  if (!yuklendi) return;
  ucusuBitir();
  gsap.getTweensOf([...kok.querySelectorAll('*')].filter((d) => !d.matches('.nefes, .isik'))).forEach((t) => t.progress(1).kill());
}

function hareketiDurdur() {
  document.querySelectorAll('.is-entering').forEach((d) => d.classList.remove('is-entering'));
  document.querySelectorAll('.sus, .confetti, .ripple').forEach((d) => d.remove());
  if (!yuklendi) return;
  temizle(document.body);
  gsap.globalTimeline.getChildren().forEach((t) => t.kill());
  gsap.set([...document.querySelectorAll('.isik'), nefesDugumu].filter(Boolean), { clearProps: 'all' });
  isikHareketleri = [];
  nefesHareketi = null;
  oynayanCubuklar.clear();
}

/* ---------- Sürekli iki hareket: arka plan ışıkları ve sıradaki adımın nefesi ---------- */
let isikHareketleri = [];
let nefesDugumu = null;
let nefesHareketi = null;
function isiklariKur() {
  kokHtml.style.setProperty('--ton-gecisi', `${HAREKET.arkaPlan.tonGecisi}s`);
  document.body.prepend(el('div', { class: 'isiklar', 'aria-hidden': 'true' }, [0, 1, 2].map((i) => el('div', { class: 'isik' },
    Object.entries(HAREKET.arkaPlan.tonlar).map(([dilim, isiklar]) => el('i', {
      dataset: { dilim }, style: `--renk:var(${isiklar[i][0]});--guc:${isiklar[i][1]}` }))))));
}

// Sıradaki adım varken düğümü, yokken null alır
export function nefes(dugum) {
  if (nefesHareketi && dugum !== nefesDugumu) {
    nefesHareketi.kill();
    gsap.set(nefesDugumu, { clearProps: 'all' });
    nefesHareketi = null;
  }
  nefesDugumu = dugum;
  surekliyiAyarla();
}

// Sayfa gizliyken ikisi de, Bugün dışındaki sekmelerde nefes durur
function surekliyiAyarla() {
  if (!hazirMi()) return;
  const H = HAREKET.arkaPlan;
  if (!isikHareketleri.length) {
    isikHareketleri = [...document.querySelectorAll('.isik')].map((d, i) => gsap.fromTo(d, { x: 0, y: 0, scale: 1 }, {
      x: () => ((i % 2 ? -1 : 1) * innerWidth * H.yatay) / 100, y: () => (innerHeight * H.dikey) / 100,
      scale: H.olcek, duration: H.sureler[i], ease: H.ease, yoyo: true, repeat: -1 }));
  }
  isikHareketleri.forEach((t) => t.paused(document.hidden));
  if (!nefesDugumu) return;
  const N = HAREKET.nefes;
  nefesHareketi ||= gsap.fromTo(nefesDugumu, { opacity: N.enAz, scale: 1 },
    { opacity: N.enCok, scale: N.olcek, duration: N.sure, ease: N.ease, yoyo: true, repeat: -1 });
  nefesHareketi.paused(document.hidden || aktifBolum?.id !== 'tab-bugun');
}

/* ---------- Sekme geçişi ve menü işareti ---------- */
// yon: 1 sağdan, -1 soldan, 0 ilk açılış
export function sekmeGecisi(bolum, yon) {
  aktifBolum = bolum;
  if (hazirMi() && yon) {
    const S = HAREKET.sekme;
    gsap.fromTo(bolum, { x: yon * S.kayma }, { x: 0, duration: S.sure, ease: S.ease, clearProps: 'all', overwrite: true });
  }
  girisiOynat(bolum);
  surekliyiAyarla();
}

// Ekrandaki parçaları oynatır, aşağıdakileri gözlemciye bırakır
function girisiOynat(bolum, kartlar = true) {
  gorulen.clear();
  const ekranda = gorunenler(bolum).filter((d) => {
    const k = d.getBoundingClientRect();
    return k.top < innerHeight - altPay() && k.bottom > 0;
  });
  const kartListesi = ekranda.filter((d) => d.matches('.card'));
  ekranda.forEach((d) => {
    gorulen.add(d.dataset.gor);
    if (!kartlar && d.matches('.card')) return;
    const sira = kartListesi.indexOf(d.closest('.card'));
    belir(d, kartlar ? Math.min(sira * HAREKET.kart.sira, HAREKET.kart.enCokGecikme) : 0);
  });
  if (!kartlar) gorunenler(bolum).filter((d) => d.matches('.card')).forEach((d) => gorulen.add(d.dataset.gor));
  goruneneBagla(bolum);
}

// Seçili düğmenin simgesinin arkasına gider; yalnızca sekme değişince kayar
export function menuIsareti(dugme) {
  const menu = dugme.closest('.tabbar');
  const d = document.getElementById('menu-isareti');
  if (!menu.getClientRects().length) return; // giriş yapılmadan menü görünmez
  const oynat = hazirMi() && menu.dataset.secili && menu.dataset.secili !== dugme.dataset.tab;
  const eski = { x: d.offsetLeft + (oynat ? gsap.getProperty(d, 'x') : 0), y: d.offsetTop + (oynat ? gsap.getProperty(d, 'y') : 0) };
  if (yuklendi) { gsap.killTweensOf(d); gsap.set(d, { clearProps: 'transform' }); }
  const menuKutu = menu.getBoundingClientRect();
  const yazi = dugme.querySelector('span').getBoundingClientRect();
  const yeni = { x: Math.round(yazi.left + yazi.width / 2 - menuKutu.left - 28), y: Math.round(yazi.top - menuKutu.top - 31) };
  d.style.left = `${yeni.x}px`;
  d.style.top = `${yeni.y}px`;
  menu.dataset.secili = dugme.dataset.tab;
  if (!oynat) return;
  const H = HAREKET.menu;
  const simgeler = menu.querySelectorAll('button svg');
  gsap.killTweensOf(simgeler);
  gsap.set(simgeler, { clearProps: 'all' });
  gsap.fromTo(d, { x: eski.x - yeni.x, y: eski.y - yeni.y }, { x: 0, y: 0, duration: H.sure, ease: H.ease });
  gsap.fromTo(d, { scaleX: 1 }, { keyframes: { scaleX: [1, H.esneme, 1] }, duration: H.sure, ease: 'none', onComplete: () => gsap.set(d, { clearProps: 'transform' }) });
  // Bitiş değerleri style.css'teki seçili simgeyle aynıdır
  gsap.fromTo(dugme.querySelector('svg'), { y: H.ziplama, scale: 0.8 }, { y: -2, scale: 1.08, duration: H.sure, ease: H.ziplamaEase, clearProps: 'all' });
}

/* ---------- Ekrana gelince bir kez oynayan parçalar ----------
   Hiçbir şey önceden gizlenmez. Kitap ve Rapor kartları her çizimde yenilendiği için "bir kez" kaydı
   öğede değil "tür-sıra" anahtarında tutulur ve sekme açılınca sıfırlanır. */
const gorulen = new Set();
const GORUNENLER = '.card, .bar[data-hareket], .chart, .dots, .stat__value[data-say]';
const altPay = () => (genisEkran.matches ? 0 : 56); // alt menünün arkasındaki pay
let gozlemci = null;

function gorunenler(bolum) {
  const sayac = {};
  return [...bolum.querySelectorAll(GORUNENLER)].map((d) => {
    const tur = d.classList[0];
    sayac[tur] = (sayac[tur] || 0) + 1;
    d.dataset.gor = d.dataset.hareket || `${tur}-${sayac[tur]}`;
    return d;
  });
}

// Her çizimden sonra çağrılır: henüz görülmemiş parçalar ekrana girince oynar
export function goruneneBagla(bolum) {
  gozlemci?.disconnect();
  gozlemci = new IntersectionObserver((girisler, g) => girisler.filter((x) => x.isIntersecting).forEach(({ target: d }) => {
    g.unobserve(d);
    if (gorulen.has(d.dataset.gor)) return;
    gorulen.add(d.dataset.gor);
    if (d.matches('.card')) ucusuBitir(); // kart uçarken aynı özelliği iki hareket oynatmasın
    belir(d);
  }), { rootMargin: `0px 0px ${-altPay()}px 0px` });
  gorunenler(bolum).filter((d) => !gorulen.has(d.dataset.gor)).forEach((d) => gozlemci.observe(d));
}

function belir(d, gecikme = 0) {
  if (!hazirMi()) return;
  if (d.matches('.bar')) { cubuguDoldur(d, 0, gecikme + HAREKET.cubuk.gecikme); return; }
  if (d.matches('.chart')) { grafigiOynat(d, gecikme); return; }
  if (d.matches('.dots')) { noktalariOynat(d, gecikme); return; }
  if (d.matches('.stat__value')) { sayarakYaz(d); return; }
  const K = HAREKET.kart;
  gsap.fromTo(d, { y: K.yukselme, scale: K.olcek, opacity: 0 },
    { y: 0, scale: 1, opacity: 1, duration: K.sure, delay: gecikme, ease: K.ease, clearProps: 'all', overwrite: true });
}

function cubuguDoldur(kap, eski, gecikme = 0) {
  const C = HAREKET.cubuk;
  const hedef = Number(kap.dataset.oran);
  const { hareket } = kap.dataset;
  oynayanCubuklar.set(hareket, gsap.fromTo(kap.firstElementChild, { scaleX: eski },
    { scaleX: hedef, duration: C.sure, delay: gecikme, ease: C.ease, overwrite: true, onComplete: () => oynayanCubuklar.delete(hareket) }));
}

// Yeniden çizimden sonra: yalnızca oranı değişen çubuk eski oranından yenisine dolar. Kitap ve gün verisi ayrı ayrı
// geldiği için çubuk dolarken yenilenebilir; o zaman yeni çubuk, eskisinin kaldığı yerden sürer.
const oynayanCubuklar = new Map(); // hareket kimliği → süren hareket
const sonOranlar = new Map();
export function cubuklariOynat(kok) {
  kok.querySelectorAll('.bar[data-hareket]').forEach((b) => {
    const { hareket, oran } = b.dataset;
    let eski = sonOranlar.get(hareket);
    sonOranlar.set(hareket, oran);
    if (!hazirMi() || kok !== aktifBolum || !gorulen.has(hareket)) return;
    const suren = oynayanCubuklar.get(hareket);
    const [oncekiDolgu] = suren?.targets() || [];
    if (oncekiDolgu && oncekiDolgu !== b.firstElementChild) {
      eski = String(gsap.getProperty(oncekiDolgu, 'scaleX'));
      suren.kill();
      oynayanCubuklar.delete(hareket);
    }
    if (eski !== undefined && eski !== oran) cubuguDoldur(b, Number(eski));
  });
}

function grafigiOynat(grafik, gecikme) {
  const G = HAREKET.grafik;
  grafik.querySelectorAll('.chart__bar').forEach((b, i) => gsap.fromTo(b, { scaleY: 0, transformOrigin: '50% 100%' },
    { scaleY: 1, duration: G.sure, delay: gecikme + Math.min(i * G.sira, G.enCokGecikme), ease: G.ease, clearProps: 'transform,transformOrigin,scale' }));
}

export function noktalariOynat(kap, gecikme = 0) {
  if (!hazirMi()) return;
  const N = HAREKET.nokta;
  kap.querySelectorAll('.dot__mark').forEach((n, i) => gsap.fromTo(n, { scale: 0, opacity: 0 },
    { scale: 1, opacity: 1, duration: N.sure, delay: gecikme + N.gecikme + i * N.sira, ease: N.ease, clearProps: 'all' }));
}

// "%45" ve "16.4" gibi metinlerde yalnızca sayı sayar; biterken asıl metin aynen yazılır
function sayarakYaz(d) {
  const metin = d.textContent;
  const [, on, sayi, ondalik = ''] = metin.match(/^(%?)(\d+(?:\.(\d+))?)$/) || [];
  if (sayi === undefined) return;
  gsap.fromTo(d, {}, { duration: HAREKET.sayma.sure, ease: 'power3.out',
    onUpdate() { d.textContent = on + (Number(sayi) * this.ratio).toFixed(ondalik.length); },
    onComplete() { d.textContent = metin; } });
  d.textContent = on + (0).toFixed(ondalik.length);
}

// Rapor dönemi ve Bugün ↔ Dün: ilk parça (gezinme) durur, kalanı gidilen yöne kayar. yon 0: kayma yok.
export function donemGecisi(kok, yon) {
  if (!hazirMi()) return;
  const D = HAREKET.donem;
  if (yon) {
    [...kok.children].slice(1).forEach((d) => gsap.fromTo(d, { x: yon * D.kayma, opacity: 0 },
      { x: 0, opacity: 1, duration: D.sure, ease: D.ease, clearProps: 'all', overwrite: true }));
  }
  if (kok === aktifBolum) girisiOynat(kok, false); // sayılar ve çubuklar yeni dönemle yeniden oynar
}

/* ---------- Halka dalgası ve yüzen sayı ---------- */
export function halkaDalgasi(halka) {
  if (!hazirMi()) return;
  const H = HAREKET.halka;
  gsap.fromTo(halka.querySelector('.ring__dalga'), { scale: 0.9, opacity: H.dalgaGuc },
    { scale: H.dalgaOlcek, opacity: 0, duration: H.dalgaSure, delay: H.dalgaGecikme, ease: H.ease, immediateRender: false, clearProps: 'all', overwrite: true });
}

// Verilen seçicilerden ekranda görünen ilk öğenin üstünden, yoksa ekranın ortasından süzülür
export function yuzenMetin(metin, seciciler = []) {
  if (!hazirMi()) return;
  const Y = HAREKET.yuzen;
  const k = seciciler.map((x) => document.querySelector(x)?.getBoundingClientRect()).find((x) => x && x.width && x.top > 0 && x.bottom < innerHeight - altPay())
    || { left: innerWidth / 2, width: 0, top: innerHeight / 2 };
  const sol = Math.min(innerWidth - 72, Math.max(16, k.left + k.width / 2 - 28));
  const ust = Math.min(innerHeight - 160, Math.max(Y.yukselme + 16, k.top - 12));
  const kap = el('span', { class: 'sus sus--yuzen', 'aria-hidden': 'true', text: metin, style: `left:${sol}px;top:${ust}px` });
  document.body.append(kap);
  gsap.fromTo(kap, { y: 0, scale: 0.7 }, { y: -Y.yukselme, scale: 1, duration: Y.sure, ease: Y.ease });
  gsap.fromTo(kap, { opacity: 1 }, { opacity: 0, duration: Y.sure, ease: Y.sonmeEase, onComplete: () => kap.remove() });
}

/* ---------- Düğmeler: basınca çöker, dokunulan noktadan dalga yayılır ---------- */
const CSS_BASAR = '.check, .cal__day, .hm__cell, .segment button'; // bunların çökmesi style.css ile kalır
let basili = null;
let sonDalga = null;

function bas(olay) {
  if (!hazirMi() || olay.button !== 0) return;
  const d = olay.target.closest('button');
  if (!d || d.disabled || d.matches('.zikir__pad')) return; // zikir alanının kendi dalgası var
  dalga(olay);
  if (d.matches(CSS_BASAR)) return;
  const B = HAREKET.dugme;
  basili = d;
  gsap.to(d, { scale: B.olcek, duration: B.basSure, ease: B.basEase, overwrite: true });
}

function birak(olay) {
  if (olay.type === 'pointercancel') sonDalga?.remove(); // kaydırma başladı: dalga ekranda asılı kalmasın
  const B = HAREKET.dugme;
  if (basili && hazirMi()) gsap.to(basili, { scale: 1, duration: B.birakSure, ease: B.birakEase, clearProps: 'transform', overwrite: true }); // düğmenin kendi rengi silinmesin
  basili = null;
}

// Süsler açık pencere varsa onun içine eklenir (pencereler sayfanın üstünde çizilir)
function susYeri() {
  return [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
}

export function dalga(olay) {
  const d = olay.target.closest('button');
  // Pencere açılırken kayar; o sırada sabit konumlu süs yanlış yerde durur
  if (!hazirMi() || !d || d.closest('dialog')?.getAnimations().length) return;
  const B = HAREKET.dugme;
  const k = d.getBoundingClientRect();
  const x = olay.clientX - k.left;
  const y = olay.clientY - k.top;
  const r = Math.hypot(Math.max(x, k.width - x), Math.max(y, k.height - y));
  const stil = getComputedStyle(d);
  const daire = el('i', { style: `left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px` });
  const kap = el('span', { class: 'sus sus--dalga', 'aria-hidden': 'true',
    style: `left:${k.left}px;top:${k.top}px;width:${k.width}px;height:${k.height}px;border-radius:${stil.borderRadius};color:${stil.color}` }, daire);
  susYeri().append(kap);
  sonDalga = kap;
  gsap.fromTo(daire, { scale: 0, opacity: B.dalgaGuc }, { scale: 1, opacity: 0, duration: B.dalgaSure, ease: B.dalgaEase, onComplete: () => kap.remove() });
}

/* ---------- Kart uçuşu ve liste kaymaları (Flip) ---------- */
let ucus = null;
function ucusuBitir() {
  const u = ucus;
  ucus = null;
  u?.progress(1).kill();
}

// Çizimden önce: yeri ölçülecek ve yenilenecek parçaların hareketini bitirir, yerleri kaydeder. GSAP yoksa null döner.
// yenilenen: içi yeniden çizilecek parçalar. Kökteki diğer parçaların hareketi (halka dalgası, noktalar) kesilmez.
export function duzeniYakala(kok, yenilenen = [kok]) {
  if (!hazirMi()) return null;
  ucusuBitir();
  yenilenen.forEach(temizle);
  const dugumler = [...kok.querySelectorAll('[data-flip-id]')];
  gsap.getTweensOf(dugumler).forEach((t) => t.progress(1).kill());
  return {
    konum: Flip.getState(dugumler.filter((d) => d.matches('.plaka'))), // Flip yalnızca zemini taşır
    eskiler: new Map(dugumler.map((d) => [d.dataset.flipId, { dugum: d, kutu: d.getBoundingClientRect(),
      yazi: d.matches('.baslik') ? d.lastElementChild.getBoundingClientRect() : null }])),
    isaretler: new Map([...kok.querySelectorAll('[data-isaret]')].map((d) => [d.dataset.isaret, d.getBoundingClientRect()])),
  };
}

// Çizimden sonra: yeri değişen öğeleri eski yerinden yenisine transform ile taşır.
// Yazısız zemin (plaka) Flip ile ölçeklenerek taşınır; yazı ve simge içeren her şeyin yalnızca konumu değişir.
export function duzeniOynat(duzen, bolum) {
  if (!duzen || !hazirMi()) return;
  const { konum, eskiler, isaretler } = duzen;
  const { ucus: U, liste: L } = HAREKET;
  const yeniler = [...bolum.querySelectorAll('[data-flip-id]')];
  const kimlikler = new Set(yeniler.map((d) => d.dataset.flipId));
  const oynadi = (d) => {
    const a = eskiler.get(d.dataset.flipId)?.kutu;
    const b = d.getBoundingClientRect();
    return a && ['left', 'top', 'width', 'height'].some((x) => Math.abs(a[x] - b[x]) > 1);
  };
  // Kart yalnızca yer değiştirdiyse taşınır; taşınan kartın içindekiler ayrıca oynatılmaz
  const kartlar = yeniler.filter((d) => d.matches('.card') && oynadi(d) && Math.abs(eskiler.get(d.dataset.flipId).kutu.height - d.offsetHeight) <= 1);
  const hedefler = yeniler.filter((d) => {
    // Kimliğin kendisinde de tire var: yalnızca ilk tireden böl
    const ayrac = d.dataset.flipId.indexOf('-');
    const tur = d.dataset.flipId.slice(0, ayrac);
    const id = d.dataset.flipId.slice(ayrac + 1);
    if (d.matches('.card') || !oynadi(d) || kartlar.some((k) => k.contains(d))) return false;
    // Satır olarak kalan madde bütün hâlinde; sıradaki ↔ satır değişen maddenin zemini ve başlığı ayrı taşınır
    return !['plaka', 'baslik'].includes(tur) || !(eskiler.has(`satir-${id}`) && kimlikler.has(`satir-${id}`));
  });

  if (kartlar.length + hedefler.length) {
    const tasinan = [...new Set(hedefler.filter((d) => d.matches('.plaka')).map((d) => d.parentElement))];
    const hepsi = [...kartlar, ...hedefler];
    const zeminler = hedefler.filter((d) => d.matches('.plaka'));
    // Başlık, iki düzende de aynı boydaki daireye göre hizalanır. Ölçümler hareket başlamadan yapılır.
    const konumlar = hepsi.filter((d) => !d.matches('.plaka')).map((d) => {
      const daire = d.matches('.baslik') && d.firstElementChild;
      const a = daire ? isaretler.get(daire.dataset.isaret) : eskiler.get(d.dataset.flipId).kutu;
      const b = (daire || d).getBoundingClientRect();
      return [d, { x: a.left - b.left, y: a.top - b.top }];
    });
    tasinan.forEach((d) => d.classList.add('ucuyor'));
    const eskiYazilar = [];
    ucus = gsap.timeline({ onComplete: () => {
      ucus = null;
      eskiYazilar.forEach((d) => d.remove());
      tasinan.forEach((d) => d.classList.remove('ucuyor'));
      gsap.set([...hepsi, ...tasinan], { clearProps: 'all' });
    } });
    if (zeminler.length) ucus.add(Flip.from(konum, { targets: zeminler, duration: U.sure, ease: U.ease, scale: true }), 0);
    konumlar.forEach(([d, fark]) => {
      ucus.fromTo(d, fark, { x: 0, y: 0, duration: U.sure, ease: U.ease }, 0);
      // Yazı boyu değişen başlıkta eski yazı sönerken yenisi belirir (ölçekleme yerine)
      const yeniYazi = d.matches('.baslik') && d.lastElementChild;
      const eski = eskiler.get(d.dataset.flipId);
      const eskiYazi = yeniYazi && eski.dugum.lastElementChild;
      if (!yeniYazi || eskiYazi.className === yeniYazi.className) return;
      const daire = isaretler.get(d.firstElementChild.dataset.isaret);
      Object.assign(eskiYazi.style, { left: `${d.firstElementChild.offsetLeft + eski.yazi.left - daire.left}px`,
        top: `${d.firstElementChild.offsetTop + eski.yazi.top - daire.top}px`, width: `${eski.yazi.width + 0.5}px` });
      eskiYazi.classList.add('baslik__eski');
      eskiYazi.setAttribute('aria-hidden', 'true');
      yeniYazi.before(eskiYazi);
      eskiYazilar.push(eskiYazi);
      ucus.fromTo(eskiYazi, { opacity: 1 }, { opacity: 0, duration: U.yaziSure, ease: 'none' }, U.yaziGecikme);
      ucus.fromTo(yeniYazi, { opacity: 0 }, { opacity: 1, duration: U.yaziSure, ease: 'none', clearProps: 'all' }, U.yaziGecikme);
    });
    tasinan.forEach((kap) => {
      if (kap.matches('.madde')) ucus.fromTo(kap, { x: 0, rotation: 0 }, { keyframes: { x: [0, U.kavis, 0], rotation: [0, U.egim, 0] }, duration: U.sure, ease: 'none' }, 0);
      const icerik = [...kap.querySelectorAll(':scope > :not(.nefes, .zemin, .plaka, .baslik, .madde__ust), .madde__sag')];
      ucus.fromTo(icerik, { opacity: 0, y: U.icerikKayma }, { opacity: 1, y: 0, duration: U.icerikSure, ease: U.icerikEase, clearProps: 'all' }, U.icerikGecikme);
    });
  }

  // Flip ölçerken yerinde kalan kartlara ve üst öğelere de etkisiz "translate: none" yazar; kalıcı öğelerde birikmesin
  gsap.set([bolum, ...bolum.children].filter((d) => !kartlar.includes(d)), { clearProps: 'all' });

  // Eklenen tarih kayarak gelir, silinen tarih küçülerek çıkar (çıkan satır süs katmanında oynar)
  yeniler.filter((d) => d.matches('.tarih') && !eskiler.has(d.dataset.flipId)).forEach((d) => gsap.fromTo(d, { x: L.ekleKayma, opacity: 0 },
    { x: 0, opacity: 1, duration: L.ekleSure, ease: L.ekleEase, clearProps: 'all' }));
  eskiler.forEach(({ dugum, kutu }, id) => {
    if (kimlikler.has(id) || !dugum.matches('.tarih')) return;
    dugum.inert = true;
    const kap = el('div', { class: 'sus', 'aria-hidden': 'true', style: `left:${kutu.left}px;top:${kutu.top}px;width:${kutu.width}px` }, dugum);
    susYeri().append(kap);
    gsap.to(kap, { scale: L.silOlcek, opacity: 0, duration: L.silSure, ease: L.silEase, onComplete: () => kap.remove() });
  });
}

/* ---------- Tik, patlama ve bölmeler ---------- */
export function tikiOynat(d, geldi) {
  if (!hazirMi()) return;
  const T = HAREKET.tik;
  const [dolgu, tik] = d.children;
  if (!geldi) { gsap.fromTo([dolgu, tik], { opacity: 1 }, { opacity: 0, duration: T.geriAlSure, ease: T.geriAlEase, clearProps: 'all' }); return; }
  gsap.fromTo(dolgu, { scale: 0.3 }, { scale: 1, duration: T.sure, ease: T.ease, clearProps: 'all' });
  gsap.fromTo(tik, { scale: 0, rotation: T.donus, transformOrigin: '50% 50%' }, { scale: 1, rotation: 0, duration: T.sure, ease: T.ease, clearProps: 'all' });
}

let sonPatlama = null;
// tur: 'min' ya da 'full'
export function patlat(dugum, tur) {
  if (!hazirMi()) return;
  const kutu = dugum.getBoundingClientRect();
  const P = HAREKET.patlama;
  const { adet, uzaklik, boy } = P[tur];
  sonPatlama?.remove(); // ekranda hiçbir zaman 16'dan fazla parçacık olmaz
  const kap = el('span', { class: 'sus sus--patlama', 'aria-hidden': 'true', style: `left:${kutu.left + kutu.width / 2}px;top:${kutu.top + kutu.height / 2}px` });
  sonPatlama = kap;
  document.body.append(kap);
  for (let i = 0; i < adet; i += 1) {
    const aci = ((i + Math.random() * 0.5) / adet) * Math.PI * 2;
    const yol = uzaklik * (0.65 + Math.random() * 0.35);
    const b = boy * (0.6 + Math.random() * 0.4);
    const p = el('i', { style: `left:${-b / 2}px;top:${-b / 2}px;width:${b}px;height:${b}px;border-radius:${i % 3 ? '50%' : '2px'};background:${i % 2 ? 'var(--blue)' : 'var(--green)'}` });
    kap.append(p);
    gsap.fromTo(p, { x: 0, y: 0, rotation: 0 }, { x: Math.cos(aci) * yol, y: Math.sin(aci) * yol, rotation: 120, duration: P.sure, ease: P.yolEase });
    gsap.fromTo(p, { opacity: 1, scale: 1 }, { opacity: 0, scale: 0.2, duration: P.sure, ease: P.sonmeEase, onComplete: () => kap.remove() });
  }
}

export function bolmeleriOynat(kart, eski, yeni) {
  if (!hazirMi()) return;
  const B = HAREKET.bolme;
  kart.querySelectorAll('.bolme__dolgu').forEach((d, i) => {
    if (i >= eski && i < yeni) gsap.fromTo(d, { scaleX: 0 }, { scaleX: 1, duration: B.sure, ease: B.ease, clearProps: 'all' });
    else if (i >= yeni && i < eski) gsap.fromTo(d, { scaleX: 1 }, { scaleX: 0, duration: B.bosalSure, ease: B.bosalEase, clearProps: 'all' });
  });
}

/* ---------- Gün kutlaması (konfetiyi daily.js başlatır) ---------- */
export function gunuKutla(kart, gecikme = 0) {
  if (!hazirMi()) return;
  const K = HAREKET.kutlama;
  kart.querySelectorAll('.bolme').forEach((b, i) => {
    const delay = gecikme + i * K.parlamaSira;
    gsap.fromTo(b, { y: 0 }, { keyframes: { y: [0, -K.ziplama, 0] }, duration: K.parlamaSure, delay, ease: K.parlamaEase, onComplete: () => gsap.set(b, { clearProps: 'all' }) });
    const isilti = b.querySelector('.bolme__isilti');
    gsap.fromTo(isilti, { opacity: 0, scale: 0.5 }, { keyframes: { opacity: [0, 1, 0], scale: [0.5, 1.15, 1.4] }, duration: K.parlamaSure, delay, ease: K.parlamaEase,
      onComplete: () => gsap.set(isilti, { clearProps: 'all' }) });
  });
  gsap.fromTo(kart.querySelector('.tamam'), { opacity: 0 }, { opacity: 1, duration: K.yaziGecikme, delay: gecikme, clearProps: 'all' });
  gsap.fromTo(kart.querySelector('.tamam__yazi'), { scale: K.yaziOlcek, opacity: 0 },
    { scale: 1, opacity: 1, duration: K.yaziSure, delay: gecikme + K.yaziGecikme, ease: K.yaziEase, clearProps: 'all' });
}

/* ---------- Başlat ---------- */
export function hareketiBaslat() {
  isiklariKur();
  document.addEventListener('pointerdown', bas);
  document.addEventListener('pointerup', birak);
  document.addEventListener('pointercancel', birak);
  document.addEventListener('visibilitychange', surekliyiAyarla);
  window.addEventListener('resize', () => {
    const secili = document.querySelector('.tabbar .is-active');
    if (secili) menuIsareti(secili);
  });
  azalt.addEventListener('change', ayariUygula);
  yukle();
}
