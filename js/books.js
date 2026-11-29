// books.js — kitap modülü: liste, sayfa kaydı, kitap ekleme/düzenleme, notlar, grafikler
import { degisti, el, bildir, cubuk, pencereAc, onayIste, konfeti } from './ui.js';
import { yuzenMetin } from './motion.js';
import { kitapEkle, kitapGuncelle, kitapSil, sayfaKaydet } from './db.js';
import { isiHaritasi, cubukGrafik, gunEkle, sonGunler, tarihYaz, ortalama } from './stats.js';

const kok = document.getElementById('tab-kitap');
const RENKLER = ['#2F6FDE', '#1B3A6B', '#5B8EF0', '#2A8C9E', '#2E9E6B', '#1F6F4A', '#3DBE85', '#5B7275'];
const DURUMLAR = [['okuyorum', 'Okuyorum'], ['okuyacagim', 'Okuyacağım'], ['bitti', 'Bitti']];
const VARSAYILAN_HEDEF = 20;

let durum = { kitaplar: [], gunler: new Map(), ayarlar: {}, bugun: '' };
let filtre = 'okuyorum';
let grafikGun = 7;

/* ---------- Hesaplar ---------- */
const gunlukHedef = () => durum.ayarlar.goals?.dailyPages || VARSAYILAN_HEDEF;
const gunToplami = (t) => durum.gunler.get(t)?.reading?.total || 0;
const gunKitap = (t, id) => durum.gunler.get(t)?.reading?.books?.[id] || 0;

// Son 7 günün ortalamasına göre tahmini bitiş tarihi (kayıt yoksa null)
function tahminiBitis(kitap) {
  const kalan = kitap.totalPages - (kitap.currentPage || 0);
  if (kalan <= 0) return null;
  const ort = ortalama(sonGunler(durum.bugun, 7).map((t) => gunKitap(t, kitap.id)));
  if (ort <= 0) return null;
  return gunEkle(durum.bugun, Math.ceil(kalan / ort));
}

/* ---------- Çizim ---------- */
export function kitaplariCiz(yeniDurum) {
  durum = yeniDurum;
  if (!degisti('kitaplar', [durum.bugun, gunlukHedef(), filtre, grafikGun,
    durum.kitaplar.map(({ updatedAt, createdAt, ...k }) => k), [...durum.gunler].filter(([, g]) => g.reading).map(([t, g]) => [t, g.reading])])) return;
  kok.replaceChildren(bugunKarti(), listeKarti(), istatistikKarti());
}

// Kimliği sayesinde motion.js, yeniden çizilen çubuğun eski oranını bilir
function hareketliCubuk(id, oran) {
  const kap = cubuk(oran, 'blue');
  kap.dataset.hareket = `kitap-${id}`;
  return kap;
}

function bugunKarti() {
  const okunan = gunToplami(durum.bugun);
  const hedef = gunlukHedef();
  return el('article', { class: 'card' },
    el('div', { class: 'row row--between' },
      el('h2', { text: 'Bugün' }),
      el('p', { class: 'big-num' }, el('strong', { text: String(okunan) }), ` / ${hedef} sayfa`)),
    hareketliCubuk('bugun', okunan / hedef),
    okunan >= hedef ? el('p', { class: 'muted', text: 'Bugünkü okuma hedefi tamam.' }) : null);
}

function listeKarti() {
  const secilenler = durum.kitaplar.filter((k) => k.status === filtre);
  const sekmeler = el('div', { class: 'segment', role: 'radiogroup', 'aria-label': 'Kitap durumu' },
    DURUMLAR.map(([kod, ad]) => el('button', {
      type: 'button', role: 'radio', 'aria-checked': String(kod === filtre),
      text: `${ad} (${durum.kitaplar.filter((k) => k.status === kod).length})`,
      onclick: () => { filtre = kod; kitaplariCiz(durum); },
    })));
  const liste = secilenler.length
    ? el('div', { class: 'book-list' }, secilenler.map(kitapSatiri))
    : el('div', { class: 'empty empty--inline' },
      el('p', { class: 'muted', text: durum.kitaplar.length
        ? 'Bu listede kitap yok.'
        : 'Henüz kitap yok. İlk kitabını ekleyerek başla.' }));
  return el('article', { class: 'card' },
    el('div', { class: 'row row--between' },
      el('h2', { text: 'Kitaplarım' }),
      el('button', { class: 'btn btn--blue btn--small', type: 'button', text: '+ Kitap ekle', onclick: () => kitapPenceresi() })),
    sekmeler, liste);
}

