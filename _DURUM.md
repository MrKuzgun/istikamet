# İstikamet — durum dosyası

Kişisel kitap okuma + dini gelişim takip sitesi. Tek kullanıcılı. Site ileride genişletilecek; her oturumda önce bu dosyayı oku.

## Sabit kararlar
- Saf HTML + CSS + JS (ES modules). npm, build adımı, framework yok. Tek kitaplık istisnası: animasyon için GSAP 3.15.1 + Flip (jsDelivr, doğrulama kodlu). Sürüm iki yerde yazılı: js/motion.js (adres + integrity) ve sw.js (adres). Dosyaları depoya kopyalanmaz. GSAP gelmezse site bütün özellikleriyle çalışır.
- Depo herkese açık: kişisel madde adı, sağlık notu, ölçü, tarih ya da örnek kayıt kod, test, bu dosya ve commit mesajına yazılmaz. Hepsi yalnızca veritabanında durur.
- Firebase 13.4.0, CDN'den (gstatic).
- Firebase: Spark planı, Firestore eur3, yalnızca Google girişi. Ücretli özellik kullanılmaz.
- Veri yolları: users/{uid}/books/{bookId}, users/{uid}/days/{YYYY-MM-DD}, users/{uid}/settings/main
- "Bugün" her zaman Europe/Istanbul.
- Seri kuralı: günlük sayfa hedefi tamam + seçili dini maddelerin en az %80'i (eşik ayarlanabilir).
- Kayıt girişi 10 saniyeyi geçmemeli; hızlı eklemeler en fazla 2 dokunuş.
- Yasak: ayet/hadis/dua metni ya da dini hüküm üretmek; namaz vakti hesabı; dış API; bildirim; rozet/XP.
- Yayın: GitHub Pages, `git push` ile güncellenir (1–2 dk). Yerel test: python3 -m http.server 8000
- Firebase sürümü dört yerde yazılı: js/firebase-config.js, js/auth.js, js/db.js, sw.js.

## Genişletme kuralları
- Firestore'a yalnızca js/db.js dokunur. Yeni özellik = db.js'e işlev + kendi modül dosyası.
- Yazmalar beklenmez (await yok) ve merge ile yapılır; sayılar increment ile artar.
- Yeni günlük alan, "day" belgesine yeni bir anahtar olarak eklenir; eski günlerde alan yoksa "girilmedi" sayılır. Var olan alanın anlamı değiştirilmez.
- Yeni dosya eklenince sw.js'teki DOSYALAR listesine yaz ve SURUM'u artır.
- Renkler yalnızca css/style.css'teki değişkenlerden; animasyonda yalnızca transform ve opacity; reduced-motion'a uy.

