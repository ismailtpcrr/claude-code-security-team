// Rapora girmeden önce sır değerlerini [GİZLENDİ] yapar.
// Kalıplar hook ile aynı tek kaynaktan gelir (SIR_KALIPLARI; bağlantı dizesi parolası dahil).
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SIR_KALIPLARI } from '../../../hooks/guvenlik-koruma.mjs';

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
