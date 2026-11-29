// db.js — tüm Firestore (veritabanı) işlemleri bu dosyada.
// Kural: yazma işlemleri BEKLENMEZ. Kayıt önce cihaza yazılır ve ekranda hemen görünür;
// sunucuya gönderme arka planda olur, internet yoksa bağlantı gelince tamamlanır.
import { app } from './firebase-config.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, query, where, setDoc, getDoc, getDocs, deleteDoc, writeBatch, onSnapshot,
  increment, deleteField, arrayUnion, arrayRemove, serverTimestamp, waitForPendingWrites,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

// Çevrimdışı kalıcılık: veriler cihazda da saklanır, birden çok sekme açık olabilir.
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

const SAAT_DILIMI = 'Europe/Istanbul';
let uid = null;

/* ---------- Kullanıcı ---------- */
export function kullaniciyiAyarla(yeniUid) {
  uid = yeniUid;
  // Önceki oturumdan sunucuya gitmemiş kayıt varsa onları da izle
  if (uid) izle(waitForPendingWrites(db));
}

function yol(...parcalar) {
  if (!uid) throw new Error('Giriş yapılmadan veritabanı kullanılamaz');
  return doc(db, 'users', uid, ...parcalar);
}

/* ---------- Tarih ---------- */
// "Bugün"ün anahtarı, her zaman İstanbul saatine göre: 2026-11-28
export function bugun(tarih = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SAAT_DILIMI }).format(tarih);
}

/* ---------- Senkron durumu ---------- */
let bekleyen = 0;
const durumDinleyicileri = new Set();

function durumuYay(sonOlay) {
  const durum = {
    cevrimici: navigator.onLine,
    bekleyen,          // sunucuya henüz ulaşmamış yazma sayısı
    sonOlay,           // 'kaydedildi' | 'hata' | undefined
  };
  durumDinleyicileri.forEach((f) => f(durum));
}

function izle(soz) {
  bekleyen += 1;
  durumuYay();
  soz.then(
    () => { bekleyen -= 1; durumuYay(bekleyen === 0 ? 'kaydedildi' : undefined); },
    (hata) => { bekleyen -= 1; console.error('Kayıt hatası:', hata); durumuYay('hata'); },
  );
}

export function senkronuDinle(geriCagri) {
  durumDinleyicileri.add(geriCagri);
  geriCagri({ cevrimici: navigator.onLine, bekleyen });
  return () => durumDinleyicileri.delete(geriCagri);
}
window.addEventListener('online', () => durumuYay());
window.addEventListener('offline', () => durumuYay());

/* ---------- Ayarlar: users/{uid}/settings/main ---------- */
export function ayarlariDinle(geriCagri, hataCagri) {
  return onSnapshot(yol('settings', 'main'), (belge) => geriCagri(belge.data() || {}), hataCagri);
}

// Yalnızca verilen alanları değiştirir, diğerlerine dokunmaz.
export function ayarKaydet(parca) {
  izle(setDoc(yol('settings', 'main'), parca, { merge: true }));
}

/* ---------- Gün: users/{uid}/days/{YYYY-MM-DD} ---------- */
export function gunDinle(tarih, geriCagri, hataCagri) {
  return onSnapshot(yol('days', tarih), (belge) => geriCagri(belge.data() || {}), hataCagri);
}

// Örnek: gunGuncelle(bugun(), { quranPages: artir(2) })
export function gunGuncelle(tarih, parca) {
  izle(setDoc(yol('days', tarih), { ...parca, date: tarih, updatedAt: serverTimestamp() }, { merge: true }));
}

// Bir tarih aralığındaki günleri dinler (ısı haritası, grafikler, ortalamalar için).
// geriCagri'ye Map verilir: '2026-11-28' → o günün verisi
// İkinci değer: değişiklik bu cihazda mı yapıldı (sunucudan ya da başka cihazdan gelen veride false)
export function gunleriDinle(bas, bit, geriCagri, hataCagri) {
  const sorgu = query(collection(db, 'users', uid, 'days'), where('date', '>=', bas), where('date', '<=', bit));
  return onSnapshot(sorgu, (sonuc) => {
    const gunler = new Map();
    sonuc.forEach((belge) => gunler.set(belge.id, belge.data()));
    geriCagri(gunler, sonuc.docChanges().some((d) => d.doc.metadata.hasPendingWrites));
  }, hataCagri);
}

/* ---------- Kitaplar: users/{uid}/books/{bookId} ---------- */
const TAHMIN = { serverTimestamps: 'estimate' }; // sunucu saati henüz gelmediyse cihaz saatini kullan

export function kitaplariDinle(geriCagri, hataCagri) {
  return onSnapshot(collection(db, 'users', uid, 'books'), (sonuc) => {
    const kitaplar = [];
    sonuc.forEach((belge) => kitaplar.push({ id: belge.id, ...belge.data(TAHMIN) }));
    // En son güncellenen en üstte
    kitaplar.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
    geriCagri(kitaplar);
  }, hataCagri);
}