## Faz durumu
- [x] Faz 0: Firebase kurulumu (28 Kas 2026)
- [x] Faz 1: iskelet, tasarım sistemi, tema, sekmeler, PWA dosyaları
- [x] Faz 2: Google girişi, db.js, çevrimdışı kalıcılık, güvenlik kuralları (yayımlandı). Giriş sonrası akışı kullanıcı test edecek.
- [x] Faz 3: kitap modülü (books.js, stats.js, ui.js). Tarayıcıda test edildi: kitap ekleme, +10 sayfa, geri düzeltme, silme.
- [x] Faz 4: dini gelişim modülü (faith.js). Tarayıcıda test edildi; iki hata bulunup düzeltildi (kaza geri alma, sadaka temizleme).
- [x] Faz 5: dashboard (halkalar, seri, son 7 gün, motivasyon sözü, score kopyası). Tarayıcıda test edildi.
- [x] Faz 6: Hicri takvim (hijri.js, ±1 düzeltme), Ramazan modu (faith.js içinde kart), raporlar (reports.js). Hicri/Ramazan hesabı birim testli; Ramazan kartının ay içi görünümü tarayıcıda denenemedi (Ramazan değil).
- [x] Faz 7: konfeti (ui.js), işaret/namaz pop animasyonu (faith.js'te "taze" izi), gün hedefi kutlaması (app.js). Konfeti tarayıcıda görüldü; işaret animasyonu ve gün kutlaması veri yazmamak için denenmedi.
- [x] Faz 8: JSON dışa/içe aktarma; service worker (no-cache + Firebase kitaplığı ön saklama); GitHub Pages yayını https://mrkuzgun.github.io/istikamet/ (depo MrKuzgun/istikamet, herkese açık, 28 Kas 2026); mrkuzgun.github.io Firebase yetkili alan adlarına eklendi. Telefon testi kullanıcıda.

- [x] Günlük kart ve animasyonlar: date.js, daily-calc.js, daily.js, motion.js (29 Kas 2026). Sahte veritabanlı kopyada, başsız Chrome'da test edildi. Gerçek Firestore, gerçek telefon, Safari ve iki cihaz eşitlemesi yayından sonra kullanıcıda.

## Günlük kart kararları
- Bugün sekmesinin üstünde üç kart var: günlük kart (en fazla 5 madde), Bu hafta, Yaklaşan. Maddeler Ayarlar'dan girilir. `din` ve `kitap` mevcut kayıtlardan kendiliğinden gelir; site dini temel seçmez, kullanıcı seçer.
- Alanlar: gün belgesinde `daily`, `job`, `gym`, `pain`, `weekReview` (yalnızca Pazar); ayarlarda `dailyItems`, `faithMinItems`, `upcoming`.
- Mevcut serinin hesabı, `score` ve mevcut konfetinin koşulu değişmedi. `daily`, `job`, `gym`, `pain` ve `weekReview` puana girmez; app.js `gunOzeti` bunları yok sayar. Yoksa geçmiş günün puanı bugünkü hedeflerle yeniden hesaplanırdı. Puana girmeyen yeni bir gün alanı eklenirse oraya da yazılmalı. "En az" seriye sayılmaz. Yeni gün kutlaması yalnızca bu cihazdaki kayıtla ve günde bir kez oynar; Dini sekmede oynamaz, Bugün'e dönünce oynar.
- Sıradaki madde değişince büyük En az/Tam düğmeleri 400 ms kayıt almaz (yanlışlıkla çift dokunma koruması; animasyon süresi değildir).
- Günlük kartlar, Kitap, Rapor ve seri noktaları verisi değişmeden yeniden çizilmez (daily.js `imzaCikar`, ui.js `degisti`): sunucu onayı süren hareketi kesmesin. Ekranda yeni bir alan gösterilirse ilgili imzaya da eklenmeli.
- Bütün GSAP kodu ve süreler (`HAREKET`) motion.js'te. Aynı özelliği CSS ve GSAP birlikte oynatmaz (`data-gsap="hazir"`). Hareket azaltma açıkken GSAP sahneleri oynamaz.
- Gece yarısı: Dini sekme de yeni güne geçer (önceden eski güne yazıyordu). Alana yazılıyorsa not önce eski güne kaydedilir, sonra gün değişir.
- Madde ekleme, silme ve dini temel seçimi yalnızca o öğeyi yazar (eski önbellekli cihaz diğer maddeleri ezmez). Düzenleme ve sıralama bütün listeyi yazar; çevrimdışı yapılamaz, iki çevrimiçi cihazda son kayıt kalır. İki cihaz ayrı ayrı eklerse liste 5'i geçebilir; hepsi görünür, yenisi eklenemez.
- Test: `node test/daily-calc.test.mjs`
- Yedek uyarısı: bu özellikten önceki bir yedek geri yüklenirse yeni maddeler, tarihler ve aynı günlerin yeni kayıtları silinir.

## Faz 4 kararları
- Dini yüzde: seçili maddelerin oran ortalaması. Namazda vaktinde ve kaza "kılındı" sayılır. Kur'an, oruç, sadaka, ilim: o gün kayıt varsa tam. Listesi boş olan madde hesaba girmez.
- Kılınan kaza namazı ve kaza orucu, borç varsa borcu 1 azaltır; günde kazaFromDebt / fastFromDebt ile izlenir, geri alınca yalnızca bunlar borca döner.
- "Kılınmadı" işaretlemek kaza borcunu kendiliğinden artırmaz (borç elle yönetilir).
- Zikir dokunuşları 1,2 sn'de toplu yazılır; ped yerinde güncellenir, yeniden oluşturulmaz.
- Dini sekmede 30 gün geriye kayıt girilebilir.

## Faz 6 kararları
- Hicri düzeltme: gösterilen tarih = Ümmü'l-Kura(miladi gün + düzeltme). Türkiye 2026 Ramazan başlangıcı (19 Şubat) için düzeltme −1 gerekir.
- Ramazan modu elle açılır/kapanır (ayar: ramadan.on). Hicri 9. ayda Dini sekmesinde öneri kartı çıkar; "Şimdi değil" o Hicri yıl için kapatır (ramadan.dismissedYear).
- Rapor: hafta Pzt–Paz, ay takvim ayı; yalnızca bugüne kadar geçen günler sayılır; oklar önceki dönemin aynı sayıda gününe göredir. Vaktinde oranı = vaktinde / (geçen gün × 5).

## Güvenlik kuralı (28 Kas 2026)
- Konsolda yayımlanan kural yalnızca sahibin UID'sine izin verir (tek kullanıcı). Depodaki firestore.rules'ta UID yerine SAHIP_UID yazılıdır; konsoldaki gerçek değerle değiştirilerek yayımlanır.
- Kullanıcı başka bir Google hesabıyla girerse "Veritabanı izni yok" uyarısı görür; bu beklenen davranıştır.

## Açık notlar
- `score` kopyası: verisi değişen günler için son değişiklikten 3 sn sonra app.js yazar. Geçmiş günlerde kayıtlı score, bugün için canlı hesap kullanılır.
- 28 Kas 2026 test gün belgesi kullanıcının onayıyla silindi; veritabanı temiz (yalnızca settings/main var).
- Site adı "İstikamet" geçici; kullanıcı henüz onaylamadı. Google giriş ekranındaki ad "Istikamet".
- Halka dolumu stroke-dashoffset kullanır; kullanıcı bu tek istisnayı onayladı (28 Kas 2026).
