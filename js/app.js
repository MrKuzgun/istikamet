// app.js — sekmeler, tema, giriş akışı ve uygulamanın başlatılması
import { girisiIzle, googleIleGir, cikisYap } from './auth.js';
import {
  kullaniciyiAyarla, ayarlariDinle, ayarKaydet, senkronuDinle, kitaplariDinle, gunleriDinle, gunGuncelle, bugun,
  tumVeriyiOku, yedegiYaz,
} from './db.js';
import { bildir, degisti, el, sayiAnimasyonu, konfeti, onayIste } from './ui.js';
import { kitaplariCiz, hizliSayfa } from './books.js';
import { diniCiz, diniYuzde, hizliNamaz, hizliZikir } from './faith.js';
import { gunEkle, sonGunler, tarihYaz } from './stats.js';
import { gunDilimi } from './date.js';
import { gunlukCiz, kutlamayiOyna } from './daily.js';
import {
  cubuklariOynat, goruneneBagla, HAREKET, halkaDalgasi, hareketiBaslat, hazirMi, menuIsareti, sekmeGecisi, temizle,
} from './motion.js';
import { hicri } from './hijri.js';
import { raporCiz } from './reports.js';

const SAAT_DILIMI = 'Europe/Istanbul';
const SEKMELER = ['bugun', 'kitap', 'dini', 'rapor', 'ayarlar'];
const hareketAz = window.matchMedia('(prefers-reduced-motion: reduce)');
const koyuTercih = window.matchMedia('(prefers-color-scheme: dark)');

/* ---------- Tema ---------- */
function temaSecimi() {
  try { return localStorage.getItem('tema') || 'auto'; } catch { return 'auto'; }
}

function temayiUygula(secim, yumusak = false) {
  const koyu = secim === 'dark' || (secim === 'auto' && koyuTercih.matches);
  const uygula = () => {
    document.documentElement.setAttribute('data-theme', koyu ? 'dark' : 'light');
    document.querySelector('meta[name="theme-color"]')
      .setAttribute('content', koyu ? '#0E1A1C' : '#F7FBFA');
    document.querySelectorAll('[data-tema]').forEach((d) => {
      d.setAttribute('aria-checked', String(d.dataset.tema === secim));
    });
  };
  if (yumusak && document.startViewTransition && !hareketAz.matches) {
    document.startViewTransition(uygula);
  } else {
    uygula();
  }
}

function temayiYerelKaydet(secim) {
  try { localStorage.setItem('tema', secim); } catch { /* gizli sekmede kayıt yok */ }
  temayiUygula(secim, true);
}

export function temayiKaydet(secim) {
  temayiYerelKaydet(secim);
  if (girisVar) ayarKaydet({ theme: secim }); // diğer cihazlara da gitsin
}

function temayiKur() {
  temayiUygula(temaSecimi());
  document.querySelectorAll('[data-tema]').forEach((d) => {
    d.addEventListener('click', () => temayiKaydet(d.dataset.tema));
  });
  // Üstteki ay düğmesi: açık ↔ koyu arasında geçer
  document.getElementById('tema-dugmesi').addEventListener('click', () => {
    const koyuMu = document.documentElement.getAttribute('data-theme') === 'dark';
    temayiKaydet(koyuMu ? 'light' : 'dark');
  });
  // "Cihaz" seçiliyken cihazın teması değişirse takip et
  koyuTercih.addEventListener('change', () => {
    if (temaSecimi() === 'auto') temayiUygula('auto', true);
  });
}

