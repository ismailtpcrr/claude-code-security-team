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

// Özel anahtar: listedeki kalıp yalnız BEGIN başlığını yakalar; gizlemede
// eşleşen END satırına kadar tüm blok tek parça gizlenir. END yoksa metin sonuna
// kadar gizlenir (güvenli yön).
const OZEL_ANAHTAR_BLOGU = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g;

export function gizle(metin) {
  let sayi = 0;
  let cikti = String(metin);
  const degistir = (kalip, yerine) => {
    cikti = cikti.replace(kalip, (...a) => { sayi++; return typeof yerine === 'function' ? yerine(...a) : yerine; });
  };

  degistir(OZEL_ANAHTAR_BLOGU, GIZLI);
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