function kitapSatiri(kitap) {
  const sayfa = kitap.currentPage || 0;
  const oran = kitap.totalPages ? sayfa / kitap.totalPages : 0;
  const bitis = kitap.status === 'okuyorum' ? tahminiBitis(kitap) : null;
  let altMetin = '';
  if (kitap.status === 'bitti') altMetin = kitap.finishedAt ? `Bitti: ${tarihYaz(kitap.finishedAt)}` : 'Bitti';
  else if (kitap.status === 'okuyorum') altMetin = bitis ? `Tahmini bitiş: ${tarihYaz(bitis)}` : 'Tahmin için son 7 günde kayıt yok';

  return el('div', { class: 'book' },
    el('button', { class: 'book__main', type: 'button', 'aria-label': `${kitap.title} ayrıntıları`, onclick: () => kitapPenceresi(kitap) },
      el('span', { class: 'book__cover', style: `background:${kitap.color || RENKLER[0]}`, 'aria-hidden': 'true' }),
      el('span', { class: 'book__text' },
        el('strong', { text: kitap.title }),
        el('span', { class: 'muted', text: [kitap.author, kitap.category].filter(Boolean).join(' · ') }))),
    kitap.status !== 'okuyacagim' ? hareketliCubuk(kitap.id, oran) : null,
    el('div', { class: 'row row--between' },
      el('span', { class: 'muted', text: kitap.status === 'okuyacagim'
        ? `${kitap.totalPages} sayfa`
        : `${sayfa} / ${kitap.totalPages} sayfa · %${Math.round(oran * 100)}` }),
      kitap.status === 'okuyorum'
        ? el('button', { class: 'btn btn--blue btn--small', type: 'button', text: '+ Sayfa', onclick: () => sayfaPenceresi(kitap) })
        : kitap.status === 'okuyacagim'
          ? el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: 'Okumaya başla',
            onclick: () => { kitapGuncelle(kitap.id, { status: 'okuyorum', startedAt: kitap.startedAt || durum.bugun }); filtre = 'okuyorum'; } })
          : null),
    altMetin ? el('p', { class: 'muted', text: altMetin }) : null);
}

function istatistikKarti() {
  const veri = sonGunler(durum.bugun, grafikGun).map((t) => ({ tarih: t, deger: gunToplami(t) }));
  return el('article', { class: 'card' },
    el('h2', { text: 'Okuma geçmişi' }),
    isiHaritasi({ deger: gunToplami, bugun: durum.bugun, hedef: gunlukHedef(), renk: 'blue', birim: 'sayfa' }),
    el('div', { class: 'segment segment--two', role: 'radiogroup', 'aria-label': 'Grafik aralığı' },
      [[7, 'Haftalık'], [30, 'Aylık']].map(([n, ad]) => el('button', {
        type: 'button', role: 'radio', 'aria-checked': String(n === grafikGun), text: ad,
        onclick: () => { grafikGun = n; kitaplariCiz(durum); },
      }))),
    cubukGrafik({ veri, hedef: gunlukHedef(), renk: 'blue', birim: 'sayfa' }));
}

/* ---------- Sayfa kaydı ---------- */
function sonMod() { try { return localStorage.getItem('sayfa-modu') || 'okudum'; } catch { return 'okudum'; } }
function moduSakla(m) { try { localStorage.setItem('sayfa-modu', m); } catch { /* yok say */ } }

// Dashboard'daki "+ Sayfa" düğmesi: okunan kitap tekse doğrudan, çoksa seçtirerek açar
export function hizliSayfa() {
  const okunanlar = durum.kitaplar.filter((k) => k.status === 'okuyorum');
  if (!okunanlar.length) {
    bildir('Önce okuduğun bir kitap ekle');
    location.hash = 'kitap';
    return;
  }
  sayfaPenceresi(okunanlar[0], okunanlar);
}