/* ---------- Sekmeler ---------- */
let acikSekme = null;
function sekmeyiAc(ad) {
  if (!SEKMELER.includes(ad)) ad = 'bugun';
  const yon = acikSekme ? Math.sign(SEKMELER.indexOf(ad) - SEKMELER.indexOf(acikSekme)) : 0;
  acikSekme = ad;
  temizle(document.getElementById('icerik'));
  document.querySelectorAll('.tab').forEach((bolum) => {
    const aktif = bolum.id === `tab-${ad}`;
    bolum.hidden = !aktif;
    bolum.classList.toggle('is-active', aktif);
    // Giriş animasyonu yalnızca sekme açılırken oynar (her veri güncellemesinde değil); GSAP hazırsa motion.js oynatır
    bolum.classList.toggle('is-entering', aktif && !hazirMi());
    if (aktif) setTimeout(() => bolum.classList.remove('is-entering'), 700);
    if (aktif) document.getElementById('sayfa-basligi').textContent = bolum.dataset.title;
  });
  document.querySelectorAll('.tabbar button').forEach((d) => {
    const aktif = d.dataset.tab === ad;
    d.classList.toggle('is-active', aktif);
    if (aktif) d.setAttribute('aria-current', 'page'); else d.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  menuIsareti(document.querySelector('.tabbar .is-active'));
  sekmeGecisi(document.getElementById(`tab-${ad}`), yon);
  kutlamayiOyna(HAREKET.kutlama.sekmeBekleme); // gün başka sekmede tamamlandıysa
}

function sekmeleriKur() {
  document.querySelectorAll('.tabbar button').forEach((d) => {
    d.addEventListener('click', () => { location.hash = d.dataset.tab; });
  });
  // Adres çubuğundaki #kitap gibi ek, hangi sekmenin açık olduğunu tutar (geri tuşu da çalışır)
  window.addEventListener('hashchange', () => sekmeyiAc(location.hash.slice(1)));
  sekmeyiAc(location.hash.slice(1));
}

/* ---------- Tarih ---------- */
function tarihiYaz() {
  const bicim = new Intl.DateTimeFormat('tr-TR', {
    timeZone: SAAT_DILIMI, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  document.getElementById('tarih-miladi').textContent = bicim.format(new Date());
  hicriyiYaz();
}

function hicriyiYaz() {
  const duzeltme = durum.ayarlar.hijriOffset || 0;
  const metin = hicri(bugun(), duzeltme).metin;
  document.getElementById('tarih-hicri').textContent = metin;
  document.getElementById('hicri-onizleme').textContent = `Bugün: ${metin}`;
  document.querySelectorAll('[data-hicri]').forEach((d) => d.setAttribute('aria-checked', String(Number(d.dataset.hicri) === duzeltme)));
}

/* ---------- Senkron göstergesi ---------- */
let senkronZamanlayici;
function senkronuGoster(durum) {
  const rozet = document.getElementById('senkron');
  clearTimeout(senkronZamanlayici);
  if (!durum.cevrimici) {
    rozet.textContent = durum.bekleyen > 0 ? 'Çevrimdışı, sonra eşitlenecek' : 'Çevrimdışı';
    rozet.hidden = false;
  } else if (durum.sonOlay === 'hata') {
    rozet.textContent = 'Kaydedilemedi';
    rozet.hidden = false;
  } else if (durum.bekleyen > 0) {
    rozet.textContent = 'Kaydediliyor…';
    rozet.hidden = false;
  } else if (durum.sonOlay === 'kaydedildi') {
    rozet.textContent = 'Kaydedildi ✓';
    rozet.hidden = false;
    senkronZamanlayici = setTimeout(() => { rozet.hidden = true; }, 2500);
  } else {
    rozet.hidden = true;
  }
}

/* ---------- Giriş akışı ---------- */
let girisVar = false;
let kullaniciAdi = '';
let dinleyiciler = [];      // açık veritabanı dinleyicileri (çıkışta kapatılır)
let gunDinleyici = null;
// Uygulamanın o anki verisi. Modüller bunu okuyup ekranı çizer.
// yerelGunDegisti: çizim, bu cihazda yapılan bir gün kaydından mı geliyor (başka cihazdan gelen kayıtta false)
const durum = { kitaplar: [], gunler: new Map(), ayarlar: {}, bugun: bugun(), yerelGunDegisti: false, veriHazir: false };
// Raporlar için: bir günün puanı (geçmişte kayıtlı kopya, bugün canlı hesap)
durum.gunPuani = (t) => {
  const g = durum.gunler.get(t);
  if (!g) return { readPct: 0, faithPct: 0, goalMet: false };
  return t === durum.bugun || !g.score ? gunPuani(g, durum.ayarlar) : g.score;
};

function ciz() {
  durum.veriHazir = veriGeldi.ayar && veriGeldi.gun;
  dashboardCiz();
  gunlukCiz(durum); // dashboardCiz'den sonra: aynı anda tek konfeti oynar
  kitaplariCiz(durum);
  diniCiz(durum);
  raporCiz(durum);
  const bolum = document.getElementById(`tab-${acikSekme}`);
  cubuklariOynat(bolum);
  goruneneBagla(bolum);
  durum.yerelGunDegisti = false;
}

/* ---------- Dashboard: halkalar, seri, son 7 gün ---------- */
const HALKA_CEVRE = 326.73; // 2 × π × 52

// Bir günün puanı: okuma yüzdesi, dini yüzde ve "hedefe ulaşıldı mı"
function gunPuani(g, ayarlar) {
  const hedef = ayarlar.goals?.dailyPages || 20;
  const readPct = Math.min(100, Math.round(((g.reading?.total || 0) / hedef) * 100));
  const faithPct = diniYuzde(g, ayarlar);
  const esik = ayarlar.goals?.streakFaithPct ?? 80;
  return { readPct, faithPct, goalMet: readPct >= 100 && faithPct >= esik };
}

// Geçmiş günlerde kayıtlı puan kullanılır (hedef sonradan değişse de geçmiş bozulmaz); bugün canlı hesaplanır.
function gunTuttu(t) {
  const g = durum.gunler.get(t);
  if (!g) return false;
  if (t === durum.bugun || !g.score) return gunPuani(g, durum.ayarlar).goalMet;
  return Boolean(g.score.goalMet);
}

function seriHesapla() {
  let t = durum.bugun;
  if (!gunTuttu(t)) t = gunEkle(t, -1); // bugün henüz bitmedi; seri dünden sayılır
  let n = 0;
  while (n < 372 && gunTuttu(t)) { n += 1; t = gunEkle(t, -1); }
  return n;
}

const sonYuzdeler = new Map();
function halkaAyarla(id, yuzde) {
  const halka = document.getElementById(id);
  // Dalga yalnızca bu cihazdaki kayıt halkayı tamamlayınca
  const eski = sonYuzdeler.get(id);
  if (durum.veriHazir) sonYuzdeler.set(id, yuzde); else sonYuzdeler.delete(id);
  if (durum.yerelGunDegisti && acikSekme === 'bugun' && eski < 100 && yuzde >= 100) halkaDalgasi(halka);
  halka.querySelector('.ring__value').style.strokeDashoffset = String(HALKA_CEVRE * (1 - Math.min(100, yuzde) / 100));
  sayiAnimasyonu(halka.querySelector('strong'), yuzde, '%');
  halka.classList.toggle('is-full', yuzde >= 100);
}

const simdikiDilim = () => gunDilimi(Number(
  new Intl.DateTimeFormat('en-GB', { timeZone: SAAT_DILIMI, hour: 'numeric', hour12: false }).format(new Date())));

// Arka plan ışıklarının tonu (style.css)
function vaktiYaz() { document.documentElement.dataset.vakit = simdikiDilim(); }

function selamla() {
  const metin = { sabah: 'Günaydın', gunduz: 'İyi günler', aksam: 'İyi akşamlar', gece: 'İyi geceler' }[simdikiDilim()];
  return kullaniciAdi ? `${metin}, ${kullaniciAdi}` : metin;
}

function dashboardCiz() {
  const bugunVerisi = durum.gunler.get(durum.bugun) || {};
  const puan = gunPuani(bugunVerisi, durum.ayarlar);
  halkaAyarla('halka-okuma', puan.readPct);
  halkaAyarla('halka-dini', puan.faithPct);
  document.getElementById('selamlama').textContent = selamla();
  const soz = document.getElementById('motivasyon-sozu');
  soz.textContent = durum.ayarlar.quote || 'Motivasyon sözünü Ayarlar\'dan yazabilirsin.';
  soz.classList.toggle('muted', !durum.ayarlar.quote);
  document.getElementById('bugun-ozet').textContent =
    `Bugün ${bugunVerisi.reading?.total || 0} / ${durum.ayarlar.goals?.dailyPages || 20} sayfa`
    + (puan.goalMet ? ' · Okuma ve dini hedefler tamam' : '');

  hedefKutlamasi(puan.goalMet);

  const seri = seriHesapla();
  sayiAnimasyonu(document.getElementById('seri-sayi'), seri);
  document.getElementById('seri-metin').textContent = seri === 0
    ? 'Bugün yeniden başla'
    : gunTuttu(durum.bugun) ? 'Üst üste hedefe ulaştığın gün' : 'Bugünü de tamamlarsan seri sürer';

  const hafta = sonGunler(durum.bugun, 7);
  const tutan = hafta.filter(gunTuttu).length;
  const noktalar = document.getElementById('hafta-noktalar');
  noktalar.setAttribute('aria-label', `Son 7 günün ${tutan} gününde hedefe ulaşıldı`);
  // Aynı noktalar yeniden çizilmez: gelen ek bildirim süren hareketi kesmesin
  if (degisti('noktalar', hafta.map((t) => [t, gunTuttu(t), t === durum.bugun]))) noktalar.replaceChildren(...hafta.map((t) => el('div', { class: 'dot', dataset: { tuttu: String(gunTuttu(t)), bugun: String(t === durum.bugun) } },
    el('span', { class: 'dot__mark' }),
    el('span', { class: 'dot__label', text: tarihYaz(t, { weekday: 'short' }) }))));
  document.getElementById('hafta-yuzde').textContent = `Son 7 gün tutarlılık: %${Math.round((tutan / 7) * 100)}`;
}

/* ---------- Günün hedefleri tamamlanınca kutlama ----------
   Yalnızca bu oturumda "tamam değil"den "tamam"a geçişte ve her gün için cihazda bir kez oynar. */
let hedefDurumu = null; // null = henüz veri gelmedi
const veriGeldi = { ayar: false, gun: false };
function hedefKutlamasi(tuttu) {
  if (!veriGeldi.ayar || !veriGeldi.gun) return;
  if (hedefDurumu === false && tuttu) {
    const anahtar = `kutlama-${durum.bugun}`;
    let oynadi = false;
    try { oynadi = Boolean(localStorage.getItem(anahtar)); localStorage.setItem(anahtar, '1'); } catch { /* yok say */ }
    if (!oynadi) { konfeti(); bildir('Okuma ve dini hedefler tamam'); }
  }
  hedefDurumu = tuttu;
}

/* ---------- Günlük puan kopyası (score) ----------
   Verisi değişen günlerin puanı, son değişiklikten 3 sn sonra gün belgesine yazılır.
   Böylece hedef sonradan değişse bile geçmiş günlerin serisi sabit kalır. */
let oncekiOzet = new Map();
let ilkGunYuklemesi = true;
const kirliGunler = new Set();
let puanZamanlayici;

function gunOzeti(g) {
  // Puanın kendisi, zaman damgası ve puana girmeyen günlük kart alanları değişiklik sayılmaz. Yoksa Dün'e işaret koymak
  // ya da haftayı değerlendirmek, geçmiş günün puanını bugünkü hedeflerle yeniden hesaplayıp seriyi bozardı.
  const { score, updatedAt, daily, job, gym, pain, weekReview, ...kalan } = g;
  return JSON.stringify(kalan);
}

function degisenGunleriBul(gunler) {
  const yeniOzet = new Map();
  gunler.forEach((g, t) => {
    const ozet = gunOzeti(g);
    yeniOzet.set(t, ozet);
    const degisti = ilkGunYuklemesi ? (t === durum.bugun || !g.score) : oncekiOzet.get(t) !== ozet;
    if (degisti) kirliGunler.add(t);
  });
  oncekiOzet = yeniOzet;
  ilkGunYuklemesi = false;
  puanlariPlanla();
}

function puanlariPlanla() {
  clearTimeout(puanZamanlayici);
  puanZamanlayici = setTimeout(puanlariYaz, 3000);
}

function puanlariYaz() {
  if (!girisVar) return;
  kirliGunler.forEach((t) => {
    const g = durum.gunler.get(t);
    if (!g) return;
    const p = gunPuani(g, durum.ayarlar);
    const s = g.score || {};
    if (s.readPct !== p.readPct || s.faithPct !== p.faithPct || s.goalMet !== p.goalMet) gunGuncelle(t, { score: p });
  });
  kirliGunler.clear();
}

function okumaHatasi(hata) {
  console.error('Veri okunamadı:', hata);
  bildir(hata.code === 'permission-denied'
    ? 'Veritabanı izni yok: güvenlik kuralları yayımlanmamış olabilir'
    : 'Veriler okunamadı');
}

function ayarlarGeldi(ayarlar) {
  durum.ayarlar = ayarlar;
  veriGeldi.ayar = true;
  // Başka cihazda tema değiştiyse burada da uygula
  if (ayarlar.theme && ayarlar.theme !== temaSecimi()) temayiYerelKaydet(ayarlar.theme);
  const kutuYaz = (id, deger) => { const k = document.getElementById(id); if (document.activeElement !== k) k.value = deger; };
  kutuYaz('hedef-sayfa', ayarlar.goals?.dailyPages || 20);
  kutuYaz('hedef-esik', ayarlar.goals?.streakFaithPct ?? 80);
  kutuYaz('soz-kutusu', ayarlar.quote || '');
  kutuYaz('ramazan-hatim', ayarlar.ramadan?.hatimTarget || 1);
  const ramazanAcik = Boolean(ayarlar.ramadan?.on);
  document.documentElement.dataset.ramazan = String(ramazanAcik);
  document.querySelectorAll('[data-ramazan-sec]').forEach((d) => d.setAttribute('aria-checked', String((d.dataset.ramazanSec === 'acik') === ramazanAcik)));
  hicriyiYaz();
  // Hedef değişirse bugünün puanı yeniden hesaplanır
  kirliGunler.add(durum.bugun);
  puanlariPlanla();
  ciz();
}

// Son 1 yılın günlerini dinle. Gün değişince (gece yarısı) yeniden kurulur.
function gunleriKur() {
  if (gunDinleyici) gunDinleyici();
  durum.bugun = bugun();
  oncekiOzet = new Map();
  ilkGunYuklemesi = true;
  veriGeldi.gun = false;
  hedefDurumu = null;
  gunDinleyici = gunleriDinle(gunEkle(durum.bugun, -371), durum.bugun, (gunler, yerelDegisti) => {
    durum.gunler = gunler;
    durum.yerelGunDegisti = yerelDegisti;
    veriGeldi.gun = true;
    degisenGunleriBul(gunler);
    ciz();
  }, okumaHatasi);
}

function gunuKontrolEt() {
  vaktiYaz();
  if (!girisVar || bugun() === durum.bugun) return;
  tarihiYaz();
  gunleriKur();
}

function girisDegisti(kullanici) {
  dinleyiciler.forEach((birak) => birak());
  dinleyiciler = [];
  if (gunDinleyici) { gunDinleyici(); gunDinleyici = null; }
  Object.assign(durum, { kitaplar: [], gunler: new Map(), ayarlar: {} });
  girisVar = Boolean(kullanici);
  kullaniciAdi = (kullanici?.displayName || '').split(' ')[0];
  kirliGunler.clear();
  veriGeldi.ayar = false;
  hedefDurumu = null;
  kullaniciyiAyarla(kullanici ? kullanici.uid : null);
  document.body.dataset.durum = kullanici ? 'giris' : 'cikis';
  document.getElementById('hesap-eposta').textContent = kullanici ? kullanici.email : '';
  if (!kullanici) return;
  sekmeyiAc(location.hash.slice(1)); // giriş sonrası kartların sıralı giriş animasyonu oynasın
  dinleyiciler.push(
    ayarlariDinle(ayarlarGeldi, okumaHatasi),
    kitaplariDinle((kitaplar) => { durum.kitaplar = kitaplar; ciz(); }, okumaHatasi),
  );
  gunleriKur();
}

function girisiKur() {
  const hataKutusu = document.getElementById('giris-hata');
  document.getElementById('giris-dugmesi').addEventListener('click', async () => {
    hataKutusu.textContent = '';
    try {
      await googleIleGir();
    } catch (hata) {
      if (hata.code === 'auth/popup-closed-by-user' || hata.code === 'auth/cancelled-popup-request') return;
      console.error('Giriş hatası:', hata);
      hataKutusu.textContent = hata.code === 'auth/popup-blocked'
        ? 'Tarayıcı giriş penceresini engelledi. Açılır pencerelere izin verip tekrar dene.'
        : hata.code === 'auth/unauthorized-domain'
          ? 'Bu adres Firebase\'de yetkili alan adları listesinde değil.'
          : 'Giriş yapılamadı. İnternetini kontrol edip tekrar dene.';
    }
  });
  document.getElementById('cikis-dugmesi').addEventListener('click', () => cikisYap());
  girisiIzle(girisDegisti);
  senkronuDinle(senkronuGoster);
}

/* ---------- Başlat ---------- */
temayiKur();
sekmeleriKur();
tarihiYaz();
vaktiYaz();
girisiKur();
// Sayfa gece yarısı açık kalırsa "bugün"ü yenile
document.addEventListener('visibilitychange', () => { if (!document.hidden) gunuKontrolEt(); });
setInterval(gunuKontrolEt, 60000);

// Dashboard hızlı ekleme ve ayarlar
document.getElementById('hizli-sayfa').addEventListener('click', hizliSayfa);
document.getElementById('hizli-namaz').addEventListener('click', hizliNamaz);
document.getElementById('hizli-zikir').addEventListener('click', hizliZikir);
document.getElementById('hedef-sayfa').addEventListener('change', (olay) => {
  const n = Math.floor(Number(olay.target.value));
  if (!(n > 0)) { olay.target.value = durum.ayarlar.goals?.dailyPages || 20; bildir('Hedef en az 1 olmalı'); return; }
  ayarKaydet({ goals: { dailyPages: n } });
});
document.getElementById('hedef-esik').addEventListener('change', (olay) => {
  const n = Math.min(100, Math.max(0, Math.floor(Number(olay.target.value) || 0)));
  olay.target.value = n;
  ayarKaydet({ goals: { streakFaithPct: n } });
});
document.querySelectorAll('[data-hicri]').forEach((d) => {
  d.addEventListener('click', () => ayarKaydet({ hijriOffset: Number(d.dataset.hicri) }));
});
document.querySelectorAll('[data-ramazan-sec]').forEach((d) => {
  d.addEventListener('click', () => ayarKaydet({ ramadan: { on: d.dataset.ramazanSec === 'acik' } }));
});
document.getElementById('ramazan-hatim').addEventListener('change', (olay) => {
  const n = Math.min(10, Math.max(1, Math.floor(Number(olay.target.value) || 1)));
  olay.target.value = n;
  ayarKaydet({ ramadan: { hatimTarget: n } });
});
/* ---------- Yedek: dışa ve içe aktarma ---------- */
document.getElementById('disa-aktar').addEventListener('click', async () => {
  try {
    const veri = await tumVeriyiOku();
    const dosya = new Blob([JSON.stringify(veri, null, 2)], { type: 'application/json' });
    const baglanti = el('a', { href: URL.createObjectURL(dosya), download: `istikamet-yedek-${durum.bugun}.json` });
    document.body.append(baglanti);
    baglanti.click();
    baglanti.remove();
    setTimeout(() => URL.revokeObjectURL(baglanti.href), 5000);
    bildir(`Yedek indirildi: ${Object.keys(veri.books).length} kitap, ${Object.keys(veri.days).length} gün`);
  } catch (hata) {
    console.error('Dışa aktarma hatası:', hata);
    bildir('Yedek alınamadı');
  }
});

const dosyaSecici = document.getElementById('ice-aktar-dosya');
document.getElementById('ice-aktar').addEventListener('click', () => dosyaSecici.click());
dosyaSecici.addEventListener('change', async () => {
  const dosya = dosyaSecici.files[0];
  dosyaSecici.value = ''; // aynı dosya tekrar seçilebilsin
  if (!dosya) return;
  let veri;
  try { veri = JSON.parse(await dosya.text()); } catch { bildir('Dosya okunamadı: geçerli bir JSON değil'); return; }
  const gecerli = veri && veri.uygulama === 'istikamet' && typeof veri.books === 'object' && typeof veri.days === 'object';
  const tarihlerDogru = gecerli && Object.keys(veri.days).every((t) => /^\d{4}-\d{2}-\d{2}$/.test(t));
  if (!gecerli || !tarihlerDogru) { bildir('Bu dosya bir İstikamet yedeği değil'); return; }
  const kitapSayisi = Object.keys(veri.books).length;
  const gunSayisi = Object.keys(veri.days).length;
  // İki aşamalı onay
  const ilk = await onayIste(
    `Yedekte ${kitapSayisi} kitap ve ${gunSayisi} gün var (yedek tarihi: ${String(veri.tarih || '').slice(0, 10) || 'bilinmiyor'}). İçe aktarmak istiyor musun?`,
    'Devam et');
  if (!ilk) return;
  const ikinci = await onayIste(
    'Son onay: yedekteki kayıtlar, aynı tarihli günlerin, aynı kitapların ve ayarlarının ÜZERİNE yazılacak. Bu geri alınamaz. Yedekte olmayan kayıtlara dokunulmaz.',
    'Üzerine yaz', true);
  if (!ikinci) return;
  const adet = yedegiYaz(veri);
  bildir(`${adet} kayıt içe aktarıldı`);
});

document.getElementById('soz-kutusu').addEventListener('change', (olay) => {
  ayarKaydet({ quote: olay.target.value.trim() });
});

// Service worker: siteyi çevrimdışı açabilen arka plan betiği
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((hata) => {
    console.warn('Service worker kaydedilemedi:', hata);
  });
}

// En sonda: hareketler hiçbir şeyi bekletmez
hareketiBaslat();
