// faith.js — dini gelişim modülü: namaz, Kur'an, zikir, dua, oruç, sadaka, ilim, alışkanlık, muhasebe
// Not: Bu dosya hiçbir ayet, hadis, dua metni ya da dini hüküm içermez. Zikir, dua ve sure adlarını kullanıcı yazar.
import { el, bildir, cubuk, pencereAc, onayIste, konfeti } from './ui.js';
import { gunGuncelle, ayarKaydet, topluYaz, artir, alanSil, diziyeEkle, dizidenCikar } from './db.js';
import { gunEkle, sonGunler, tarihYaz } from './stats.js';
import { ramazanBilgisi } from './hijri.js';

const kok = document.getElementById('tab-dini');
const ayarKok = document.getElementById('ayar-dini');

export const VAKITLER = [['sabah', 'Sabah'], ['ogle', 'Öğle'], ['ikindi', 'İkindi'], ['aksam', 'Akşam'], ['yatsi', 'Yatsı']];
const NAMAZ_DURUM = [['vaktinde', 'Vaktinde'], ['kaza', 'Kaza'], ['kilinmadi', 'Kılınmadı']];
const ORUC_TUR = [['farz', 'Farz'], ['nafile', 'Nafile'], ['kaza', 'Kaza']];
const EZBER_DURUM = [['basladim', 'Başladım'], ['ezberledim', 'Ezberledim'], ['tekrar', 'Tekrar gerekiyor']];
export const HEDEF_MADDELERI = [['prayers', 'Namaz'], ['quran', 'Kur\'an'], ['zikir', 'Zikir'], ['duas', 'Dua'],
  ['fast', 'Oruç'], ['sadaka', 'Sadaka'], ['ilim', 'İlim okuma'], ['habits', 'Alışkanlıklar']];
const VARSAYILAN_HEDEF_MADDELERI = ['prayers', 'quran', 'zikir', 'duas'];
const VARSAYILAN_ILIM = ['İlmihal', 'Tefsir', 'Siyer'];
const HATIM_SAYFA = 604;
const GERI_GUN = 30; // en çok kaç gün geriye kayıt girilebilir

let durum = { kitaplar: [], gunler: new Map(), ayarlar: {}, bugun: '' };
let seciliGun = '';
let sonBugun = '';      // durum nesnesi hep aynı olduğu için gün değişimi buradan anlaşılır
let orucAyi = '';      // 'YYYY-MM'
let ilimBaslik = '';
const canliCizimler = new Set(); // açık pencerelerin yeniden çizim işlevleri

/* ---------- Kısa erişimler ---------- */
const gun = (t = seciliGun) => durum.gunler.get(t) || {};
const ayar = () => durum.ayarlar;
const sayaclar = () => ayar().counters || {};
const liste = (anahtar) => ayar()[anahtar] || [];
const ilimBasliklari = () => ayar().ilimTopics || VARSAYILAN_ILIM;
const hedefMaddeleri = () => ayar().faithGoalItems || VARSAYILAN_HEDEF_MADDELERI;

/* ---------- Günlük dini hedef yüzdesi ----------
   Seçili maddelerin her biri 0–1 arası bir oran verir; yüzde bunların ortalamasıdır.
   Listesi boş olan madde (ör. hiç dua tanımlanmamışsa) hesaba katılmaz. */
export function diniOranlar(g, ayarlar) {
  const secili = ayarlar.faithGoalItems || VARSAYILAN_HEDEF_MADDELERI;
  const oran = {};
  const zikirler = ayarlar.zikirList || [];
  const dualar = ayarlar.duaList || [];
  const aliskanliklar = ayarlar.habitList || [];
  if (secili.includes('prayers')) {
    oran.prayers = VAKITLER.filter(([k]) => ['vaktinde', 'kaza'].includes(g.prayers?.[k])).length / VAKITLER.length;
  }
  if (secili.includes('quran')) oran.quran = (g.quranPages || 0) > 0 ? 1 : 0;
  if (secili.includes('zikir') && zikirler.length) {
    oran.zikir = zikirler.reduce((t, z) => t + Math.min(1, (g.zikir?.[z.id] || 0) / (z.target || 1)), 0) / zikirler.length;
  }
  if (secili.includes('duas') && dualar.length) {
    oran.duas = dualar.filter((d) => (g.duas || []).includes(d.id)).length / dualar.length;
  }
  if (secili.includes('fast')) oran.fast = g.fast ? 1 : 0;
  if (secili.includes('sadaka')) oran.sadaka = g.sadaka?.given ? 1 : 0;
  if (secili.includes('ilim')) oran.ilim = Object.values(g.ilim || {}).some((d) => d > 0) ? 1 : 0;
  if (secili.includes('habits') && aliskanliklar.length) {
    oran.habits = aliskanliklar.filter((a) => (g.habits || []).includes(a.id)).length / aliskanliklar.length;
  }
  return oran;
}

export function diniYuzde(g, ayarlar) {
  const degerler = Object.values(diniOranlar(g, ayarlar));
  if (!degerler.length) return 0;
  return Math.round((degerler.reduce((a, b) => a + b, 0) / degerler.length) * 100);
}

/* ---------- "Az önce işaretlendi" izi ----------
   Kayıt sonrası ekran yeniden çizilir; az önce dokunulan öğe bir kez "pop" animasyonu alsın diye izlenir. */
let taze = null;
const tazele = (anahtar) => { taze = { anahtar, zaman: Date.now() }; };
function tazeMi(anahtar) {
  if (taze && taze.anahtar === anahtar && Date.now() - taze.zaman < 1200) { taze = null; return true; }
  return false;
}

/* ---------- Küçük bileşenler ---------- */
function sayac(deger, degistir, etiket, min = 0) {
  return el('div', { class: 'stepper' },
    el('button', { class: 'icon-btn', type: 'button', 'aria-label': `${etiket}: azalt`, text: '−', disabled: deger <= min, onclick: () => degistir(-1) }),
    el('strong', { class: 'stepper__val', text: String(deger), 'aria-label': `${etiket}: ${deger}` }),
    el('button', { class: 'icon-btn', type: 'button', 'aria-label': `${etiket}: artır`, text: '+', onclick: () => degistir(1) }));
}

