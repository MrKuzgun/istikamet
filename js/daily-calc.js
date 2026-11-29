// daily-calc.js — günlük kartın saf hesapları; sayfaya ve veritabanına bağlı değildir
import { gunEkle, haftaBasi } from './date.js';

// Seçilen dini temel maddelerin hepsi tamam mı? Hiç oran yoksa (seçim yok ya da listesi boş) tamam sayılmaz.
export function temelTamam(oranlar) {
  const degerler = Object.values(oranlar);
  return degerler.length > 0 && degerler.every((o) => o >= 1);
}

// baglam: { dailyPages, faithPct, faithThreshold, faithMinMet }
export function maddeDurumu(madde, gun, baglam) {
  if (madde.type === 'kitap') {
    const sayfa = gun.reading?.total || 0;
    if (sayfa < 1) return null;
    return sayfa >= baglam.dailyPages ? 'full' : 'min';
  }
  if (madde.type === 'din') {
    // Sıfır kontrolü: eşik 0 yapılırsa boş gün tamamlanmış görünmesin
    if (baglam.faithPct > 0 && baglam.faithPct >= baglam.faithThreshold) return 'full';
    return baglam.faithMinMet ? 'min' : null;
  }
  if (madde.type === 'is' && !gun.job?.trim()) return null;
  const seviye = gun.daily?.[madde.id];
  return seviye === 'min' || seviye === 'full' ? seviye : null;
}

// O gün listede olan maddeler (eklenmeden önceki günler hesaba katılmaz)
export function aktifMaddeler(maddeler, tarih) {
  return maddeler.filter((m) => m.start <= tarih);
}

// Tamamlanmamış ilk madde; dün kaçırılan önce gelir. bugunku ve dunku: { [id]: 'full' | 'min' | null }
export function siradaki(maddeler, bugunku, dunku, dun) {
  const kalan = maddeler.filter((m) => !bugunku[m.id]);
  return kalan.find((m) => m.start <= dun && !dunku[m.id]) || kalan[0] || null;
}

export function gunTamam(maddeler, durumlar) {
  return maddeler.length > 0 && maddeler.every((m) => Boolean(durumlar[m.id]));
}

// Pazar günü içinde bulunulan hafta, diğer günler bir önceki hafta değerlendirilir
export function degerlendirmePazari(bugun) {
  const pazar = gunEkle(haftaBasi(bugun), 6);
  return pazar === bugun ? bugun : gunEkle(pazar, -7);
}

// Bu haftanın öncelikleri bir önceki Pazar yazılır
export function oncelikPazari(bugun) {
  return gunEkle(haftaBasi(bugun), -1);
}

export function yaklasanlar(liste, bugun, adet = 3) {
  return liste.filter((k) => k.date >= bugun)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, adet);
}

// Boş metin null, geçersiz değer NaN döner. Ondalık ayırıcı virgül ya da nokta olabilir.
export function sayiOku(metin, { tam = false, sifirOlur = false } = {}) {
  const temiz = metin.trim().replace(',', '.');
  if (!temiz) return null;
  const sayi = /^\d+(\.\d+)?$/.test(temiz) ? Number(temiz) : NaN;
  if ((tam && !Number.isInteger(sayi)) || (!sifirOlur && sayi === 0)) return NaN;
  return sayi;
}
