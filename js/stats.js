// stats.js — tarih yardımcıları, ısı haritası ve çubuk grafik (kütüphanesiz, SVG/CSS)
import { el, svgEl } from './ui.js';

/* ---------- Tarih yardımcıları ('YYYY-MM-DD' metinleri üzerinde) ---------- */
function utc(t) { return new Date(`${t}T00:00:00Z`); }

export function gunEkle(t, n) {
  const d = utc(t);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Bugün dahil son n günün listesi, eskiden yeniye
export function sonGunler(bugun, n) {
  return Array.from({ length: n }, (_, i) => gunEkle(bugun, i - (n - 1)));
}

export function tarihYaz(t, secenek = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Intl.DateTimeFormat('tr-TR', { ...secenek, timeZone: 'UTC' }).format(utc(t));
}

// Pazartesi = 0 … Pazar = 6
function haftaGunu(t) { return (utc(t).getUTCDay() + 6) % 7; }

export function ortalama(degerler) {
  return degerler.length ? degerler.reduce((a, b) => a + b, 0) / degerler.length : 0;
}

/* ---------- Yıllık ısı haritası ----------
   deger(tarih) → sayı. Renk koyuluğu hedefe orana göre 0–4 arası seviyedir. */
export function isiHaritasi({ deger, bugun, hedef, renk = 'blue', birim = 'sayfa' }) {
  let bas = gunEkle(bugun, -364);
  bas = gunEkle(bas, -haftaGunu(bas)); // pazartesiye geri çek
  const bilgi = el('p', { class: 'muted hm__info', text: 'Bir güne dokun: tarih ve değer burada görünür.' });
  const izgara = el('div', { class: `hm__grid hm--${renk}` });
  const aylar = el('div', { class: 'hm__months', 'aria-hidden': 'true' });

  let secili = null;
  for (let t = bas, i = 0; t <= bugun; t = gunEkle(t, 1), i += 1) {
    const d = deger(t) || 0;
    const oran = hedef > 0 ? d / hedef : 0;
    const seviye = d <= 0 ? 0 : oran < 0.5 ? 1 : oran < 1 ? 2 : oran < 2 ? 3 : 4;
    const etiket = `${tarihYaz(t)}: ${d} ${birim}`;
    const hucre = el('button', { class: 'hm__cell', type: 'button', dataset: { seviye }, 'aria-label': etiket });
    const goster = () => {
      if (secili) secili.classList.remove('is-on');
      secili = hucre; hucre.classList.add('is-on');
      bilgi.textContent = etiket;
    };
    hucre.addEventListener('click', goster);
    hucre.addEventListener('pointerenter', goster);
    hucre.addEventListener('focus', goster);
    izgara.append(hucre);
    if (i % 7 === 0) {
      // Bu hafta içinde ayın 1'i varsa ay adını yaz
      let ad = '';
      for (let k = 0; k < 7; k += 1) {
        const g = gunEkle(t, k);
        if (g.endsWith('-01')) ad = tarihYaz(g, { month: 'short' });
      }
      aylar.append(el('span', { text: ad }));
    }
  }
  const kaydir = el('div', { class: 'hm__scroll' }, aylar, izgara);
  requestAnimationFrame(() => { kaydir.scrollLeft = kaydir.scrollWidth; }); // en yeni günler görünsün
  return el('div', { class: 'hm' }, kaydir, bilgi);
}

/* ---------- Çubuk grafik (SVG) ----------
   veri: [{ tarih, deger }] eskiden yeniye */
export function cubukGrafik({ veri, hedef, renk = 'blue', birim = 'sayfa', sadeceOrtalama = false }) {
  const G = 320, Y = 132, ust = 8, alt = 22;
  const alan = Y - ust - alt;
  const enYuksek = Math.max(hedef || 0, ...veri.map((v) => v.deger), 1);
  const adim = G / veri.length;
  const en = Math.max(2, Math.min(28, adim * 0.64));
  const bilgi = el('p', { class: 'muted chart__info',
    text: sadeceOrtalama
      ? `Günlük ortalama ${Math.round(ortalama(veri.map((v) => v.deger)))} ${birim}`
      : `Toplam ${veri.reduce((a, v) => a + v.deger, 0)} ${birim} · günlük ortalama ${Math.round(ortalama(veri.map((v) => v.deger)) * 10) / 10}` });
  const svg = svgEl('svg', { viewBox: `0 0 ${G} ${Y}`, class: `chart chart--${renk}`, role: 'img',
    'aria-label': `Son ${veri.length} günün ${birim} grafiği` });

  if (hedef > 0) {
    const y = ust + alan * (1 - hedef / enYuksek);
    svg.append(svgEl('line', { x1: 0, x2: G, y1: y, y2: y, class: 'chart__goal' }));
  }
  const etiketAraligi = veri.length <= 7 ? 1 : Math.ceil(veri.length / 6);
  veri.forEach((v, i) => {
    const yukseklik = v.deger > 0 ? Math.max(3, alan * (v.deger / enYuksek)) : 0;
    const x = i * adim + (adim - en) / 2;
    const cubuk = svgEl('rect', { x, y: ust + alan - yukseklik, width: en, height: yukseklik, rx: Math.min(4, en / 2),
      class: 'chart__bar', style: `animation-delay:${Math.min(i * 18, 400)}ms` });
    // Dokunma alanı çubuğun kendisinden büyük: bütün sütun
    const dokun = svgEl('rect', { x: i * adim, y: 0, width: adim, height: Y - alt, class: 'chart__hit' });
    const goster = () => { bilgi.textContent = `${tarihYaz(v.tarih, { day: 'numeric', month: 'long' })}: ${v.deger} ${birim}`; };
    dokun.addEventListener('click', goster);
    dokun.addEventListener('pointerenter', goster);
    svg.append(cubuk, dokun);
    if (i % etiketAraligi === 0 || i === veri.length - 1) {
      const metin = veri.length <= 7
        ? tarihYaz(v.tarih, { weekday: 'short' })
        : tarihYaz(v.tarih, { day: 'numeric', month: 'numeric' });
      svg.append(svgEl('text', { x: i * adim + adim / 2, y: Y - 6, class: 'chart__label', 'text-anchor': 'middle', text: metin }));
    }
  });
  return el('div', { class: 'chart-wrap' }, svg, bilgi);
}
