// date.js — tarih hesapları ('YYYY-MM-DD' metinleri üzerinde); sayfaya ve veritabanına bağlı değildir
export function utc(t) { return new Date(`${t}T00:00:00Z`); }

export function gunEkle(t, n) {
  const d = utc(t);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Haftanın günü: Pazartesi = 0
export function haftaGunu(t) { return (utc(t).getUTCDay() + 6) % 7; }

// Haftanın Pazartesi günü
export function haftaBasi(t) { return gunEkle(t, -haftaGunu(t)); }

// Takvimde gerçekten olan bir gün mü? (2026-02-30 geçersizdir)
export function tarihGecerli(t) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const d = utc(t);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

// Selamlama ve arka plan aynı dilimleri kullanır
export function gunDilimi(saat) {
  if (saat < 5 || saat >= 22) return 'gece';
  if (saat < 11) return 'sabah';
  return saat < 17 ? 'gunduz' : 'aksam';
}