export function kitapEkle(veri) {
  const yeni = doc(collection(db, 'users', uid, 'books'));
  izle(setDoc(yeni, { ...veri, demo: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  return yeni.id;
}

export function kitapGuncelle(id, parca) {
  izle(setDoc(yol('books', id), { ...parca, updatedAt: serverTimestamp() }, { merge: true }));
}

export function kitapSil(id) {
  izle(deleteDoc(yol('books', id)));
}

// Sayfa kaydı: kitabın kaldığı sayfa ve günün okuma toplamı TEK işlemde yazılır (ikisi birlikte olur ya da hiç olmaz).
// fark: bugüne eklenecek sayfa (düzeltmede eksi olabilir). ek: { status, finishedAt } gibi ek kitap alanları.
export function sayfaKaydet(kitapId, yeniSayfa, fark, tarih, ek = {}) {
  const toplu = writeBatch(db);
  toplu.set(yol('books', kitapId), { ...ek, currentPage: yeniSayfa, updatedAt: serverTimestamp() }, { merge: true });
  if (fark !== 0) {
    toplu.set(yol('days', tarih), {
      date: tarih,
      reading: { total: increment(fark), books: { [kitapId]: increment(fark) } },
      updatedAt: serverTimestamp(),
    }, { merge: true });
  }
  izle(toplu.commit());
}

// Birden çok yazmayı TEK işlemde yapar (hepsi olur ya da hiçbiri olmaz).
// islemler: [{ gun: '2026-11-28', parca: {...} }, { ayar: {...} }]
export function topluYaz(islemler) {
  const toplu = writeBatch(db);
  islemler.forEach((i) => {
    if (i.gun) toplu.set(yol('days', i.gun), { ...i.parca, date: i.gun, updatedAt: serverTimestamp() }, { merge: true });
    else if (i.ayar) toplu.set(yol('settings', 'main'), i.ayar, { merge: true });
  });
  izle(toplu.commit());
}

/* ---------- Yedek: dışa ve içe aktarma ---------- */
// Firestore zaman damgalarını düz metne çevirir (JSON'a yazılabilsin diye)
function duzlestir(deger) {
  if (deger && typeof deger.toDate === 'function') return deger.toDate().toISOString();
  if (Array.isArray(deger)) return deger.map(duzlestir);
  if (deger && typeof deger === 'object') return Object.fromEntries(Object.entries(deger).map(([k, v]) => [k, duzlestir(v)]));
  return deger;
}

// Kullanıcının bütün verisini okur (internet yoksa cihazdaki kopyadan).
export async function tumVeriyiOku() {
  const [kitaplar, gunler, ayar] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'books')),
    getDocs(collection(db, 'users', uid, 'days')),
    getDoc(yol('settings', 'main')),
  ]);
  const veri = { uygulama: 'istikamet', surum: 1, tarih: new Date().toISOString(), books: {}, days: {}, settings: duzlestir(ayar.data() || {}) };
  kitaplar.forEach((b) => { veri.books[b.id] = duzlestir(b.data(TAHMIN)); });
  gunler.forEach((b) => { veri.days[b.id] = duzlestir(b.data(TAHMIN)); });
  return veri;
}

// Yedeği yazar: yedekteki her kayıt, aynı kimlikteki kaydın ÜZERİNE yazılır.
// Yedekte olmayan kayıtlara dokunulmaz. (Bir toplu işlem en çok 500 yazma alır; 400'lük parçalara bölünür.)
export function yedegiYaz(veri) {
  const islemler = [];
  const temizle = ({ createdAt, updatedAt, ...kalan }) => ({ ...kalan, updatedAt: serverTimestamp() });
  Object.entries(veri.books || {}).forEach(([id, k]) => islemler.push([yol('books', id), temizle(k)]));
  Object.entries(veri.days || {}).forEach(([id, g]) => islemler.push([yol('days', id), { ...temizle(g), date: id }]));
  if (veri.settings && Object.keys(veri.settings).length) islemler.push([yol('settings', 'main'), veri.settings]);
  for (let i = 0; i < islemler.length; i += 400) {
    const toplu = writeBatch(db);
    islemler.slice(i, i + 400).forEach(([ref, icerik]) => toplu.set(ref, icerik));
    izle(toplu.commit());
  }
  return islemler.length;
}

/* ---------- Yardımcılar ---------- */
export const artir = (n) => increment(n);   // sayıyı n kadar artırır (iki cihaz aynı anda yazsa da toplam doğru çıkar)
export const alanSil = () => deleteField(); // bir alanı belgeden kaldırır
export const diziyeEkle = (deger) => arrayUnion(deger);   // listeye ekler (zaten varsa eklemez)
export const dizidenCikar = (deger) => arrayRemove(deger); // listeden çıkarır
