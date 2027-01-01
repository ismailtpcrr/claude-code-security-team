// Önceki rapor: aynı kapsamın son bitmiş raporundaki bulgulardan kodu değişmemiş olanları bulur (Aşama 3, F-2).
// Kullanım: yalnız içe alınır (baslat.mjs taşır, rapor.mjs `iz` yazar). Dosya yazmaz; okuma yalnız verilen işlevle.
// Fikir: claude-security son raporun bulgularından kodu değişmemiş olanları yeni taramanın doğrulayıcılarına verir; bulgu ancak
// alıntılanan kod aynı komşu satırlarla dosyada tek bir yerde duruyorsa taşınır ve satırı yeni yerine göre güncellenir
// (scripts/lib/last_report.py; workflows/scan.js:1471-1479). Kod kopyalanmadı. Bizim kararlarımız (kaynaksız): kodun kendisi
// değil, satırın iki yanından üçer komşusuyla birlikte sha256 özeti (`iz`) saklanır; pencerede sır varsa ya da bulgu kimlik bilgisi bulgusuysa iz yazılmaz.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { gizle } from './gizle.mjs';

const satirlar = (metin) => String(metin ?? '').split(/\r?\n/);
const sade = (s) => s.trim().replace(/\s+/g, ' ');

// Kimlik bilgisi bulguları taşınmaz (iz sırrın özetini taşımasın; gitleaks ve inceleyici yeniden bulur).
export const KIMLIK_CWE = new Set(['CWE-798', 'CWE-259', 'CWE-321']);

// İzin her yandaki komşu satır sayısı (fikir: claude-security ±3 satır, scripts/lib/last_report.py). Eski kayıtlarda 1'di:
// kayıttaki `komsu` alanı hangisiyle yazıldığını söyler, alan yoksa 1.
export const KOMSU = 3;

// 1 tabanlı `satir` ile komşularının (dosya başında/sonunda kırpılır) sadeleşmiş metninin sha256'sı.
// Aralık dışı ya da pencerede gizle.mjs kalıbına uyan bir sır varsa null.
function pencereIzi(s, satir, komsu) {
  if (!Number.isInteger(satir) || satir < 1 || satir > s.length) return null;
  const pencere = s.slice(Math.max(0, satir - 1 - komsu), Math.min(s.length, satir + komsu));
  if (gizle(pencere.join('\n')).sayi > 0) return null;
  return createHash('sha256').update(pencere.map(sade).join('\n')).digest('hex');
}

export function satirIzi(metin, satir, komsu = KOMSU) {
  return pencereIzi(satirlar(metin), satir, komsu);
}

// İzi taşıyan bütün satırlar (1 tabanlı, artan).
export function izBul(metin, iz, komsu = KOMSU) {
  if (typeof iz !== 'string' || !iz) return [];
  const s = satirlar(metin);
  const bulunan = [];
  for (let i = 1; i <= s.length; i++) if (pencereIzi(s, i, komsu) === iz) bulunan.push(i);
  return bulunan;
}

// Bulgu şablonundaki Konum değerinin ilk `dosya:satır` parçası. Göreli olmayan ya da `..` içeren yol, satır < 1 → null.
// `(silindi)` eki (`dal`: değişikliğin sildiği satır) sonuca `silindi: true` ekler.
export function konumAyir(konum) {
  const ilk = String(konum ?? '').replace(/`/g, '').split(',')[0].trim();
  const m = ilk.match(/^(.+?):(\d+)(?:-\d+)?(\s*\(silindi\))?$/);
  if (!m) return null;
  const dosya = m[1].trim().normalize('NFC');
  const satir = Number(m[2]);
  if (!dosya || posix.isAbsolute(dosya) || dosya.includes('\\') || dosya.split('/').includes('..') || satir < 1) return null;
  return { dosya, satir, ...(m[3] ? { silindi: true } : {}) };
}

// Konum satırındaki ilk `dosya:satır[-satır]` parçasını yeni satırla değiştirir.
export function konumuGuncelle(metin, dosya, satir) {
  const kacis = dosya.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return String(metin).replace(/^(\s*-\s*\*\*Konum \(dosya:satır\)\*\*:.*)$/m,
    (satirMetni) => satirMetni.replace(new RegExp(`${kacis}:\\d+(?:-\\d+)?`), `${dosya}:${satir}`));
}

// raporlar/ altında, ad sırasına göre (sayılar sayı olarak) en yeni ve durum.json `kapsam`ı aynı, rapor.md'si olan, bulgular.json'u
// okunan ve taraması tam olan klasör. Sembolik bağ ya da okunamayan klasör atlanır. Yoksa null.
export function oncekiRaporBul(raporlarKlasoru, kapsam) {
  let adlar;
  try { adlar = readdirSync(raporlarKlasoru); } catch { return null; }
  const sirala = new Intl.Collator('en', { numeric: true }).compare;
  for (const ad of adlar.sort(sirala).reverse()) {
    const yol = join(raporlarKlasoru, ad);
    try {
      if (!lstatSync(yol).isDirectory()) continue;
      const durum = JSON.parse(readFileSync(join(yol, 'durum.json'), 'utf8'));
      if (durum?.kapsam !== kapsam || !lstatSync(join(yol, 'rapor.md')).isFile()) continue;
      const b = JSON.parse(readFileSync(join(yol, 'bulgular.json'), 'utf8'));
      if (Array.isArray(b)) return { ad, kayitlar: b }; // eski biçim
      // Eksik tur "son rapor" sayılmaz: bulgusuz bir yarım tur önceki bulguları unutturmasın (fikir: claude-security
      // yalnız doğrulaması tamamlanmış raporu alır, scripts/lib/last_report.py).
      if (b?.tam === true && Array.isArray(b.kayitlar)) return { ad, kayitlar: b.kayitlar };
    } catch { /* eksik ya da bozuk: atla */ }
  }
  return null;
}

// Önceki raporun liste bölümünden taşınan adayın `bulan` değeri: bu turda da ayrı bölümde kalır.
export const ONCEKI_LISTE = 'önceki rapor (liste)';

// Taşınacak kayıtlar: dosyası `izinli` kümesinde (yeni turun kaynak + arka plan listesi; gizli dosya orada olamaz) ve izi dosyada
// tam bir yerde. `oku(dosya)` metin ya da null döndürür; izinli olmayan dosya hiç okunmaz.
export function tasinacaklar(kayitlar, oku, izinli) {
  const sonuc = [];
  for (const kayit of Array.isArray(kayitlar) ? kayitlar : []) {
    if (!kayit || typeof kayit !== 'object' || typeof kayit.iz !== 'string' || typeof kayit.dosya !== 'string') continue;
    if (!izinli.has(kayit.dosya)) continue;
    const metin = oku(kayit.dosya);
    if (typeof metin !== 'string') continue;
    const yer = izBul(metin, kayit.iz, Number.isInteger(kayit.komsu) ? kayit.komsu : 1);
    if (yer.length === 1) sonuc.push({ kayit, satir: yer[0] });
  }
  return sonuc;
}
