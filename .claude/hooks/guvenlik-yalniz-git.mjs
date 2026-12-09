// Yalnız-git hook'u (PreToolUse, matcher Bash): inceleme ajanında Bash'i tek bir salt okunur
// git diff/log/show/status/ls-files/grep komutuyla sınırlar. Resmî db-reader kalıbı: izinsizse
// stderr + exit 2. Hata olursa da engeller (fail-closed). Komut çalıştırmaz, yalnız metni denetler.
import { pathToFileURL } from 'node:url';

const IZINLI_ALT_KOMUT = new Set(['diff', 'log', 'show', 'status', 'ls-files', 'grep']);

// Zincir, yönlendirme, boru, alt kabuk, değişken açma, kaçış, arka plan, çok satır.
const KABUK_OZEL = /[;&|<>`$\\\n\r]/;

// Dosya yazan (--output), dış komut çalıştıran (--ext-diff, --textconv) veya depo dışını okuyan
// (--no-index) seçenekler. git uzun seçenek kısaltmalarını kabul ettiği için önek ile eşlenir.
const YASAK_SECENEK = [/^--ou/, /^--ext/, /^--textc/, /^--no-i/];

// Alt komuta özel yasaklar (git kısa seçenekleri birleştirir: -oi, -nO).
// grep: -O/--open-files-in-pager (dış komut), --untracked/--no-exclude-standard (izlenmeyen/yok sayılan dosyalar).
// ls-files: -o/--others (izlenmeyen dosyalar, yani çoğunlukla gizli dosyalar).
const ALT_KOMUT_YASAK = {
  grep: { kisa: /^-[A-Za-z]*O/, uzun: [/^--op/, /^--u/, /^--no-e/] },
  'ls-files': { kisa: /^-[A-Za-z]*o/, uzun: [/^--o/] },
  // status: --ignored (yok sayılan, yani çoğunlukla gizli dosyaların adlarını listeler); kısa seçeneği yok.
  status: { kisa: /^(?!)/, uzun: [/^--ig/] },
};

// symbolic-ref yazabilir (iki argüman, -d, -m): yalnız tek konumsal argüman + --short/-q okumadır.
function symbolicRefOkuma(arglar) {
  const konumsal = arglar.filter((a) => !a.startsWith('-'));
  const secenek = arglar.filter((a) => a.startsWith('-'));
  return konumsal.length === 1 && secenek.every((a) => ['--short', '-q', '--quiet'].includes(a));
}

export function izinliMi(komut, ekAltKomut = []) {
  if (typeof komut !== 'string') return false;
  if (KABUK_OZEL.test(komut)) return false;
  const t = komut.trim().split(/\s+/);
  if (t[0] !== 'git' || !(IZINLI_ALT_KOMUT.has(t[1]) || ekAltKomut.includes(t[1]))) return false;
  // Tırnaklar kabukta birleşir ("--output"=x → --output=x): denetimden önce çıkar.
  const arglar = t.slice(2).map((p) => p.replace(/['"]/g, ''));
  if (t[1] === 'symbolic-ref' && !symbolicRefOkuma(arglar)) return false;
  const ozel = ALT_KOMUT_YASAK[t[1]];
  return !arglar.some((s) => YASAK_SECENEK.some((k) => k.test(s))
    || (ozel && ((!s.startsWith('--') && ozel.kisa.test(s)) || ozel.uzun.some((k) => k.test(s)))));
}

function cli() {
  let veri = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (p) => { veri += p; });
  process.stdin.on('end', () => {
    try {
      const komut = JSON.parse(veri)?.tool_input?.command;
      if (typeof komut !== 'string') return hata();
      if (izinliMi(komut)) process.exit(0);
      process.stderr.write('Bu ajanda Bash yalnız git diff/log/show/status/ls-files/grep için (tek komut; zincir, yönlendirme, boru, alt kabuk yok).\n');
      process.exit(2);
    } catch {
      hata();
    }
  });
  process.stdin.on('error', hata);
}
function hata() {
  process.stderr.write('guvenlik-yalniz-git hata verdi, güvenlik için engellendi\n');
  process.exit(2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { cli(); } catch { hata(); }
}