function secenekler(secili, liste2, sec, etiket, sinif = '', tazeSecim = false) {
  return el('div', { class: `segment ${sinif}`, role: 'radiogroup', 'aria-label': etiket },
    liste2.map(([kod, ad]) => el('button', {
      type: 'button', role: 'radio', 'aria-checked': String(kod === secili), text: ad, onclick: () => sec(kod),
      class: kod === secili && tazeSecim ? 'is-fresh' : null,
    })));
}

export function isaretListesi(maddeler, seciliIdler, degistir, bosMetin, grup = '') {
  if (!maddeler.length) return el('p', { class: 'muted', text: bosMetin });
  return el('div', { class: 'checks' }, maddeler.map((m) => {
    const isaretli = seciliIdler.includes(m.id);
    const yeni = isaretli && tazeMi(`${grup}:${m.id}`);
    return el('button', { class: `check ${isaretli ? 'is-on' : ''} ${yeni ? 'is-fresh' : ''}`, type: 'button', role: 'checkbox', 'aria-checked': String(isaretli),
      onclick: () => { if (!isaretli) tazele(`${grup}:${m.id}`); degistir(m.id, !isaretli); } },
    el('span', { class: 'check__box', 'aria-hidden': 'true' }),
    el('span', { class: 'check__text', text: m.name || m.text }));
  }));
}

// Yazarken kaydeden metin alanı: 1,5 sn duraklamada ve alandan çıkınca kaydeder
function metinAlani(deger, kaydet, ozellik = {}) {
  let zaman; let son = deger || '';
  const alan = el(ozellik.tekSatir ? 'input' : 'textarea', { class: 'input', rows: 2, maxLength: ozellik.max || 1000,
    placeholder: ozellik.yerTutucu || '', 'aria-label': ozellik.etiket, value: deger || '' });
  const yaz = () => { clearTimeout(zaman); if (alan.value !== son) { son = alan.value; kaydet(alan.value.trim()); } };
  alan.addEventListener('input', () => { clearTimeout(zaman); zaman = setTimeout(yaz, 1500); });
  alan.addEventListener('change', yaz);
  alan.addEventListener('blur', yaz);
  return alan;
}

const baslik = (metin, ...sag) => el('div', { class: 'row row--between' }, el('h2', { text: metin }), ...sag);
const duzenleDugmesi = (ad, ac) => el('button', { class: 'link-btn', type: 'button', text: 'Düzenle', 'aria-label': `${ad} listesini düzenle`, onclick: ac });

/* ---------- Bölümler ---------- */
function ozetBolumu() {
  const yuzde = diniYuzde(gun(), ayar());
  const enEski = gunEkle(durum.bugun, -GERI_GUN);
  return [
    el('div', { class: 'row row--between' },
      el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Önceki gün', text: '‹', disabled: seciliGun <= enEski,
        onclick: () => gunSec(gunEkle(seciliGun, -1)) }),
      el('div', { class: 'day-nav' },
        el('strong', { text: seciliGun === durum.bugun ? 'Bugün' : seciliGun === gunEkle(durum.bugun, -1) ? 'Dün' : tarihYaz(seciliGun, { day: 'numeric', month: 'long' }) }),
        seciliGun !== durum.bugun ? el('button', { class: 'link-btn', type: 'button', text: 'Bugüne dön', onclick: () => gunSec(durum.bugun) }) : null),
      el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sonraki gün', text: '›', disabled: seciliGun >= durum.bugun,
        onclick: () => gunSec(gunEkle(seciliGun, 1)) })),
    el('div', { class: 'row row--between' },
      el('span', { class: 'muted', text: 'Dini hedefler' }),
      el('p', { class: 'big-num' }, el('strong', { text: `%${yuzde}` }))),
    cubuk(yuzde / 100, 'green'),
  ];
}

/* ---------- Ramazan modu ----------
   Hicri 9. ayda önerilir; elle açılıp kapatılır. Vakit hesabı yapılmaz. */
