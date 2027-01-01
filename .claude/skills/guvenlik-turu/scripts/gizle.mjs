// Rapora girmeden önce sır değerlerini [GİZLENDİ] yapar.
// Kalıplar bu dosyadaki SIR_KALIPLARI'dır (bağlantı dizesi parolası dahil).
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Sır değeri kalıpları (tek kaynak; 2026-12-15'te kaldırılan guvenlik-koruma.mjs'ten taşındı).
// Kalıplardaki uzunluk sınırları ({16}, {24,}, {36,}, {10,}) yaygın anahtar biçimlerine göre seçildi; resmî belgeyle
// doğrulanmadı (bizim kararımız, kaynaksız). Kaynağı olan tek uzunluk dışı bilgi sb_secret_ önekidir (aşağıda).
export const SIR_KALIPLARI = [
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /sk_live_[A-Za-z0-9]{24,}/,
  /eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/,
  /gh[pousr]_[A-Za-z0-9]{36,}/,
  /AIza[0-9A-Za-z_-]{35}/,
  /xox[abprs]-[A-Za-z0-9-]{10,}/,
  // Bağlantı dizesi parolası (şema://[kullanıcı]:PAROLA@host); kullanıcı boş olabilir. Parola, boşluğa
  // kadar olan parçadaki SON '@'e kadardır (parolada '@' ve '/' olabilir). Yer tutucular ([YOUR-PASSWORD],
  // ${DEĞİŞKEN}, <parola>, %s ve zaten gizlenmiş [GİZLENDİ]) sır sayılmaz. Bilinen yanlış pozitif:
  // https://host:8080/a@b. Kaynaksız, bizim kararımız.
  /(?<=\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]*:)(?![[$<{%*])\S+(?=@)/i,
  // Supabase gizli anahtarı: biçim "sb_secret_..." resmî belgede (supabase.com/docs/guides/api/api-keys,
  // "Secret keys: sb_secret_..."); sonekin karakter kümesi ve uzunluğu belgede yok, {16,} bizim kararımız, kaynaksız.
  /sb_secret_[A-Za-z0-9_-]{16,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/,
  /\bsk-(?:ant|proj)-[A-Za-z0-9_-]{16,}/,
  // Koda düz yazılmış parola/anahtar: adı parola, şifre, secret, token, api key… olan değişkene atanan TIRNAKLI değer
  // (JSON içinde `\"` ile kaçmış hâli de). Yer tutucular (`${…}`, `<…>`, `{{…}}`, `%s`, `[…]`) ve boşluk içeren metin sayılmaz.
  // Yanlışlıkla sıradan bir değeri gizleyebilir: güvenli yön. (kalıplar bizim kararımız, kaynaksız)
  /(?<=(?:password|passwd|pwd|parola|[sş]ifre|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)[\w-]{0,20}\\?["'`]?\s{0,3}(?:=>|:=|:|=)\s{0,3}\\?["'`])(?![$<{%[*])[^"'`\s\\]{6,}(?=\\?["'`])/iu,
  // Ortam dosyası biçimi: BÜYÜK_HARF_ADI=değer (tırnaksız).
  /(?<=\b[A-Z0-9_]*(?:PASSWORD|PASSWD|PAROLA|SIFRE|SECRET|TOKEN|API_?KEY)[A-Z0-9_]*=)(?![$<{%[*"'`\\]|process\.|os\.)[^\s"'`\\),;]{6,}/,
];

const GIZLI = '[GİZLENDİ]';

// Özel anahtar bloğu: BEGIN başlığından sonra yalnız anahtara benzeyen satırlar (ve varsa END) gizlenir. Kapanış satırı yok diye
// metnin kalanı silinmez: başlığı alıntılayan tek bir aday, ardındaki bütün bulguları götürürdü. Satır sonu gerçek ya da JSON'daki
// kaçışlı `\n` olabilir; kesim her zaman anahtar karakterinde biter, böylece JSON'un tırnağı ve kaçışı bozulmaz.
// (fikir: claude-security yalnız sır değerinin kendisini siler, agents/scan-redactor.md; ölçütler bizim kararımız, kaynaksız)
const ANAHTAR_BASI = /-----BEGIN [A-Z ]*PRIVATE KEY-----/g;
const ANAHTAR_SONU = /-----END [A-Z ]*PRIVATE KEY-----/;
const SATIR_SONU = /\r?\n|(?:\\+r)?\\+n/g;
// Satır başındaki ekler: boşluk, tırnak, alıntı ve fark işaretleri, `silinen:`, satır numarası.
const SATIR_BASI = /^(?:[\s"'`>|+*-]|silinen:|\d+\s*[:|\t])*/;
const PEM_ALANI = /^(?:Proc-Type|DEK-Info|Version|Comment):/;
const ANAHTAR_SATIRI = /^(?:[A-Za-z0-9+/=]{16,}\s+)*[A-Za-z0-9+/=.…]+$/;
const UZUN_PARCA = /[A-Za-z0-9+/=]{40,}/;
const EN_COK_SATIR = 400; // 16384 bitlik anahtar 270 satırdan kısadır

// Başlıktan hemen sonraki metinde anahtarın bittiği yer (kaç karakter gizlenecek).
function anahtarBoyu(metin) {
  let son = 0; // anahtara benzeyen son satırın sonu
  let bas = 0;
  let anahtar = 0;
  let duz = 0;
  SATIR_SONU.lastIndex = 0;
  for (let n = 0; n < EN_COK_SATIR && bas <= metin.length; n++) {
    const ayrac = SATIR_SONU.exec(metin);
    const bitis = ayrac ? ayrac.index : metin.length;
    const satir = metin.slice(bas, bitis);
    if (/-----BEGIN /.test(satir)) break; // başka bir blok
    const kapanis = satir.match(ANAHTAR_SONU);
    // Kapanış bulundu: arası çoğunlukla anahtarsa (ya da boşsa) hepsi gizlenir.
    if (kapanis) return anahtar >= duz ? bas + kapanis.index + kapanis[0].length : son;
    const on = satir.match(SATIR_BASI)[0].length;
    const ic = satir.slice(on).replace(/[^A-Za-z0-9+/=.…]+$/, '');
    if (ic) {
      if (PEM_ALANI.test(ic) || ANAHTAR_SATIRI.test(ic) || UZUN_PARCA.test(ic)) {
        anahtar++;
        if (!duz) son = bas + on + ic.length;
      } else duz++;
    }
    if (!ayrac) break;
    bas = bitis + ayrac[0].length;
  }
  return son;
}

function anahtarlariGizle(metin, say) {
  let cikti = '';
  let yer = 0;
  for (const m of metin.matchAll(ANAHTAR_BASI)) {
    if (m.index < yer) continue;
    cikti += metin.slice(yer, m.index) + GIZLI;
    yer = m.index + m[0].length;
    yer += anahtarBoyu(metin.slice(yer, yer + 40000));
    say();
  }
  return cikti + metin.slice(yer);
}

export function gizle(metin) {
  let sayi = 0;
  let cikti = String(metin);
  const degistir = (kalip, yerine) => {
    cikti = cikti.replace(kalip, (...a) => { sayi++; return typeof yerine === 'function' ? yerine(...a) : yerine; });
  };

  cikti = anahtarlariGizle(cikti, () => { sayi++; });
  for (const k of SIR_KALIPLARI) {
    const bayrak = k.flags.includes('g') ? k.flags : k.flags + 'g';
    degistir(new RegExp(k.source, bayrak), GIZLI);
  }
  return { metin: cikti, sayi };
}

function cli() {
  const yol = process.argv[2];
  if (!yol) {
    process.stderr.write('Kullanım: node gizle.mjs <dosya>\n');
    process.exit(1);
  }
  let icerik;
  try {
    icerik = readFileSync(yol, 'utf8');
  } catch {
    process.stderr.write(`Dosya okunamadı: ${yol}\n`);
    process.exit(1);
  }
  const { metin, sayi } = gizle(icerik);
  try {
    if (sayi > 0) writeFileSync(yol, metin);
  } catch {
    process.stderr.write(`Dosya yazılamadı: ${yol}\n`);
    process.exit(1);
  }
  process.stdout.write(`${sayi}\n`);
}

// Symlink'li yoldan çağrılsa da doğrudan çalıştırma sayılır (realpath); realpath
// hata verirse ham yola düşülür, böylece sessiz no-op olmaz.
function dogrudanMi() {
  const yol = process.argv[1];
  if (!yol) return false;
  let gercek = yol;
  try { gercek = realpathSync(yol); } catch { /* ham yol */ }
  return import.meta.url === pathToFileURL(gercek).href;
}

if (dogrudanMi()) cli();
