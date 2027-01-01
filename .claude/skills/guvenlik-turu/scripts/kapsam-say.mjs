// Kapsam sayma betiği: tur klasöründeki kayıtlardan hiçbir parçaya girmeyen ve hiçbir ajanın okumadığı kaynak
// dosyaları hesaplar; okuma listesi bildirmeyen ajanları adlandırır.
// Kullanım (proje kökünden): node .claude/skills/guvenlik-turu/scripts/kapsam-say.mjs <tur klasörü>
//   <tur klasörü> = .claude/guvenlik/raporlar/<YYYY-AA-GG>-<SSDD>-<kapsam-adı> (göreli, `..` yok).
// Okur: durum.json (parcalar, isler[].dosya, liste.dosya), dosyalar.json (kaynak), iş ve liste çıktılarının
// `## Okunan dosyalar` bölümü. Hiçbir şey yazmaz ve çalıştırmaz.
// Çıktı: {"parcasiz":[…],"okunmayan":[…],"okuma_listesi_yok":[…]}. Çıkış 2 = kullanım hatası; 1 = işlem hatası.
// Fikir: claude-security okunan dosyaları araştırmacının bildirdiği listeden alır, okunmayanları kodla hesaplar;
// hiç okuma bildirmeyen araştırmacı kayıp sayılır (workflows/scan.js:721-738). Kod kopyalanmadı.
import { readFileSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, basename, join } from 'node:path';
import { dogrudanMi } from '../../../hooks/guvenlik-yalniz-git.mjs';

export const RAPOR_DIZINI = '.claude/guvenlik/raporlar';

const nfc = (s) => String(s).normalize('NFC');
const dizi = (x) => (Array.isArray(x) ? x : []);
const tekil = (a) => [...new Set(a)];

// Bir satır kod bloğu çiti mi (``` ya da ~~~)? Çit içindeki `#` satırları başlık sayılmaz.
const CIT = /^\s{0,3}(```|~~~)/;
const BASLIK = /^(#{1,6})[ \t]+(.*?)[ \t#]*$/;

// Yanıtın bütünü kod çiti içine alınmışsa çit atılır: çıktı biçimi ajanlara çit içinde gösterilir, bazen çitiyle kopyalanır.
export function zarfsiz(metin) {
  const m = String(metin ?? '').match(/^\s*(`{3,}|~{3,})[a-zA-Z]*[ \t]*\r?\n([^]*?)\r?\n\1[ \t]*\s*$/);
  return m && /^#{1,2}[ \t]/m.test(m[2]) ? m[2] : String(metin ?? '');
}