function ramazanBolumu() {
  const r = ayar().ramadan || {};
  const bilgi = ramazanBilgisi(seciliGun, ayar().hijriOffset || 0);
  if (!r.on) {
    if (!bilgi || r.dismissedYear === bilgi.yil) return [];
    return [
      baslik('Ramazan'),
      el('p', { text: 'Hicri takvime göre Ramazan ayındasın. Ramazan modunu açmak ister misin?' }),
      el('div', { class: 'row' },
        el('button', { class: 'btn btn--green', type: 'button', text: 'Ramazan modunu aç', onclick: () => ayarKaydet({ ramadan: { on: true } }) }),
        el('button', { class: 'btn btn--ghost', type: 'button', text: 'Şimdi değil', onclick: () => ayarKaydet({ ramadan: { dismissedYear: bilgi.yil } }) })),
    ];
  }
  const kapat = el('button', { class: 'link-btn', type: 'button', text: 'Modu kapat', onclick: () => ayarKaydet({ ramadan: { on: false } }) });
  if (!bilgi) {
    return [baslik('Ramazan modu', kapat),
      el('p', { class: 'muted', text: 'Seçili gün Hicri takvime göre Ramazan ayında değil. Tarih bir gün kayıksa Ayarlar\'dan Hicri düzeltmeyi değiştir.' })];
  }
  const tutulan = bilgi.gunler.filter((t) => gun(t).fast === 'farz').length;
  const hedefSayfa = (r.hatimTarget || 1) * HATIM_SAYFA;
  const okunan = bilgi.gunler.reduce((a, t) => a + (gun(t).quranPages || 0), 0);
  const oncekiOkunan = bilgi.gunler.filter((t) => t < seciliGun).reduce((a, t) => a + (gun(t).quranPages || 0), 0);
  const kalanGun = bilgi.uzunluk - bilgi.gun + 1;
  const gunlukGereken = Math.ceil(Math.max(0, hedefSayfa - oncekiOkunan) / kalanGun);
  const bugunOkunan = gun().quranPages || 0;
  const oruclu = gun().fast === 'farz';
  return [
    baslik('Ramazan', kapat),
    el('div', { class: 'row row--between' },
      el('p', { class: 'big-num' }, el('strong', { text: `${bilgi.gun}` }), ` / ${bilgi.uzunluk}. gün`),
      el('span', { class: 'muted', text: `Tutulan oruç: ${tutulan}` })),
    cubuk(bilgi.gun / bilgi.uzunluk, 'green'),
    el('div', { class: 'checks' },
      el('button', { class: `check ${oruclu ? 'is-on' : ''}`, type: 'button', role: 'checkbox', 'aria-checked': String(oruclu),
        onclick: () => orucAyarla(seciliGun, oruclu ? null : 'farz') },
      el('span', { class: 'check__box', 'aria-hidden': 'true' }), el('span', { class: 'check__text', text: 'Bu gün oruç tuttum' })),
      el('button', { class: `check ${gun().teravih ? 'is-on' : ''}`, type: 'button', role: 'checkbox', 'aria-checked': String(Boolean(gun().teravih)),
        onclick: () => gunGuncelle(seciliGun, { teravih: gun().teravih ? alanSil() : true }) },
      el('span', { class: 'check__box', 'aria-hidden': 'true' }), el('span', { class: 'check__text', text: 'Teravih kıldım' }))),
    el('div', { class: 'sub' },
      el('div', { class: 'row row--between' },
        el('span', { text: `Ramazan hatim hedefi: ${r.hatimTarget || 1} hatim` }),
        el('span', { class: 'muted', text: `${okunan} / ${hedefSayfa} sayfa` })),
      cubuk(okunan / hedefSayfa, 'green'),
      el('p', { text: gunlukGereken > 0
        ? `Bu gün gereken: ${gunlukGereken} sayfa · okunan: ${bugunOkunan}`
        : 'Hatim hedefine ulaşıldı.' })),
  ];
}

function namazSatirlari(tarih, baglam = 'sekme') {
  const kayit = gun(tarih).prayers || {};
  return el('div', { class: 'prayers' }, VAKITLER.map(([kod, ad]) => el('div', { class: 'prayer' },
    el('span', { class: 'prayer__name', text: ad }),
    secenekler(kayit[kod], NAMAZ_DURUM, (secim) => {
      // Aynı seçeneğe tekrar dokunmak kaydı temizler
      if (kayit[kod] !== secim) tazele(`namaz:${baglam}:${kod}`);
      gunGuncelle(tarih, { prayers: { [kod]: kayit[kod] === secim ? alanSil() : secim } });
    }, `${ad} namazı`, 'segment--prayer', Boolean(kayit[kod]) && tazeMi(`namaz:${baglam}:${kod}`)))));
}

function namazBolumu() {
  const borc = sayaclar().kazaPrayerDebt || 0;
  const bugunKaza = gun().kazaPrayed || 0;
  const borcKutusu = el('input', { class: 'input input--narrow', type: 'number', inputMode: 'numeric', min: 0, value: borc,
    'aria-label': 'Toplam kaza namazı borcu', onchange: (o) => {
      const n = Math.max(0, Math.floor(Number(o.target.value) || 0));
      ayarKaydet({ counters: { kazaPrayerDebt: n } });
    } });
  return [
    baslik('Namaz'),
    namazSatirlari(seciliGun),
    el('div', { class: 'sub' },
      el('div', { class: 'row row--between' },
        el('span', { text: 'Bu gün kılınan kaza' }),
        sayac(bugunKaza, (d) => {
          if (d < 0 && bugunKaza <= 0) return;
          // Kılınan kaza, borç varsa borcu 1 azaltır. Kaç tanesinin borçtan düştüğü günde tutulur
          // (kazaFromDebt); geri alınca yalnızca borçtan düşülmüş olanlar borca geri eklenir.
          const borctanDusen = gun().kazaFromDebt || 0;
          const parca = { kazaPrayed: artir(d) };
          const islemler = [{ gun: seciliGun, parca }];
          if (d > 0 && borc > 0) {
            parca.kazaFromDebt = artir(1);
            islemler.push({ ayar: { counters: { kazaPrayerDebt: artir(-1) } } });
          }
          if (d < 0 && borctanDusen > 0) {
            parca.kazaFromDebt = artir(-1);
            islemler.push({ ayar: { counters: { kazaPrayerDebt: artir(1) } } });
          }
          topluYaz(islemler);
        }, 'Bu gün kılınan kaza namazı')),
      el('div', { class: 'row row--between' },
        el('span', { text: 'Toplam kaza borcu' }),
        el('div', { class: 'row' },
          el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Kaza borcunu azalt', text: '−', disabled: borc <= 0,
            onclick: () => ayarKaydet({ counters: { kazaPrayerDebt: artir(-1) } }) }),
          borcKutusu,
          el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Kaza borcunu artır', text: '+',
            onclick: () => ayarKaydet({ counters: { kazaPrayerDebt: artir(1) } }) })))),
  ];
}

