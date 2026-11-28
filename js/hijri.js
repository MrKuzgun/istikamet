// hijri.js — Hicri tarih (kütüphanesiz, tarayıcının Intl takvimiyle) ve Ramazan hesapları.
// Takvim: "islamic-umalqura" (Ümmü'l-Kura). Türkiye'deki resmi takvimle 1 gün fark olabilir;
// bu yüzden ayarlarda ±1 gün düzeltme vardır. Namaz, iftar ve sahur vakti HESAPLANMAZ.
import { gunEkle } from './stats.js';

const sayisal = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
  day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC',
});
const ayAdi = new Intl.DateTimeFormat('tr-TR-u-ca-islamic-umalqura', { month: 'long', timeZone: 'UTC' });

// tarih: 'YYYY-MM-DD' (miladi). duzeltme: -1, 0 ya da +1 gün.
// Dönen: { gun, ay (1–12), yil, ayAdi, metin }
export function hicri(tarih, duzeltme = 0) {
  const d = new Date(`${gunEkle(tarih, duzeltme)}T00:00:00Z`);
  const parca = {};
  sayisal.formatToParts(d).forEach((p) => { parca[p.type] = p.value; });
  const ad = ayAdi.formatToParts(d).find((p) => p.type === 'month')?.value || '';
  const sonuc = { gun: Number(parca.day), ay: Number(parca.month), yil: Number(parca.year), ayAdi: ad };
  sonuc.metin = `${sonuc.gun} ${ad} ${sonuc.yil}`;
  return sonuc;
}

export const RAMAZAN_AYI = 9;

// Verilen gün Ramazan içindeyse o Ramazan'ın bilgisi, değilse null.
// { gun (kaçıncı gün), uzunluk (29 ya da 30), ilkGun, sonGun (miladi), gunler: [miladi tarihler] }
export function ramazanBilgisi(tarih, duzeltme = 0) {
  const h = hicri(tarih, duzeltme);
  if (h.ay !== RAMAZAN_AYI) return null;
  const ilkGun = gunEkle(tarih, -(h.gun - 1));
  let uzunluk = 29;
  if (hicri(gunEkle(ilkGun, 29), duzeltme).ay === RAMAZAN_AYI) uzunluk = 30;
  const gunler = Array.from({ length: uzunluk }, (_, i) => gunEkle(ilkGun, i));
  return { gun: h.gun, uzunluk, yil: h.yil, ilkGun, sonGun: gunler[uzunluk - 1], gunler };
}