// Metni `duzey` başlıklarına böler: [{ baslik, govde }] (sırayla). Bölüm, aynı ya da daha üst düzey başlıkta biter.
// İlk başlıktan önceki metin alınmaz. Gövdenin baştaki boş satırları ve sondaki boşluklar atılır.
export function bloklar(metin, duzey = 2) {
  const sonuc = [];
  let acik = null;
  let citte = false;
  for (const satir of nfc(zarfsiz(metin)).split(/\r?\n/)) {
    if (CIT.test(satir)) citte = !citte;
    const m = citte ? null : satir.match(BASLIK);
    if (m && m[1].length <= duzey) {
      acik = m[1].length === duzey ? { baslik: m[2].trim(), satirlar: [] } : null;
      if (acik) sonuc.push(acik);
      continue;
    }
    if (acik) acik.satirlar.push(satir);
  }
  return sonuc.map(({ baslik, satirlar }) => ({ baslik, govde: satirlar.join('\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd() }));
}

// `## Başlık` (düzey 2) ya da `### Başlık` (düzey 3) bölümleri: başlık → gövde. Aynı başlık iki kez geçerse
// gövdeler alt alta birleşir (bizim kararımız, kaynaksız).
export function bolumler(metin, duzey = 2) {
  const harita = new Map();
  for (const { baslik, govde } of bloklar(metin, duzey)) {
    harita.set(baslik, harita.has(baslik) ? `${harita.get(baslik)}\n${govde}` : govde);
  }
  return harita;
}

// `## Okunan dosyalar` bölümündeki `- <yol>` satırları; bölüm yoksa null (ajan okuma bildirmedi).
// Satırda ters tırnaklı metin varsa yol odur; baştaki `./` ve sondaki `:satır` ya da `:başlangıç-bitiş` atılır;
// `yok` satırı yol değildir (bizim kararımız, kaynaksız).
export function okunanlar(metin, kok = nfc(process.cwd())) {
  const b = bolumler(metin, 2);
  if (!b.has('Okunan dosyalar')) return null;
  const yollar = [];
  for (const satir of b.get('Okunan dosyalar').split('\n')) {
    const m = satir.match(/^\s*[-*]\s+(.+?)\s*$/);
    if (!m) continue;
    const tirnakli = m[1].match(/`([^`]+)`/);
    // Ters tırnaksız satırın sonundaki açıklama (`(tamamı)`, `— kısmen`) ve proje kökü öneki atılır.
    let yol = (tirnakli ? tirnakli[1] : m[1].replace(/\s+(?:\([^()]*\)|[—–] .*)$/, '')).trim();
    if (yol.startsWith(`${kok}/`)) yol = yol.slice(kok.length + 1);
    yol = yol.replace(/^\.\//, '').replace(/:\d+(?:-\d+)?$/, '');
    if (yol && !/^(yok|-)$/i.test(yol)) yollar.push(yol);
  }
  return tekil(yollar);
}

// parcasiz: hiçbir parçada olmayan kaynak dosyalar (parcalar null ise boş; `dosyalar` alanı olmayan parça tüm kaynaktır).
// okunmayan: hiçbir ajanın okunan listesinde olmayan kaynak dosyalar (parçasızlar ayrı listede), kaynak sırasıyla. Kaydı
// olmayan ya da hiç çalışmamış inceleyicinin dosyaları da buraya düşer: yarım tur "0 okunmayan" göstermesin.
// okuma_listesi_yok: okunan listesi null olan ajanların adları (verdikleri dosyalar okunmadı sayılır).
export function kapsamSay({ kaynak = [], parcalar = null, ciktilar = [] } = {}) {
  const k = tekil(dizi(kaynak).map(nfc));
  let parcasiz = [];
  if (Array.isArray(parcalar) && !parcalar.some((p) => !Array.isArray(p?.dosyalar))) {
    const parcada = new Set(parcalar.flatMap((p) => p.dosyalar.map(nfc)));
    parcasiz = k.filter((y) => !parcada.has(y));
  }
  const disarida = new Set(parcasiz);
  const okunan = new Set(dizi(ciktilar).flatMap((c) => dizi(c?.okunan).map(nfc)));
  return {
    parcasiz,
    okunmayan: k.filter((y) => !disarida.has(y) && !okunan.has(y)),
    okuma_listesi_yok: dizi(ciktilar).filter((c) => !Array.isArray(c?.okunan)).map((c) => String(c?.ad ?? '?')),
  };
}

// ---- dosya okuma (yalnız tur klasörü içi) ----

// `ic` gerçek yolu `ust`ün içinde mi (sembolik bağla dışarı çıkış yok)?
function icindeMi(ust, ic) {
  const r = relative(ust, ic);
  return r !== '' && !r.startsWith('..') && !isAbsolute(r);
}

// Tur klasörü argümanını denetler: `.claude/guvenlik/raporlar/<tur>` (göreli, tek düzey, `..` ve `\` yok; sonda `/`
// olabilir). Dönüş: { klasor } (gerçek mutlak yol) ya da { kod: 2 | 1, mesaj }. Tek düzey kuralı bizim kararımız, kaynaksız.
export function turKlasoru(arg, kok = process.cwd()) {
  const gecersiz = { kod: 2, mesaj: `tur klasörü ${RAPOR_DIZINI}/<tur> biçiminde, göreli ve \`..\` içermeden verilmeli` };
  if (typeof arg !== 'string' || arg.includes('..') || /[\\\0]/.test(arg) || isAbsolute(arg)) return gecersiz;
  const m = arg.match(/^\.claude\/guvenlik\/raporlar\/([^/]+)\/?$/);
  if (!m || m[1] === '.') return gecersiz;
  let klasor;
  let raporlar;
  try {
    raporlar = realpathSync(resolve(kok, RAPOR_DIZINI));
    klasor = realpathSync(resolve(kok, arg));
  } catch {
    return { kod: 1, mesaj: `tur klasörü bulunamadı: ${arg}` };
  }
  if (!icindeMi(raporlar, klasor)) return gecersiz;
  return { klasor };
}

// durum.json'daki göreli yol → tur klasörü içindeki gerçek yol; mutlak, `..` içeren ya da (sembolik bağla) klasör
// dışına çıkan yol null (bizim kararımız, kaynaksız: betik tur klasörü dışındaki hiçbir dosyayı okumaz).
export function icYol(klasor, goreli) {
  if (typeof goreli !== 'string' || goreli === '' || isAbsolute(goreli) || /[\\\0]/.test(goreli) || goreli.split('/').includes('..')) return null;
  try {
    const gercek = realpathSync(join(klasor, goreli));
    return icindeMi(realpathSync(klasor), gercek) ? gercek : null;
  } catch {
    return null;
  }
}

// Tur klasörü içindeki dosyanın metni (NFC); okunamazsa null.
export function metinOku(klasor, goreli) {
  const yol = icYol(klasor, goreli);
  if (!yol) return null;
  try { return nfc(readFileSync(yol, 'utf8')); } catch { return null; }
}

// Zorunlu JSON dosyası (durum.json, dosyalar.json); okunamazsa ya da nesne değilse Türkçe hata fırlatır.
export function jsonOku(klasor, ad) {
  const metin = metinOku(klasor, ad);
  if (metin === null) throw new Error(`${ad} okunamadı`);
  let veri;
  try { veri = JSON.parse(metin); } catch { throw new Error(`${ad} geçerli JSON değil`); }
  if (!veri || typeof veri !== 'object' || Array.isArray(veri)) throw new Error(`${ad} bir JSON nesnesi değil`);
  return veri;
}

// durum.json'da alan nesne ({ dosya, durum }) ya da doğrudan yol olabilir.
export const dosyaAlani = (x) => (typeof x === 'string' ? x : typeof x?.dosya === 'string' ? x.dosya : null);

// Tur klasörünü okur: { durum, dosyalar, isler: [{ ad, verilen, okunan, metin }], liste: {…} | null, kapsam }.
// Parça: durum.parcalar boşsa parça bilgisi yok (parcasiz hesaplanmaz); `dosyalar` alanı olmayan parça tüm kaynaktır;
// işin parçası listede yoksa verilen tüm kaynaktır (bizim kararımız, kaynaksız). Liste ajanı: durum.liste null ya da
// `durum: "bekliyor"` ise henüz çağrılmamıştır, sayılmaz (bizim kararımız, kaynaksız); verilen tüm kaynaktır.
// Dosyası okunamayan iş/liste okuma listesi bildirmemiş sayılır.
export function turGirdileri(klasor) {
  const durum = jsonOku(klasor, 'durum.json');
  const dosyalar = jsonOku(klasor, 'dosyalar.json');
  // `dal`da değişen arka plan dosyaları (test, belge) da okunmalıdır: değişikliğin parçasıdırlar (fikir: claude-security değişen bütün
  // dosyaları gruplara koyar, workflows/scan.js).
  const kaynak = [...dizi(dosyalar.kaynak), ...(durum.kapsam === 'dal' ? dizi(dosyalar.arka_plan) : [])].map(nfc);
  const parcalar = dizi(durum.parcalar).length === 0 ? null
    : durum.parcalar.map((p) => ({ ad: String(p?.ad ?? ''), dosyalar: Array.isArray(p?.dosyalar) ? [...p.dosyalar, ...dizi(p.arka_plan)].map(nfc) : kaynak }));

  const isler = dizi(durum.isler).map((is, i) => {
    const dosya = dosyaAlani(is);
    const ad = is?.no != null ? `is-${is.no}` : dosya ? basename(dosya).replace(/\.md$/, '') : `is-${i + 1}`;
    const parca = parcalar?.find((p) => p.ad === String(is?.parca ?? ''));
    const metin = dosya ? metinOku(klasor, dosya) : null;
    return { ad, parca: String(is?.parca ?? ''), verilen: parca ? parca.dosyalar : kaynak, okunan: metin === null ? null : okunanlar(metin), metin };
  });

  let liste = null;
  if (durum.liste && durum.liste.durum !== 'bekliyor') {
    const dosya = dosyaAlani(durum.liste);
    const metin = dosya ? metinOku(klasor, dosya) : null;
    liste = { ad: 'liste', verilen: kaynak, okunan: metin === null ? null : okunanlar(metin), metin };
  }

  // Liste ek bir bakıştır: okudukları ana incelemenin okuma hesabını değiştirmez, raporda kendi bölümünde yazar. (kullanıcı kararı 2027-01-01)
  const ciktilar = isler.map(({ ad, verilen, okunan }) => ({ ad, verilen, okunan }));
  return { durum, dosyalar, isler, liste, kapsam: kapsamSay({ kaynak, parcalar, ciktilar }) };
}

if (dogrudanMi(import.meta.url)) {
  const arg = process.argv.slice(2);
  if (arg.length !== 1) {
    process.stderr.write(`Kullanım: kapsam-say.mjs ${RAPOR_DIZINI}/<tur klasörü>\n`);
    process.exit(2);
  }
  const t = turKlasoru(arg[0]);
  if (!t.klasor) {
    process.stderr.write(t.kod === 2 ? `Kullanım: kapsam-say.mjs ${RAPOR_DIZINI}/<tur klasörü> (${t.mesaj})\n` : `Hata: ${t.mesaj}\n`);
    process.exit(t.kod);
  }
  try {
    process.stdout.write(JSON.stringify(turGirdileri(t.klasor).kapsam) + '\n');
  } catch (e) {
    process.stderr.write(`Hata: ${e.message}\n`);
    process.exit(1);
  }
}