function haftaBolumu() {
  const gunler = sonGunler(durum.bugun, 7);
  const simge = { vaktinde: '✓', kaza: 'K', kilinmadi: '✕' };
  const ad = { vaktinde: 'vaktinde', kaza: 'kaza', kilinmadi: 'kılınmadı' };
  return [
    baslik('Haftalık namaz tablosu'),
    el('div', { class: 'week', role: 'table', 'aria-label': 'Son 7 günün namazları' },
      el('div', { class: 'week__row', role: 'row' },
        el('span', { role: 'columnheader' }),
        gunler.map((t) => el('span', { class: 'week__head muted', role: 'columnheader', text: tarihYaz(t, { weekday: 'short' }) }))),
      VAKITLER.map(([kod, vakitAdi]) => el('div', { class: 'week__row', role: 'row' },
        el('span', { class: 'week__name muted', role: 'rowheader', text: vakitAdi }),
        gunler.map((t) => {
          const d = gun(t).prayers?.[kod];
          return el('span', { class: 'week__cell', role: 'cell', dataset: { durum: d || 'bos' }, text: simge[d] || '',
            'aria-label': `${tarihYaz(t, { day: 'numeric', month: 'long' })} ${vakitAdi}: ${ad[d] || 'girilmedi'}` });
        })))),
    el('p', { class: 'muted', text: '✓ vaktinde · K kaza · ✕ kılınmadı' }),
  ];
}

function kuranBolumu() {
  const bugunSayfa = gun().quranPages || 0;
  const hatimSayfa = sayaclar().hatimPage || 0;
  const hatimSayisi = sayaclar().hatimCount || 0;
  const ekle = (n) => {
    if (n < 0 && bugunSayfa + n < 0) return;
    let yeni = hatimSayfa + n;
    const sayacParca = {};
    if (yeni >= HATIM_SAYFA) { yeni -= HATIM_SAYFA; sayacParca.hatimCount = artir(1); bildir('Hatim tamamlandı'); }
    if (yeni < 0) yeni = 0;
    sayacParca.hatimPage = yeni;
    topluYaz([{ gun: seciliGun, parca: { quranPages: artir(n) } }, { ayar: { counters: sayacParca } }]);
  };
  return [
    baslik('Kur\'an'),
    el('div', { class: 'row row--between' },
      el('span', { text: 'Bu gün okunan sayfa' }),
      sayac(bugunSayfa, ekle, 'Kur\'an sayfası')),
    el('div', { class: 'chips' }, [2, 5, 10, 20].map((n) => el('button', { class: 'chip chip--green', type: 'button', text: `+${n}`, onclick: () => ekle(n) }))),
    el('div', { class: 'sub' },
      el('div', { class: 'row row--between' },
        el('span', { text: `Hatim: ${hatimSayfa} / ${HATIM_SAYFA} sayfa` }),
        el('span', { class: 'muted', text: `Biten hatim: ${hatimSayisi}` })),
      cubuk(hatimSayfa / HATIM_SAYFA, 'green'),
      el('label', { class: 'row row--between' },
        el('span', { class: 'muted', text: 'Hatimde kaldığım sayfa' }),
        el('input', { class: 'input input--narrow', type: 'number', inputMode: 'numeric', min: 0, max: HATIM_SAYFA - 1, value: hatimSayfa,
          onchange: (o) => {
            const n = Math.min(HATIM_SAYFA - 1, Math.max(0, Math.floor(Number(o.target.value) || 0)));
            ayarKaydet({ counters: { hatimPage: n } });
          } }))),
  ];
}

function ezberBolumu() {
  const ezberler = liste('ezberList');
  const kaydet = (yeni) => ayarKaydet({ ezberList: yeni });
  const adKutusu = el('input', { class: 'input', maxLength: 60, placeholder: 'Sure adı', 'aria-label': 'Sure adı' });
  return [
    baslik('Ezber listesi'),
    ezberler.length
      ? el('div', { class: 'stack' }, ezberler.map((e) => el('div', { class: 'memo' },
        el('div', { class: 'row row--between' },
          el('strong', { text: e.name }),
          el('button', { class: 'link-btn link-btn--danger', type: 'button', text: 'Sil', 'aria-label': `${e.name} ezberini sil`, onclick: async () => {
            if (await onayIste(`"${e.name}" listeden silinsin mi?`, 'Sil', true)) kaydet(ezberler.filter((x) => x.id !== e.id));
          } })),
        secenekler(e.status, EZBER_DURUM, (s) => kaydet(ezberler.map((x) => (x.id === e.id ? { ...x, status: s } : x))), `${e.name} durumu`),
        el('div', { class: 'row row--between' },
          el('span', { class: 'muted', text: e.lastReview ? `Son tekrar: ${tarihYaz(e.lastReview, { day: 'numeric', month: 'long' })}` : 'Henüz tekrar yok' }),
          el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: 'Bugün tekrar ettim', disabled: e.lastReview === durum.bugun,
            onclick: () => kaydet(ezberler.map((x) => (x.id === e.id ? { ...x, lastReview: durum.bugun } : x))) })))))
      : el('p', { class: 'muted', text: 'Listen boş. Ezberlediğin ya da ezberlemeye başladığın sureyi ekle.' }),
    el('form', { class: 'row', onsubmit: (o) => {
      o.preventDefault();
      const ad = adKutusu.value.trim();
      if (!ad) return;
      kaydet([...ezberler, { id: `e${Date.now()}`, name: ad, status: 'basladim', lastReview: null }]);
      adKutusu.value = '';
    } }, adKutusu, el('button', { class: 'btn btn--green btn--small', type: 'submit', text: 'Ekle' })),
  ];
}

function duaBolumu() {
  return [
    baslik('Dualar', duzenleDugmesi('Dua', () => listeDuzenle('Dualarım', 'duaList', { alan: 'text', yerTutucu: 'Dua maddesi (metni sen yazarsın)' }))),
    isaretListesi(liste('duaList'), gun().duas || [],
      (id, ac) => gunGuncelle(seciliGun, { duas: ac ? diziyeEkle(id) : dizidenCikar(id) }),
      'Henüz dua maddesi yok. "Düzenle" ile kendi maddelerini ekle.', 'dua'),
  ];
}