function sayfaPenceresi(ilkKitap, secenekler = [ilkKitap]) {
  let kitap = ilkKitap;
  let mod = sonMod();
  const govde = el('div', { class: 'stack' });
  const p = pencereAc('Sayfa kaydı', govde);

  function kaydet(sayi) {
    const mevcut = kitap.currentPage || 0;
    if (!Number.isFinite(sayi) || sayi < 0) { bildir('Geçerli bir sayı yaz'); return; }
    let yeni; let fark;
    if (mod === 'okudum') {
      if (sayi === 0) { bildir('Sayfa sayısı 0 olamaz'); return; }
      yeni = Math.min(kitap.totalPages, mevcut + sayi);
      fark = yeni - mevcut;
    } else {
      yeni = Math.min(kitap.totalPages, sayi);
      fark = yeni - mevcut;
      // Geriye düzeltme: bugünkü kayıttan, en çok bugün bu kitaba yazılan kadar düşülür
      if (fark < 0) fark = -Math.min(-fark, gunKitap(durum.bugun, kitap.id));
    }
    if (yeni === mevcut) { bildir('Değişiklik yok'); return; }
    const bitti = yeni >= kitap.totalPages;
    sayfaKaydet(kitap.id, yeni, fark, durum.bugun, bitti ? { status: 'bitti', finishedAt: durum.bugun } : {});
    p.kapat();
    bildir(bitti ? `"${kitap.title}" bitti` : fark > 0 ? `+${fark} sayfa kaydedildi` : 'Sayfa düzeltildi');
    if (fark > 0) yuzenMetin(`+${fark}`, [`[data-hareket="kitap-${kitap.id}"]`, '#halka-okuma']);
    if (bitti) konfeti();
  }

  function ciz() {
    const mevcut = kitap.currentPage || 0;
    const giris = el('input', { class: 'input input--big', type: 'number', inputMode: 'numeric', min: 0,
      max: kitap.totalPages, placeholder: mod === 'okudum' ? 'Kaç sayfa?' : 'Kaçıncı sayfa?',
      'aria-label': mod === 'okudum' ? 'Bugün okuduğun sayfa sayısı' : 'Kaldığın sayfa numarası' });
    const form = el('form', { class: 'row', onsubmit: (o) => { o.preventDefault(); kaydet(Number(giris.value)); } },
      giris, el('button', { class: 'btn btn--blue', type: 'submit', text: 'Kaydet' }));
    govde.replaceChildren(
      secenekler.length > 1
        ? el('div', { class: 'chips' }, secenekler.map((k) => el('button', {
          class: `chip ${k.id === kitap.id ? 'is-on' : ''}`, type: 'button', text: k.title,
          onclick: () => { kitap = k; ciz(); },
        })))
        : el('p', { class: 'muted', text: kitap.title }),
      el('div', { class: 'segment segment--two', role: 'radiogroup', 'aria-label': 'Kayıt türü' },
        [['okudum', 'Bugün okuduğum'], ['kaldigim', 'Kaldığım sayfa']].map(([kod, ad]) => el('button', {
          type: 'button', role: 'radio', 'aria-checked': String(kod === mod), text: ad,
          onclick: () => { mod = kod; moduSakla(kod); ciz(); },
        }))),
      mod === 'okudum'
        ? el('div', { class: 'chips chips--big' }, [5, 10, 20, 30].map((n) => el('button', {
          class: 'chip', type: 'button', text: `+${n}`, onclick: () => kaydet(n),
        })))
        : null,
      form,
      el('p', { class: 'muted', text: `Şu an ${mevcut}. sayfadasın · toplam ${kitap.totalPages} sayfa` }));
    giris.focus();
  }
  ciz();
}

/* ---------- Kitap ekleme / düzenleme / notlar ---------- */
function kitapPenceresi(kitap = null) {
  const yeniMi = !kitap;
  let renk = kitap?.color || RENKLER[0];
  let secilenDurum = kitap?.status || 'okuyorum';
  const kategoriler = [...new Set(durum.kitaplar.map((k) => k.category).filter(Boolean))];

  const ad = el('input', { class: 'input', id: 'k-ad', required: true, maxLength: 120, value: kitap?.title || '' });
  const yazar = el('input', { class: 'input', id: 'k-yazar', maxLength: 80, value: kitap?.author || '' });
  const toplam = el('input', { class: 'input', id: 'k-toplam', type: 'number', inputMode: 'numeric', min: 1, required: true,
    value: kitap?.totalPages || '' });
  const kategori = el('input', { class: 'input', id: 'k-kategori', maxLength: 40, value: kitap?.category || '', list: 'k-kategoriler' });
  const renkler = el('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Kapak rengi' });
  const durumlar = el('div', { class: 'segment', role: 'radiogroup', 'aria-label': 'Durum' });

  function secimleriCiz() {
    renkler.replaceChildren(...RENKLER.map((r) => el('button', {
      type: 'button', class: 'swatch', role: 'radio', 'aria-checked': String(r === renk), 'aria-label': `Renk ${r}`,
      style: `background:${r}`, onclick: () => { renk = r; secimleriCiz(); },
    })));
    durumlar.replaceChildren(...DURUMLAR.map(([kod, etiket]) => el('button', {
      type: 'button', role: 'radio', 'aria-checked': String(kod === secilenDurum), text: etiket,
      onclick: () => { secilenDurum = kod; secimleriCiz(); },
    })));
  }
  secimleriCiz();

  const alan = (etiket, giris) => el('label', { class: 'field' }, el('span', { text: etiket }), giris);
  const form = el('form', { class: 'stack', onsubmit: (o) => {
    o.preventDefault();
    const sayfaSayisi = Math.floor(Number(toplam.value));
    if (!ad.value.trim() || !(sayfaSayisi > 0)) { bildir('Kitap adı ve toplam sayfa gerekli'); return; }
    const veri = { title: ad.value.trim(), author: yazar.value.trim(), totalPages: sayfaSayisi,
      category: kategori.value.trim(), color: renk, status: secilenDurum };
    if (secilenDurum !== 'okuyacagim' && !kitap?.startedAt) veri.startedAt = durum.bugun;
    if (secilenDurum === 'bitti') {
      veri.currentPage = sayfaSayisi;
      if (!kitap?.finishedAt) veri.finishedAt = durum.bugun;
    } else if (kitap && (kitap.currentPage || 0) > sayfaSayisi) {
      veri.currentPage = sayfaSayisi;
    }
    if (yeniMi) { kitapEkle({ currentPage: 0, notes: [], ...veri }); filtre = secilenDurum; } else kitapGuncelle(kitap.id, veri);
    p.kapat();
    bildir(yeniMi ? 'Kitap eklendi' : 'Kitap güncellendi');
    if (!yeniMi && secilenDurum === 'bitti' && kitap.status !== 'bitti') konfeti();
  } },
  alan('Kitap adı', ad), alan('Yazar', yazar), alan('Toplam sayfa', toplam), alan('Kategori', kategori),
  el('datalist', { id: 'k-kategoriler' }, kategoriler.map((k) => el('option', { value: k }))),
  el('div', { class: 'field' }, el('span', { text: 'Kapak rengi' }), renkler),
  el('div', { class: 'field' }, el('span', { text: 'Durum' }), durumlar),
  el('button', { class: 'btn btn--blue', type: 'submit', text: yeniMi ? 'Kitabı ekle' : 'Değişiklikleri kaydet' }));

  const icerik = [form];
  if (!yeniMi) icerik.push(notlarBolumu(kitap), silBolumu(kitap, () => p.kapat()));
  const p = pencereAc(yeniMi ? 'Kitap ekle' : 'Kitap ayrıntıları', icerik);
  if (yeniMi) ad.focus();
}

