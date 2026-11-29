// ui.js — ortak arayüz yardımcıları: öğe oluşturma, bildirim, pencere, ilerleme çubuğu

const SVG_NS = 'http://www.w3.org/2000/svg';

// Güvenli öğe oluşturucu: kullanıcı metni her zaman düz metin olarak eklenir (HTML olarak yorumlanmaz).
export function el(etiket, ozellik = {}, ...cocuklar) {
  const d = document.createElement(etiket);
  ozellikleriUygula(d, ozellik, false);
  cocuklar.flat().forEach((c) => { if (c != null && c !== false) d.append(c); });
  return d;
}

export function svgEl(etiket, ozellik = {}, ...cocuklar) {
  const d = document.createElementNS(SVG_NS, etiket);
  ozellikleriUygula(d, ozellik, true);
  cocuklar.flat().forEach((c) => { if (c != null && c !== false) d.append(c); });
  return d;
}

function ozellikleriUygula(d, ozellik, svg) {
  for (const [ad, deger] of Object.entries(ozellik)) {
    if (deger == null || deger === false) continue;
    if (ad === 'text') d.textContent = deger;
    else if (ad.startsWith('on')) d.addEventListener(ad.slice(2), deger);
    else if (ad === 'dataset') Object.assign(d.dataset, deger);
    else if (ad === 'class') d.setAttribute('class', deger);
    else if (!svg && ad in d && ad !== 'list' && ad !== 'style') d[ad] = deger;
    else d.setAttribute(ad, deger === true ? '' : deger);
  }
}

// Son çağrıdan beri veri değişti mi? Değişmediyse ekran yeniden çizilmez; böylece sunucu onayı süren hareketi kesmez.
const imzalar = new Map();
export function degisti(ad, veri) {
  const imza = JSON.stringify(veri);
  if (imzalar.get(ad) === imza) return false;
  imzalar.set(ad, imza);
  return true;
}

/* ---------- Kısa bildirim ---------- */
let toastZamanlayici;
export function bildir(metin) {
  const kutu = document.getElementById('toast');
  kutu.textContent = metin;
  kutu.classList.add('is-open');
  clearTimeout(toastZamanlayici);
  toastZamanlayici = setTimeout(() => kutu.classList.remove('is-open'), 2200);
}

/* ---------- İlerleme çubuğu (0'dan hedefe dolar) ---------- */
export function cubuk(oran, renk = 'blue') {
  const dolgu = el('div', { class: 'bar__fill' });
  const kap = el('div', { class: `bar bar--${renk}`, role: 'progressbar', dataset: { oran: String(Math.min(1, Math.max(0, oran))) }, 'aria-valuemin': 0, 'aria-valuemax': 100,
    'aria-valuenow': Math.round(Math.min(1, Math.max(0, oran)) * 100) }, dolgu);
  const hedef = Math.min(1, Math.max(0, oran));
  const doldur = () => { dolgu.style.transform = `scaleX(${hedef})`; };
  // GSAP hazırken dolumu motion.js oynatır; çubuk baştan son hâlinde durur
  if (document.documentElement.dataset.gsap === 'hazir') doldur();
  else requestAnimationFrame(() => requestAnimationFrame(doldur));
  return kap;
}

/* ---------- Sayı sayacı (eski değerden yenisine sayarak gelir) ---------- */
const hareketAz = window.matchMedia('(prefers-reduced-motion: reduce)');
export function sayiAnimasyonu(dugum, hedef, onEk = '', sure = 700) {
  const bas = Number(dugum.dataset.deger || 0);
  dugum.dataset.deger = hedef;
  cancelAnimationFrame(dugum.sayacKare);
  if (hareketAz.matches || bas === hedef) { dugum.textContent = `${onEk}${hedef}`; return; }
  const t0 = performance.now();
  const adim = (simdi) => {
    const k = Math.min(1, (simdi - t0) / sure);
    const yumusak = 1 - (1 - k) ** 3;
    dugum.textContent = `${onEk}${Math.round(bas + (hedef - bas) * yumusak)}`;
    if (k < 1) dugum.sayacKare = requestAnimationFrame(adim);
  };
  dugum.sayacKare = requestAnimationFrame(adim);
}

/* ---------- Konfeti (kütüphanesiz; yalnızca transform ve opacity) ----------
   Dokunmaları engellemez, 3 sn içinde kendini kaldırır. Hareket azaltma açıksa hiç oynamaz. */
const KONFETI_RENKLERI = ['var(--green)', 'var(--blue)', 'var(--green-strong)', 'var(--blue-strong)'];
export function konfeti({ adet = 70 } = {}) {
  if (hareketAz.matches) return;
  const kap = el('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < adet; i += 1) {
    const r = Math.random;
    kap.append(el('span', { class: 'confetti__piece', style: [
      `left:${(r() * 100).toFixed(1)}%`,
      `background:${KONFETI_RENKLERI[i % KONFETI_RENKLERI.length]}`,
      `width:${(6 + r() * 6).toFixed(0)}px`, `height:${(8 + r() * 8).toFixed(0)}px`,
      `border-radius:${r() < 0.3 ? '50%' : '2px'}`,
      `--dx:${((r() - 0.5) * 240).toFixed(0)}px`, `--dy:${(70 + r() * 35).toFixed(0)}vh`, `--rot:${(r() * 720 - 360).toFixed(0)}deg`,
      `animation-delay:${(r() * 250).toFixed(0)}ms`, `animation-duration:${(1400 + r() * 900).toFixed(0)}ms`,
    ].join(';') }));
  }
  // Açık bir pencere varsa onun içine ekle (pencereler sayfanın üstünde çizilir)
  const pencereler = document.querySelectorAll('dialog[open]');
  (pencereler[pencereler.length - 1] || document.body).append(kap);
  setTimeout(() => kap.remove(), 3000);
}

/* ---------- Pencere (telefonda alttan açılan sayfa) ---------- */
export function pencereAc(baslik, icerik) {
  const govde = el('div', { class: 'sheet__body' }, icerik);
  const pencere = el('dialog', { class: 'sheet' },
    el('div', { class: 'sheet__head' },
      el('h2', { text: baslik }),
      el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Kapat', text: '✕', onclick: () => pencere.close() })),
    govde);
  // Pencerenin dışına (karartılmış alana) dokununca kapat
  pencere.addEventListener('click', (olay) => { if (olay.target === pencere) pencere.close(); });
  pencere.addEventListener('close', () => pencere.remove());
  document.body.append(pencere);
  pencere.showModal();
  return { pencere, govde, kapat: () => pencere.close() };
}

// "Emin misin?" sorusu. Onaylanırsa true döner.
export function onayIste(metin, onayMetni = 'Evet', tehlikeli = false) {
  return new Promise((coz) => {
    let sonuc = false;
    const p = pencereAc('Emin misin?', [
      el('p', { text: metin }),
      el('div', { class: 'row' },
        el('button', { class: 'btn btn--ghost', type: 'button', text: 'Vazgeç', onclick: () => p.kapat() }),
        el('button', { class: `btn ${tehlikeli ? 'btn--danger' : 'btn--blue'}`, type: 'button', text: onayMetni,
          onclick: () => { sonuc = true; p.kapat(); } })),
    ]);
    p.pencere.addEventListener('close', () => coz(sonuc));
  });
}