function orucBolumu() {
  const borc = sayaclar().kazaFastDebt || 0;
  if (!orucAyi) orucAyi = durum.bugun.slice(0, 7);
  const ilkGun = `${orucAyi}-01`;
  const bosluk = (new Date(`${ilkGun}T00:00:00Z`).getUTCDay() + 6) % 7;
  const gunSayisi = new Date(Date.UTC(Number(orucAyi.slice(0, 4)), Number(orucAyi.slice(5, 7)), 0)).getUTCDate();
  const oncekiAy = gunEkle(ilkGun, -1).slice(0, 7);
  const sonrakiAy = gunEkle(ilkGun, gunSayisi).slice(0, 7);
  const enEskiAy = gunEkle(durum.bugun, -360).slice(0, 7);
  const harf = { farz: 'F', nafile: 'N', kaza: 'K' };

  const hucreler = Array.from({ length: bosluk }, () => el('span'));
  for (let g = 1; g <= gunSayisi; g += 1) {
    const t = `${orucAyi}-${String(g).padStart(2, '0')}`;
    const tur = gun(t).fast;
    hucreler.push(el('button', { class: 'cal__day', type: 'button', disabled: t > durum.bugun, dataset: { tur: tur || 'yok', bugun: String(t === durum.bugun) },
      'aria-label': `${tarihYaz(t)}: ${tur ? `${tur} orucu` : 'oruç yok'}`, onclick: () => orucSec(t) },
    el('span', { text: String(g) }), tur ? el('small', { text: harf[tur] }) : null));
  }
  return [
    baslik('Oruç'),
    el('div', { class: 'row row--between' },
      el('span', { text: 'Bu gün' }),
      secenekler(gun().fast, ORUC_TUR, (tur) => orucAyarla(seciliGun, gun().fast === tur ? null : tur), 'Bu günün orucu', 'segment--inline')),
    el('div', { class: 'row row--between' },
      el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Önceki ay', text: '‹', disabled: orucAyi <= enEskiAy,
        onclick: () => { orucAyi = oncekiAy; bolumuCiz('oruc'); } }),
      el('strong', { text: tarihYaz(ilkGun, { month: 'long', year: 'numeric' }) }),
      el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sonraki ay', text: '›', disabled: sonrakiAy > durum.bugun.slice(0, 7),
        onclick: () => { orucAyi = sonrakiAy; bolumuCiz('oruc'); } })),
    el('div', { class: 'cal' },
      ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((g) => el('span', { class: 'cal__head muted', text: g })),
      hucreler),
    el('p', { class: 'muted', text: 'F farz · N nafile · K kaza. Bir güne dokunarak işaretle.' }),
    el('div', { class: 'sub' },
      el('div', { class: 'row row--between' },
        el('span', { text: 'Kaza orucu borcu' }),
        sayac(borc, (d) => ayarKaydet({ counters: { kazaFastDebt: artir(d) } }), 'Kaza orucu borcu'))),
  ];
}

// Orucu ayarlar. Kaza olarak işaretlenince, borç varsa borç 1 azalır (günde fastFromDebt ile işaretlenir);
// kaza işareti kaldırılınca yalnızca borçtan düşülmüşse borca geri eklenir.
function orucAyarla(tarih, yeni) {
  const eski = gun(tarih).fast || null;
  if (eski === yeni) return;
  const parca = { fast: yeni || alanSil() };
  const islemler = [{ gun: tarih, parca }];
  const borc = sayaclar().kazaFastDebt || 0;
  if (eski === 'kaza' && gun(tarih).fastFromDebt) {
    parca.fastFromDebt = alanSil();
    islemler.push({ ayar: { counters: { kazaFastDebt: artir(1) } } });
  }
  if (yeni === 'kaza' && borc > 0) {
    parca.fastFromDebt = true;
    islemler.push({ ayar: { counters: { kazaFastDebt: artir(-1) } } });
  }
  topluYaz(islemler);
}

function orucSec(tarih) {
  const p = pencereAc(tarihYaz(tarih), el('div', { class: 'stack' },
    ORUC_TUR.map(([kod, ad]) => el('button', { class: `btn ${gun(tarih).fast === kod ? 'btn--green' : 'btn--ghost'}`, type: 'button', text: `${ad} orucu`,
      onclick: () => { orucAyarla(tarih, kod); p.kapat(); } })),
    gun(tarih).fast ? el('button', { class: 'link-btn link-btn--danger', type: 'button', text: 'İşareti kaldır',
      onclick: () => { orucAyarla(tarih, null); p.kapat(); } }) : null));
}

function sadakaBolumu() {
  const s = gun().sadaka || {};
  return [
    baslik('Sadaka'),
    el('div', { class: 'row row--between' },
      el('span', { text: 'Bu gün verildi mi?' }),
      secenekler(s.given === true ? 'evet' : s.given === false ? 'hayir' : null, [['evet', 'Evet'], ['hayir', 'Hayır']],
        // Aynı seçeneğe tekrar dokunmak kaydı temizler
        (k) => gunGuncelle(seciliGun, { sadaka: { given: (k === 'evet') === s.given ? alanSil() : k === 'evet' } }), 'Sadaka verildi mi', 'segment--inline segment--two')),
    metinAlani(s.note, (metin) => gunGuncelle(seciliGun, { sadaka: { note: metin || alanSil() } }),
      { tekSatir: true, max: 140, yerTutucu: 'Kısa not (isteğe bağlı)', etiket: 'Sadaka notu' }),
  ];
}