function notlarBolumu(kitap) {
  let notlar = [...(kitap.notes || [])];
  const liste = el('div', { class: 'notes' });
  const metin = el('textarea', { class: 'input', rows: 3, maxLength: 2000, placeholder: 'Not ya da alıntı', 'aria-label': 'Not ya da alıntı' });
  const sayfa = el('input', { class: 'input input--narrow', type: 'number', inputMode: 'numeric', min: 1, placeholder: 'Sayfa', 'aria-label': 'Sayfa numarası (isteğe bağlı)' });

  function ciz() {
    liste.replaceChildren(...(notlar.length
      ? notlar.map((n) => el('div', { class: 'note' },
        el('p', { text: n.text }),
        el('div', { class: 'row row--between' },
          el('span', { class: 'muted', text: [n.page ? `s. ${n.page}` : '', n.createdAt ? tarihYaz(n.createdAt) : ''].filter(Boolean).join(' · ') }),
          el('button', { class: 'link-btn', type: 'button', text: 'Sil', onclick: async () => {
            if (!(await onayIste('Bu not silinsin mi?', 'Notu sil', true))) return;
            notlar = notlar.filter((x) => x.id !== n.id);
            kitapGuncelle(kitap.id, { notes: notlar });
            ciz();
          } }))))
      : [el('p', { class: 'muted', text: 'Henüz not yok.' })]));
  }
  ciz();

  return el('section', { class: 'stack sheet__section' },
    el('h3', { text: 'Notlar ve alıntılar' }),
    liste,
    el('form', { class: 'stack', onsubmit: (o) => {
      o.preventDefault();
      if (!metin.value.trim()) return;
      const not = { id: `n${Date.now()}`, text: metin.value.trim(), createdAt: durum.bugun };
      if (Number(sayfa.value) > 0) not.page = Math.floor(Number(sayfa.value));
      notlar = [...notlar, not];
      kitapGuncelle(kitap.id, { notes: notlar });
      metin.value = ''; sayfa.value = '';
      ciz();
    } },
    metin,
    el('div', { class: 'row' }, sayfa, el('button', { class: 'btn btn--ghost', type: 'submit', text: 'Not ekle' }))));
}

function silBolumu(kitap, kapat) {
  return el('section', { class: 'sheet__section' },
    el('button', { class: 'link-btn link-btn--danger', type: 'button', text: 'Kitabı sil', onclick: async () => {
      const tamam = await onayIste(`"${kitap.title}" ve notları silinsin mi? Günlük okuma kayıtların silinmez.`, 'Kitabı sil', true);
      if (!tamam) return;
      kitapSil(kitap.id);
      kapat();
      bildir('Kitap silindi');
    } }));
}
