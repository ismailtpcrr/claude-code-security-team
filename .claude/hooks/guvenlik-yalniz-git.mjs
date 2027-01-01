// Yalnız-git hook'u (PreToolUse, matcher Bash): inceleme ajanında Bash'i tek bir salt okunur
// git diff/log/show/status/ls-files/grep komutuyla sınırlar. Resmî db-reader kalıbı: izinsizse
// stderr + exit 2. Hata olursa da engeller (fail-closed). Komut çalıştırmaz, yalnız metni denetler.
// Argümanında gizli dosya yolu (ör. HEAD:.env) geçen komutu da reddeder: Read yasağının git ile aşılmaması için.
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { derle, profilDesenleri } from './guvenlik-profil.mjs';

const IZINLI_ALT_KOMUT = new Set(['diff', 'log', 'show', 'status', 'ls-files', 'grep']);

// Komutu kabuğun gördüğü sözcüklere ayırır; kabuğun başka anlam verdiği bir karakter tırnaksızsa null (engellenir): zincir,
// yönlendirme, boru, alt kabuk, değişken, kaçış, arka plan, joker ve süslü parantez açılımı (`{--output=x,HEAD}` iki argüman
// olur). Tek tırnak içinde her karakter düzdür; çift tırnakta `$`, ters tırnak, `\\` ve `!` yine özeldir. Satır sonu hiçbir yerde yok.
// Böylece `src/[id].ts` ve `src/$id.tsx` gibi adlar tek tırnakla verilebilir.
export function sozcukler(komut) {
  if (typeof komut !== 'string' || /[\n\r\0]/.test(komut)) return null;
  const sonuc = [];
  let s = null; // açık sözcük
  let tirnak = null;
  for (const c of komut) {
    if (tirnak) {
      if (c === tirnak) tirnak = null;
      else if (tirnak === '"' && /[$`\\!]/.test(c)) return null;
      else s += c;
    } else if (c === "'" || c === '"') {
      tirnak = c;
      s ??= '';
    } else if (/\s/.test(c)) {
      if (s !== null) sonuc.push(s);
      s = null;
    } else {
      if (/[;&|<>`$\\(){}*?[\]!]/.test(c) || (s === null && /[~#=]/.test(c))) return null;
      s = (s ?? '') + c;
    }
  }
  if (tirnak) return null;
  if (s !== null) sonuc.push(s);
  return sonuc;
}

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

// Gizli dosya adları: `.claude/settings.json` okuma yasak listesiyle aynı desenler, yolun son parçasına uygulanır
// (test ikisini karşılaştırır; liste değişirse burası da değişir). Büyük/küçük harf ayrılmaz. (bizim kararımız, kaynaksız)
export const GIZLI_AD = /^(\.env(\..*)?|.*\.env|.*\.(pem|key|p12|pfx|p8|jks|keystore)|id_(rsa|dsa|ecdsa|ed25519)|.*credentials.*\.json|service-account.*\.json)$/i;

// Profilin `Gizli dosyalar` desenleri: adı sıradan olan gizli dosyayı (`sirlar/prod.txt`) yalnız profil bilir. Profil yoksa liste boştur;
// var ama okunamıyorsa hata fırlar ve komut engellenir. (bizim kararımız, kaynaksız)
function profilGizlileri(projeKok) {
  let metin;
  try { metin = readFileSync(join(projeKok, '.claude/guvenlik/profil.md'), 'utf8'); } catch (e) {
    if (e?.code === 'ENOENT' || e?.code === 'ENOTDIR') return [];
    throw e;
  }
  return profilDesenleri(metin, 'Gizli dosyalar').map(derle);
}

// Argümandaki yol: seçenekte `=` sonrası, `<sürüm>:<yol>` biçiminde `:` sonrası; son yol parçası desene, yolun tümü profilin desenlerine
// bakılır. `:`li yol köke, ötekiler çalışılan klasöre göredir; ikisi de denenir.
function gizliYolMu(arg, { profil = [], kok, projeKok } = {}) {
  const deger = arg.startsWith('-') ? (arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : '') : arg;
  const yol = deger.includes(':') ? deger.slice(deger.indexOf(':') + 1) : deger;
  // `[` ve `]` atılır: `.e[n]v` git'in kendi jokeriyle `.env`e uyar.
  const duz = yol.replace(/[[\]]/g, '').normalize('NFC');
  if (GIZLI_AD.test(duz.split('/').pop())) return true;
  if (!profil.length || !duz) return false;
  const goreli = (taban) => relative(projeKok, resolve(taban, duz)).split(sep).join('/').normalize('NFC');
  return [goreli(projeKok), goreli(kok)].some((y) => y && profil.some((d) => d.test(y) || d.test(`${y}/`)));
}

// Dosya İÇERİĞİ basan komut mu? (Yalnız ad ya da sayı basanlar değil.)
const ICERIKSIZ = /^(--name-only|--name-status|--stat(=.*)?|--numstat|--shortstat|--summary|--raw|--dirstat(=.*)?|--quiet|--no-patch|-s)$/;
const YAMA = /^(-p|-u|--patch.*|-U\d*|--unified.*|-c|--cc|-L.*|--word-diff.*|--color-words.*|--combined.*|--diff-merges.*|--remerge-diff|-W|--function-context|--binary)$/;
function icerikBasar(altKomut, secenekler) {
  if (altKomut === 'grep') return !secenekler.some((a) => /^(--files-with-matches|--files-without-match|--name-only|--count|--quiet|-[A-Za-z]*[lLcq][A-Za-z]*)$/.test(a));
  if (altKomut === 'log') return secenekler.some((a) => YAMA.test(a));
  return secenekler.some((a) => YAMA.test(a)) || !secenekler.some((a) => ICERIKSIZ.test(a));
}

// İçerik basan diff/show/log/grep yalnız adı verilen DOSYALAR için: `-- <dosya> …` (klasör, joker ve `:(…)` yok) ya da
// `git show <sürüm>:<yol>`. Yoksa `git show <commit>` izlenen bir `.env`in içeriğini de basardı. (bizim kararımız, kaynaksız;
// claude-security araştırmacısına geçmişteki sırları okumamasını söyler, agents/scan-component-researcher.md)
function dosyaSinirliMi(altKomut, arglar, kok) {
  const i = arglar.indexOf('--');
  const once = i < 0 ? arglar : arglar.slice(0, i);
  if (!icerikBasar(altKomut, once.filter((a) => a.startsWith('-')))) return true;
  if (altKomut === 'show' && i < 0) {
    const konumsal = once.filter((a) => !a.startsWith('-'));
    return konumsal.length > 0 && konumsal.every((a) => /^[^:]*:[^:]+$/.test(a));
  }
  const yollar = i < 0 ? [] : arglar.slice(i + 1);
  return yollar.length > 0 && yollar.every((y) => {
    if (y === '' || y.startsWith(':') || /[*?]/.test(y) || /(^|\/)\.{0,2}$/.test(y)) return false;
    try { return !lstatSync(resolve(kok, y)).isDirectory(); } catch { return true; } // silinmiş dosya olabilir
  });
}

// Yol olabilecek argümanlar. git grep'te arama kalıbı yol değildir: -e/--regexp değeri, bunlar ve -f yoksa ilk konumsal
// argüman. -f/--file değeri dosya yoludur (kalıpları o dosyadan okur), denetlenir.
function yolArglari(altKomut, arglar) {
  if (altKomut !== 'grep') return arglar;
  const kalipSecenegi = (a) => a === '-e' || a === '--regexp' || /^-[A-Za-z]*e$/.test(a);
  const dosyaSecenegi = (a) => a === '-f' || a === '--file' || /^-[A-Za-z]*f$/.test(a);
  let konumsalKalip = !arglar.some((a) => kalipSecenegi(a) || dosyaSecenegi(a) || /^-[ef]./.test(a) || /^--(regexp|file)=/.test(a));
  const yollar = [];
  let bekleyen = null;
  let ayrac = false;
  for (const a of arglar) {
    if (ayrac) { yollar.push(a); continue; }
    if (bekleyen === 'kalip') { bekleyen = null; continue; }
    if (bekleyen === 'yol') { bekleyen = null; yollar.push(a); continue; }
    if (a === '--') { ayrac = true; continue; }
    if (kalipSecenegi(a)) { bekleyen = 'kalip'; continue; }
    if (dosyaSecenegi(a)) { bekleyen = 'yol'; continue; }
    if (/^--regexp=/.test(a) || /^-e./.test(a)) continue;
    if (/^-f./.test(a)) { yollar.push(a.slice(2)); continue; }
    if (a.startsWith('-')) { yollar.push(a); continue; }
    if (konumsalKalip) { konumsalKalip = false; continue; }
    yollar.push(a);
  }
  return yollar;
}

// symbolic-ref yazabilir (iki argüman, -d, -m): yalnız tek konumsal argüman + --short/-q okumadır.
function symbolicRefOkuma(arglar) {
  const konumsal = arglar.filter((a) => !a.startsWith('-'));
  const secenek = arglar.filter((a) => a.startsWith('-'));
  return konumsal.length === 1 && secenek.every((a) => ['--short', '-q', '--quiet'].includes(a));
}

// `git -C <proje kökü>` düz `git` ile aynıdır: kök çözülür (sembolik bağ dahil), başka her klasör reddedilir. Neden: ilk gerçek
// turda (2026-12-24) inceleyicinin 41 zararsız komutu yalnız bu yüzden engellendi. (bizim kararımız, kaynaksız)
function projeKokuMu(yol, kok, projeKok) {
  try { return realpathSync(resolve(kok, yol)) === realpathSync(projeKok); } catch { return false; }
}

export function izinliMi(komut, ekAltKomut = [], kok = process.cwd(), projeKok = kok) {
  let t = sozcukler(komut);
  if (t && t[0] === 'git' && t[1] === '-C') {
    if (!t[2] || !projeKokuMu(t[2], kok, projeKok)) return false;
    t = ['git', ...t.slice(3)];
    kok = projeKok; // yollar artık kökten çözülür
  }
  if (!t || t[0] !== 'git' || !(IZINLI_ALT_KOMUT.has(t[1]) || ekAltKomut.includes(t[1]))) return false;
  const arglar = t.slice(2);
  if (t[1] === 'symbolic-ref' && !symbolicRefOkuma(arglar)) return false;
  // Gerçek yollar: proje sembolik bağlı bir yoldan açıldıysa göreli yol yanlış çıkardı.
  const cozulen = (y) => { try { return realpathSync(y); } catch { return y; } };
  const gizli = { profil: profilGizlileri(projeKok), kok: cozulen(kok), projeKok: cozulen(projeKok) };
  if (yolArglari(t[1], arglar).some((a) => gizliYolMu(a, gizli))) return false;
  if (['diff', 'show', 'log', 'grep'].includes(t[1]) && !dosyaSinirliMi(t[1], arglar, kok)) return false;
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
      if (izinliMi(komut, [], process.cwd(), process.env.CLAUDE_PROJECT_DIR || process.cwd())) process.exit(0);
      process.stderr.write('Bu ajanda Bash yalnız git diff/log/show/status/ls-files/grep için (tek komut; zincir, yönlendirme, boru, alt kabuk yok; gizli dosya yolu geçemez; `git -C` yalnız proje kökü için). İçerik basan komutta dosya adı ver: `git diff <dal> -- <dosya>`, `git show <commit> -- <dosya>`, `git grep -n x -- <dosya>` (klasör olmaz; yalnız ad için `--name-only`, `--stat`, `git grep -l`). Özel karakterli yolu tek tırnağa al.\n');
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

// Betik doğrudan mı çalıştırıldı? Node modülün adresini gerçek yola çevirir ama argv[1]'i çevirmez: proje sembolik bağlı bir yoldan
// açıldıysa ikisi farklıdır ve kanca sessizce hiçbir şey yapmadan geçerdi. Bu yüzden argv[1] de çözülür.
export function dogrudanMi(modulUrl) {
  const yol = process.argv[1];
  if (!yol) return false;
  let gercek = yol;
  try { gercek = realpathSync(yol); } catch { /* ham yol */ }
  return modulUrl === pathToFileURL(gercek).href;
}

if (dogrudanMi(import.meta.url)) {
  try { cli(); } catch { hata(); }
}