function ilimBolumu() {
  const basliklar = ilimBasliklari();
  if (!basliklar.includes(ilimBaslik)) ilimBaslik = basliklar[0] || '';
  const kayit = gun().ilim || {};
  const toplam = Object.values(kayit).reduce((a, b) => a + b, 0);
  const ekle = (dk) => {
    if (!ilimBaslik) { bildir('Önce bir başlık ekle'); return; }
    if (!(dk > 0)) return;
    gunGuncelle(seciliGun, { ilim: { [ilimBaslik]: artir(dk) } });
    bildir(`${ilimBaslik}: +${dk} dk`);
  };
  const ozel = el('input', { class: 'input input--narrow', type: 'number', inputMode: 'numeric', min: 1, placeholder: 'dk', 'aria-label': 'Dakika' });
  return [
    baslik('İlim okuma', duzenleDugmesi('İlim başlığı', () => listeDuzenle('İlim başlıkları', 'ilimTopics', { duz: true, yerTutucu: 'Başlık (ör. fıkıh)' }))),
    el('div', { class: 'chips' }, basliklar.map((b) => el('button', { class: `chip chip--pick ${b === ilimBaslik ? 'is-on' : ''}`, type: 'button', 'aria-pressed': String(b === ilimBaslik),
      text: kayit[b] ? `${b} · ${kayit[b]} dk` : b, onclick: () => { ilimBaslik = b; bolumuCiz('ilim'); } }))),
    el('div', { class: 'chips' }, [10, 15, 30].map((n) => el('button', { class: 'chip chip--green', type: 'button', text: `+${n} dk`, onclick: () => ekle(n) }))),
    el('form', { class: 'row', onsubmit: (o) => { o.preventDefault(); ekle(Math.floor(Number(ozel.value))); ozel.value = ''; } },
      ozel, el('button', { class: 'btn btn--ghost btn--small', type: 'submit', text: 'Dakika ekle' }),
      el('span', { class: 'muted', text: `Bu gün toplam ${toplam} dk` })),
    Object.entries(kayit).some(([b, d]) => d > 0 && !basliklar.includes(b))
      ? el('p', { class: 'muted', text: `Silinmiş başlıklardaki kayıt: ${Object.entries(kayit).filter(([b, d]) => d > 0 && !basliklar.includes(b)).map(([b, d]) => `${b} ${d} dk`).join(', ')}` })
      : null,
    toplam > 0 ? el('button', { class: 'link-btn', type: 'button', text: `"${ilimBaslik}" kaydını sıfırla`, hidden: !kayit[ilimBaslik],
      onclick: () => gunGuncelle(seciliGun, { ilim: { [ilimBaslik]: alanSil() } }) }) : null,
  ];
}

function aliskanlikBolumu() {
  return [
    baslik('Alışkanlıklarım', duzenleDugmesi('Alışkanlık', () => listeDuzenle('Alışkanlıklarım', 'habitList', { yerTutucu: 'Alışkanlık adı' }))),
    isaretListesi(liste('habitList'), gun().habits || [],
      (id, ac) => gunGuncelle(seciliGun, { habits: ac ? diziyeEkle(id) : dizidenCikar(id) }),
      'Henüz alışkanlık yok. "Düzenle" ile kendi maddeni ekle.', 'aliskanlik'),
  ];
}

function muhasebeBolumu() {
  const m = gun().muhasebe || {};
  return [
    baslik('Günlük muhasebe'),
    el('p', { class: 'muted', text: 'İsteğe bağlı. Yazdıkların kendiliğinden kaydedilir.' }),
    el('label', { class: 'field' }, el('span', { text: 'Bugün iyi yaptığım' }),
      metinAlani(m.good, (metin) => gunGuncelle(seciliGun, { muhasebe: { good: metin || alanSil() } }), { etiket: 'Bugün iyi yaptığım' })),
    el('label', { class: 'field' }, el('span', { text: 'Yarın daha iyi yapacağım' }),
      metinAlani(m.better, (metin) => gunGuncelle(seciliGun, { muhasebe: { better: metin || alanSil() } }), { etiket: 'Yarın daha iyi yapacağım' })),
  ];
}

/* ---------- Zikir ----------
   Dokunuşlar ekranda anında sayılır; veritabanına 1,2 sn'lik duraklamada toplu gider. */
const bekleyen = new Map(); // 'tarih|zikirId' → henüz gönderilmemiş dokunuş
let zikirZamanlayici;
const canliPedler = new Set();

const zikirSayisi = (tarih, id) => (gun(tarih).zikir?.[id] || 0) + (bekleyen.get(`${tarih}|${id}`) || 0);

export function zikirGonder() {
  clearTimeout(zikirZamanlayici);
  const gruplar = {};
  bekleyen.forEach((n, anahtar) => {
    if (!n) return;
    const [t, id] = anahtar.split('|');
    (gruplar[t] ||= {})[id] = n;
  });
  bekleyen.clear();
  Object.entries(gruplar).forEach(([t, zikirler]) => {
    // Sayı ekranda geri düşmesin diye yerel kopyayı da hemen güncelle
    const g = { ...gun(t) };
    g.zikir = { ...(g.zikir || {}) };
    const parca = {};
    Object.entries(zikirler).forEach(([id, n]) => { g.zikir[id] = (g.zikir[id] || 0) + n; parca[id] = artir(n); });
    durum.gunler.set(t, g);
    gunGuncelle(t, { zikir: parca });
  });
}

function sonZikir() { try { return localStorage.getItem('son-zikir') || ''; } catch { return ''; } }

