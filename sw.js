// sw.js — service worker: site dosyalarını saklar, internet yokken de açılmasını sağlar.
// Dosya listesi değişince SURUM'u bir artır.
const SURUM = 'v11';
const KABUK = `istikamet-kabuk-${SURUM}`;
const CDN = 'istikamet-cdn'; // Firebase ve GSAP (sürümlü adresler, içerik değişmez)

const DOSYALAR = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/app.js',
  'js/auth.js',
  'js/books.js',
  'js/daily.js',
  'js/daily-calc.js',
  'js/date.js',
  'js/faith.js',
  'js/hijri.js',
  'js/motion.js',
  'js/reports.js',
  'js/stats.js',
  'js/ui.js',
  'js/db.js',
  'js/firebase-config.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

// Firebase kitaplığı da kurulumda saklanır; böylece site ilk açılıştan sonra internetsiz de başlar.
// Sürüm numarası js/firebase-config.js, js/auth.js ve js/db.js ile aynı olmalı.
const FIREBASE = ['app', 'auth', 'firestore'].map((ad) => `https://www.gstatic.com/firebasejs/13.4.0/firebase-${ad}.js`);

// Animasyon kitaplığı. Adresler js/motion.js ile aynı olmalı.
const GSAP = ['gsap', 'Flip'].map((ad) => `https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/${ad}.min.js`);

self.addEventListener('install', (olay) => {
  olay.waitUntil(caches.open(CDN).then((c) => c.addAll(FIREBASE)).catch(() => { /* internet yoksa sonraki açılışta saklanır */ }));
  // Firebase'den ayrı saklanır: jsDelivr hatası Firebase'i ve kurulumu bozmaz. Hiç yanıt gelmezse kurulum en çok 5 sn bekler.
  const gsapSakla = caches.open(CDN).then((c) => c.addAll(GSAP.map((u) => new Request(u, { mode: 'cors' })))).catch(() => { /* hareketler sonraki açılışta saklanır */ });
  olay.waitUntil(Promise.race([gsapSakla, new Promise((tamam) => setTimeout(tamam, 5000))]));
  // cache: 'reload' = kurulumda dosyalar tarayıcı önbelleğinden değil, sunucudan taze alınır
  olay.waitUntil(caches.open(KABUK).then((c) => c.addAll(DOSYALAR.map((d) => new Request(d, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (olay) => {
  olay.waitUntil(
    caches.keys().then((adlar) => Promise.all(
      adlar
        .filter((ad) => ad.startsWith('istikamet-kabuk-') && ad !== KABUK)
        .map((ad) => caches.delete(ad)),
    )).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (olay) => {
  const istek = olay.request;
  if (istek.method !== 'GET') return;
  const adres = new URL(istek.url);

  // Sitenin kendi dosyaları: önce internet (güncel sürüm), olmazsa saklanan kopya
  if (adres.origin === self.location.origin) {
    olay.respondWith(
      // cache: 'no-cache' = tarayıcı eski kopyayı kullanmadan önce sunucuya sorar;
      // böylece dosyaların bir kısmı eski, bir kısmı yeni kalmaz
      fetch(istek, { cache: 'no-cache' })
        .then((yanit) => {
          if (yanit.ok) {
            const kopya = yanit.clone();
            caches.open(KABUK).then((c) => c.put(istek, kopya));
          }
          return yanit;
        })
        .catch(async () => {
          const sakli = await caches.match(istek, { ignoreSearch: true });
          if (sakli) return sakli;
          if (istek.mode === 'navigate') return caches.match('index.html');
          return Response.error();
        }),
    );
    return;
  }

  // Firebase ve GSAP: önce saklanan kopya (çevrimdışı açılış için şart)
  if ((adres.hostname === 'www.gstatic.com' && adres.pathname.startsWith('/firebasejs/')) || GSAP.includes(istek.url)) {
    olay.respondWith(
      caches.match(istek).then((sakli) => sakli || fetch(istek).then((yanit) => {
        if (yanit.ok) {
          const kopya = yanit.clone();
          caches.open(CDN).then((c) => c.put(istek, kopya));
        }
        return yanit;
      })),
    );
  }
  // Diğer her şey (Firestore, Google girişi) doğrudan internete gider
});