function zikirPedi() {
  let aktif = sonZikir();
  const cipler = el('div', { class: 'chips' });
  const sayi = el('strong', { class: 'zikir__count', text: '0' });
  const hedefMetni = el('span', { class: 'zikir__target' });
  const ped = el('button', { class: 'zikir__pad', type: 'button' }, sayi, hedefMetni);
  const geriAl = el('button', { class: 'link-btn', type: 'button', text: '1 geri al' });
  const bos = el('div', { class: 'stack' },
    el('p', { class: 'muted', text: 'Henüz zikir tanımlı değil. Adını ve hedefini sen belirlersin.' }),
    el('button', { class: 'btn btn--green', type: 'button', text: 'Zikir ekle', onclick: zikirListesiniAc }));
  const dolu = el('div', { class: 'stack' }, cipler, ped, el('div', { class: 'row row--between' }, geriAl,
    el('span', { class: 'muted', text: 'Dokunarak say' })));
  const dugum = el('div', { class: 'zikir' }, bos, dolu);

  const aktifZikir = () => liste('zikirList').find((z) => z.id === aktif);

  function guncelle() {
    const zikirler = liste('zikirList');
    bos.hidden = zikirler.length > 0;
    dolu.hidden = zikirler.length === 0;
    if (!zikirler.length) return;
    if (!aktifZikir()) aktif = zikirler[0].id;
    const z = aktifZikir();
    const n = zikirSayisi(seciliGun, z.id);
    cipler.replaceChildren(...zikirler.map((x) => el('button', { class: `chip chip--pick ${x.id === aktif ? 'is-on' : ''}`, type: 'button', 'aria-pressed': String(x.id === aktif),
      text: `${x.name} · ${zikirSayisi(seciliGun, x.id)}`, onclick: () => {
        aktif = x.id;
        try { localStorage.setItem('son-zikir', aktif); } catch { /* yok say */ }
        guncelle();
      } })));
    sayi.textContent = String(n);
    hedefMetni.textContent = `/ ${z.target}`;
    ped.setAttribute('aria-label', `${z.name}: ${n} / ${z.target}. Saymak için dokun.`);
    ped.classList.toggle('is-done', n >= z.target);
    geriAl.disabled = n <= 0;
  }

  function say(delta, olay) {
    const z = aktifZikir();
    if (!z) return;
    const once = zikirSayisi(seciliGun, z.id);
    if (delta < 0 && once <= 0) return;
    const anahtar = `${seciliGun}|${z.id}`;
    bekleyen.set(anahtar, (bekleyen.get(anahtar) || 0) + delta);
    clearTimeout(zikirZamanlayici);
    zikirZamanlayici = setTimeout(zikirGonder, 1200);
    const sonra = once + delta;
    if (delta > 0) {
      dalga(ped, olay);
      const esik = [...new Set([33, 99, z.target])].find((m) => once < m && sonra >= m);
      if (esik) {
        navigator.vibrate?.([40, 60, 40]);
        ped.classList.remove('is-pop'); void ped.offsetWidth; ped.classList.add('is-pop');
        bildir(esik === z.target ? `${z.name}: hedef tamam (${esik})` : `${z.name}: ${esik}`);
        if (esik === z.target) konfeti({ adet: 28 });
      } else {
        navigator.vibrate?.(12);
      }
    }
    canliPedler.forEach((p) => p.guncelle());
  }

  ped.addEventListener('pointerdown', (o) => { if (o.button === 0) say(1, o); });
  ped.addEventListener('keydown', (o) => { if (o.key === 'Enter' || o.key === ' ') { o.preventDefault(); say(1); } });
  geriAl.addEventListener('click', () => say(-1));
  guncelle();
  return { dugum, guncelle };
}

// Dokunulan noktadan yayılan dalga (yalnızca transform ve opacity)
function dalga(ped, olay) {
  const kutu = ped.getBoundingClientRect();
  const x = olay ? olay.clientX - kutu.left : kutu.width / 2;
  const y = olay ? olay.clientY - kutu.top : kutu.height / 2;
  const d = el('span', { class: 'ripple', style: `left:${x}px;top:${y}px` });
  ped.append(d);
  setTimeout(() => d.remove(), 600);
}

const zikirListesiniAc = () => listeDuzenle('Zikirlerim', 'zikirList', { hedefli: true, yerTutucu: 'Zikir adı' });

let anaPed = null;
function zikirBolumu(kap) {
  // Ped bir kez kurulur ve yerinde güncellenir; böylece hızlı dokunuşlar yeniden çizimde kaybolmaz
  if (!anaPed) {
    anaPed = zikirPedi();
    canliPedler.add(anaPed);
    kap.replaceChildren(baslik('Zikir', duzenleDugmesi('Zikir', zikirListesiniAc)), anaPed.dugum);
  } else {
    anaPed.guncelle();
  }
}

/* ---------- Liste düzenleme penceresi (zikir, dua, alışkanlık, ilim başlığı) ---------- */
function listeDuzenle(baslikMetni, anahtar, { hedefli = false, duz = false, alan = 'name', yerTutucu = '' } = {}) {
  const oku = () => (duz ? (ayar()[anahtar] || (anahtar === 'ilimTopics' ? VARSAYILAN_ILIM : [])).map((ad) => ({ id: ad, name: ad })) : liste(anahtar));
  const yaz = (maddeler) => ayarKaydet({ [anahtar]: duz ? maddeler.map((m) => m.name) : maddeler });
  const govde = el('div', { class: 'stack' });
  const adKutusu = el('input', { class: 'input', maxLength: 120, placeholder: yerTutucu, 'aria-label': yerTutucu });
  const hedefKutusu = hedefli ? el('input', { class: 'input input--narrow', type: 'number', inputMode: 'numeric', min: 1, placeholder: 'Hedef', 'aria-label': 'Günlük hedef sayı' }) : null;

  function ciz() {
    const maddeler = oku();
    govde.replaceChildren(
      maddeler.length
        ? el('div', { class: 'stack' }, maddeler.map((m) => el('div', { class: 'row row--between list-item' },
          el('span', { class: 'list-item__text', text: hedefli ? `${m[alan]} · hedef ${m.target}` : m[alan] }),
          el('button', { class: 'link-btn link-btn--danger', type: 'button', text: 'Sil', 'aria-label': `${m[alan]} maddesini sil`, onclick: async () => {
            if (!(await onayIste(`"${m[alan]}" silinsin mi? Geçmiş günlerdeki kayıtlar silinmez.`, 'Sil', true))) return;
            yaz(oku().filter((x) => x.id !== m.id));
          } }))))
        : el('p', { class: 'muted', text: 'Liste boş.' }),
      el('form', { class: 'row', onsubmit: (o) => {
        o.preventDefault();
        const ad = adKutusu.value.trim();
        if (!ad) return;
        const mevcut = oku();
        if (duz && mevcut.some((m) => m.name === ad)) { bildir('Bu başlık zaten var'); return; }
        const yeni = duz ? { id: ad, name: ad } : { id: `${anahtar[0]}${Date.now()}`, [alan]: ad };
        if (hedefli) {
          const hedef = Math.floor(Number(hedefKutusu.value));
          if (!(hedef > 0)) { bildir('Hedef sayıyı yaz (ör. 33)'); return; }
          yeni.target = hedef;
          hedefKutusu.value = '';
        }
        yaz([...mevcut, yeni]);
        adKutusu.value = '';
        adKutusu.focus();
      } }, adKutusu, hedefKutusu, el('button', { class: 'btn btn--green btn--small', type: 'submit', text: 'Ekle' })));
  }
  ciz();
  const p = pencereAc(baslikMetni, govde);
  canliCizimler.add(ciz);
  p.pencere.addEventListener('close', () => canliCizimler.delete(ciz));
}

/* ---------- Hızlı ekleme (Bugün sekmesinden) ---------- */
export function hizliNamaz() {
  const govde = el('div');
  const ciz = () => govde.replaceChildren(namazSatirlari(durum.bugun, 'hizli'));
  ciz();
  const p = pencereAc('Bugünün namazları', govde);
  canliCizimler.add(ciz);
  p.pencere.addEventListener('close', () => canliCizimler.delete(ciz));
}

export function hizliZikir() {
  const onceki = seciliGun;
  const acilisGunu = durum.bugun;
  seciliGun = durum.bugun; // hızlı zikir her zaman bugüne yazar
  const ped = zikirPedi();
  canliPedler.add(ped);
  const p = pencereAc('Zikir', ped.dugum);
  p.pencere.addEventListener('close', () => {
    canliPedler.delete(ped);
    zikirGonder();
    seciliGun = durum.bugun === acilisGunu ? onceki || durum.bugun : durum.bugun; // gece yarısı geçtiyse eski güne dönme
    hepsiniCiz();
  });
}

/* ---------- Çizim düzeni ---------- */
const BOLUMLER = [
  ['ozet', ozetBolumu], ['ramazan', ramazanBolumu], ['namaz', namazBolumu], ['zikir', null], ['kuran', kuranBolumu], ['dua', duaBolumu],
  ['oruc', orucBolumu], ['sadaka', sadakaBolumu], ['ilim', ilimBolumu], ['aliskanlik', aliskanlikBolumu],
  ['muhasebe', muhasebeBolumu], ['hafta', haftaBolumu], ['ezber', ezberBolumu],
];
const kaplar = new Map();

function yaziliyor(kap) {
  const a = document.activeElement;
  return a && kap.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'checkbox'));
}

function bolumuCiz(ad) {
  const kap = kaplar.get(ad);
  if (ad === 'zikir') { zikirBolumu(kap); return; }
  if (yaziliyor(kap)) return; // kullanıcı yazarken alanı elinden alma
  const icerik = BOLUMLER.find(([a]) => a === ad)[1]().filter(Boolean);
  kap.hidden = icerik.length === 0; // içeriği olmayan bölüm (ör. Ramazan dışı) hiç görünmez
  kap.replaceChildren(...icerik);
}

function hepsiniCiz() {
  BOLUMLER.forEach(([ad]) => bolumuCiz(ad));
  canliPedler.forEach((p) => p.guncelle());
  canliCizimler.forEach((f) => f());
  ayarlariCiz();
}

function gunSec(t) {
  zikirGonder();
  seciliGun = t;
  hepsiniCiz();
}

function ayarlariCiz() {
  if (yaziliyor(ayarKok)) return;
  const secili = hedefMaddeleri();
  ayarKok.replaceChildren(
    el('h2', { text: 'Dini hedef yüzdesi' }),
    el('p', { class: 'muted', text: 'Günlük yüzdeye hangi maddeler dahil olsun?' }),
    isaretListesi(HEDEF_MADDELERI.map(([id, name]) => ({ id, name })), secili, (id, ac) => {
      ayarKaydet({ faithGoalItems: ac ? [...secili, id] : secili.filter((x) => x !== id) });
    }, ''),
    el('h2', { text: 'Listelerim' }),
    el('div', { class: 'stack' },
      el('button', { class: 'btn btn--ghost', type: 'button', text: 'Zikirleri düzenle', onclick: zikirListesiniAc }),
      el('button', { class: 'btn btn--ghost', type: 'button', text: 'Duaları düzenle',
        onclick: () => listeDuzenle('Dualarım', 'duaList', { alan: 'text', yerTutucu: 'Dua maddesi (metni sen yazarsın)' }) }),
      el('button', { class: 'btn btn--ghost', type: 'button', text: 'Alışkanlıkları düzenle',
        onclick: () => listeDuzenle('Alışkanlıklarım', 'habitList', { yerTutucu: 'Alışkanlık adı' }) }),
      el('button', { class: 'btn btn--ghost', type: 'button', text: 'İlim başlıklarını düzenle',
        onclick: () => listeDuzenle('İlim başlıkları', 'ilimTopics', { duz: true, yerTutucu: 'Başlık (ör. fıkıh)' }) })));
}

// İlk açılışta ve gece yarısı geçişinde seçili gün bugüne gelir. Yazılan not önce yazıldığı güne kaydedilir (alandan
// çıkınca kaydeder), sonra gün değişir; böylece bir sonraki dokunuş eski güne yazılmaz.
function bugunuIzle() {
  if (durum.bugun === sonBugun) return;
  if (yaziliyor(kok)) {
    document.activeElement.blur();
    bildir('Yeni gün başladı. Notun önceki günde kaldı.');
  }
  sonBugun = durum.bugun;
  seciliGun = durum.bugun;
}

export function diniCiz(yeniDurum) {
  durum = yeniDurum;
  if (!kaplar.size) {
    BOLUMLER.forEach(([ad]) => kaplar.set(ad, el('article', { class: 'card', dataset: { bolum: ad } })));
    kok.replaceChildren(...kaplar.values());
  }
  bugunuIzle();
  hepsiniCiz();
}

// Sayfa arka plana giderken bekleyen zikirleri gönder
document.addEventListener('visibilitychange', () => { if (document.hidden) zikirGonder(); });
window.addEventListener('pagehide', zikirGonder);
