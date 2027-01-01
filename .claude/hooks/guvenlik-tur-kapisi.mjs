// Güvenlik turu kapısı (PreToolUse; guvenlik-turu becerisinin frontmatter'ında kayıtlı, beceri çağrıldıktan
// sonra oturum boyunca geçerli): tur sırasında ana oturumun yapabileceklerini daraltır. Resmî db-reader
// kalıbı: izinsizse stderr + exit 2; hata olursa da engeller (fail-closed). Komut çalıştırmaz, yalnız denetler.
//   Bash : tek salt okur git (yalniz-git kuralları + rev-parse/symbolic-ref okuma + tam olarak
//          `git ls-files --others --exclude-standard`), gizle.mjs <raporlar altı yol>, oy-say.mjs <raporlar altı 2-4 yol>,
//          baslat.mjs <kapsam> <düzey> [ana dal] [--klasor <yol>] | denetle <tur klasörü> | devam | urun <tur klasörü> <klasör|dosya>…,
//          adaylar.mjs, kapsam-say.mjs ve rapor.mjs <tur klasörü>,
//          `npm audit --json`, `gitleaks git --redact --ignore-gitleaks-allow --report-format json --report-path <raporlar altı dosya>`. İstisna yok:
//          agent_type hiçbir alt ajana Bash serbestliği vermez. Write/Edit kuralları herkes için aynıdır.
//   Agent/Task : yalnız guvenlik-tanici, guvenlik-harita, guvenlik-inceleyici, guvenlik-dogrulayici, guvenlik-liste.
//   Write/Edit/MultiEdit : yalnız .claude/guvenlik/raporlar/ altı ve .claude/guvenlik/profil.md.
// Bilinen sınır: yalnız Bash ve dosya yazan araçlar denetlenir; MCP araçları ve Read/Grep/Glob kapsam dışıdır
// (gizli dosyaları settings.json'daki Read yasak kuralları korur). Kaynaksız, bizim kararımız.
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep, isAbsolute } from 'node:path';
import { izinliMi as gitIzinliMi, sozcukler, dogrudanMi } from './guvenlik-yalniz-git.mjs';

const RAPOR_DIZINI = '.claude/guvenlik/raporlar';
const PROFIL = '.claude/guvenlik/profil.md';
const GIZLE_BETIGI = '.claude/skills/guvenlik-turu/scripts/gizle.mjs';
const OY_BETIGI = '.claude/skills/guvenlik-turu/scripts/oy-say.mjs';
const BASLAT_BETIGI = '.claude/skills/guvenlik-turu/scripts/baslat.mjs';
const TEK_KLASOR_BETIKLERI = new Set(['.claude/skills/guvenlik-turu/scripts/adaylar.mjs', '.claude/skills/guvenlik-turu/scripts/kapsam-say.mjs', '.claude/skills/guvenlik-turu/scripts/rapor.mjs']);

// baslat.mjs argümanları: kapsam (dal | commit | tam | göreli klasör; `-` ile başlamaz, `..` yok) + düzey, `dal`da isteğe bağlı
// ana dal, `dal` ve `commit`te isteğe bağlı sonda `--klasor <göreli klasör>`; ya da `denetle <raporlar altı klasör>` ve `urun <raporlar altı klasör> <göreli klasör ya da dosya>…`. Betik argümanları ayrıca kendisi denetler. Bizim kararımız, kaynaksız.
function baslatArgIzinliMi(a, raporAltinda) {
  if (a[0] === 'denetle') return a.length === 2 && raporAltinda(a[1]);
  if (a[0] === 'devam') return a.length === 1;
  const goreli = (k) => /^[^-/]/.test(k) && !k.split('/').includes('..');
  if (a[0] === 'urun' && a.length >= 3) return raporAltinda(a[1]) && a.slice(2).every(goreli);
  if (a.at(-2) === '--klasor') {
    if (!['dal', 'commit'].includes(a[0]) || !goreli(a.at(-1))) return false;
    a = a.slice(0, -2);
  }
  const [kapsam, duzey, ana] = a;
  if (a.length < 2 || a.length > 3 || !['hafif', 'derin'].includes(duzey)) return false;
  if (!goreli(kapsam)) return false;
  if (a.length === 3) return kapsam === 'dal' && /^[A-Za-z0-9._/][A-Za-z0-9._/-]*$/.test(ana);
  return true;
}
const IZINLI_AJANLAR = new Set(['guvenlik-tanici', 'guvenlik-harita', 'guvenlik-inceleyici', 'guvenlik-dogrulayici', 'guvenlik-liste']);
const YAZAN_ARACLAR = new Set(['Write', 'Edit', 'MultiEdit']);

// Var olan en yakın üst dizini gerçek yola çevirir (symlink ile dışarı kaçışı kapatır); yoksa ham yol. `.native` (işletim
// sisteminin realpath'i) diskteki asıl yazımı döndürür: Türkçe harfli klasör NFD ya da NFC yazılsa da aynı yol çıkar (N4).
// Yolları kendimiz NFC'ye çevirmeyiz: biçime duyarlı dosya sistemlerinde (Linux) NFD ve NFC ayrı klasördür. (bizim kararımız, kaynaksız)
function gercek(yol) {
  const eksik = [];
  let p = yol;
  while (!existsSync(p)) {
    const ust = dirname(p);
    if (ust === p) return yol;
    eksik.unshift(p.slice(ust.length + (ust.endsWith(sep) ? 0 : 1)));
    p = ust;
  }
  try { return join(realpathSync.native(p), ...eksik); } catch { return yol; }
}

function yazmaIzinliMi(yol, kok) {
  if (typeof yol !== 'string' || yol.trim() === '') return false;
  const hedef = gercek(resolve(kok, yol));
  if (hedef === gercek(resolve(kok, PROFIL))) return true;
  const rel = relative(gercek(resolve(kok, RAPOR_DIZINI)), hedef);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function bashIzinliMi(komut, kok) {
  const t = sozcukler(komut);
  if (!t) return false;
  if (t[0] === 'npm') return t.length === 3 && t[1] === 'audit' && t[2] === '--json';
  if (t[0] === 'gitleaks') {
    // Yalnız git geçmişi taraması (`dir` yok: çalışma ağacındaki izlenmeyen gizli dosyaları okurdu); rapor yolu raporlar altında.
    if (!(t.length === 8 && t[1] === 'git' && t[2] === '--redact' && t[3] === '--ignore-gitleaks-allow' && t[4] === '--report-format'
      && t[5] === 'json' && t[6] === '--report-path' && /^[\w./-]+$/.test(t[7]) && t[7].startsWith(RAPOR_DIZINI + '/')
      && !t[7].endsWith('/') && !t[7].split('/').includes('..'))) return false;
    return yazmaIzinliMi(t[7], kok); // kök çözülür, sembolik bağ ile dışarı kaçış kapalı
  }
  if (t[0] === 'node') {
    const raporAltinda = (p) => p.startsWith(RAPOR_DIZINI + '/') && !p.split('/').includes('..');
    if (t[1] === GIZLE_BETIGI) return t.length === 3 && raporAltinda(t[2]);
    // oy-say.mjs: aday + 1-3 doğrulama dosyası, hepsi raporlar altında (yalnız okur).
    if (t[1] === OY_BETIGI) return t.length >= 4 && t.length <= 6 && t.slice(2).every(raporAltinda);
    if (t[1] === BASLAT_BETIGI) return baslatArgIzinliMi(t.slice(2), raporAltinda);
    if (TEK_KLASOR_BETIKLERI.has(t[1])) return t.length === 3 && raporAltinda(t[2]);
    return false;
  }
  // `dal` kapsamı için git'e eklenmemiş ama yok sayılmayan dosyaların listesi. Yalnız bu tam biçim: --exclude-standard
  // .gitignore'daki (.env gibi) dosyaları listeye almaz; -o/--others başka biçimde yasak kalır. Bizim kararımız, kaynaksız.
  if (t.join(' ') === 'git ls-files --others --exclude-standard') return true;
  return gitIzinliMi(komut, ['rev-parse', 'symbolic-ref'], kok);
}

export function denetle(girdi, kok) {
  const arac = girdi?.tool_name;
  const gi = girdi?.tool_input;
  if (typeof arac !== 'string' || arac === '') return { engel: true, sebep: 'Araç adı okunamadı, güvenlik için engellendi.' };
  if (arac === 'Bash') {
    if (bashIzinliMi(gi?.command, kok)) return { engel: false };
    return { engel: true, sebep: 'Güvenlik turunda Bash yalnız: tek salt okur git (diff/log/show/status/ls-files/grep/rev-parse/symbolic-ref; içerik basan komutta `-- <dosya>` şart, yalnız ad için `--name-only`/`-l`; eklenmemiş dosyalar için yalnız `git ls-files --others --exclude-standard`), `node .claude/skills/guvenlik-turu/scripts/gizle.mjs <raporlar altı dosya>`, `node .claude/skills/guvenlik-turu/scripts/oy-say.mjs <raporlar altı aday ve doğrulama dosyaları>`, `node .claude/skills/guvenlik-turu/scripts/baslat.mjs <kapsam> <düzey> [ana dal] [--klasor <yol>]` ya da `baslat.mjs denetle <tur klasörü>` ya da `baslat.mjs devam` ya da `baslat.mjs urun <tur klasörü> <klasör|dosya>…`, `adaylar.mjs <tur klasörü>`, `kapsam-say.mjs <tur klasörü>`, `rapor.mjs <tur klasörü>`, `npm audit --json` ve `gitleaks git --redact --ignore-gitleaks-allow --report-format json --report-path <raporlar altı dosya>`.' };
  }
  if (YAZAN_ARACLAR.has(arac)) {
    if (yazmaIzinliMi(gi?.file_path, kok)) return { engel: false };
    return { engel: true, sebep: 'Güvenlik turunda yalnız .claude/guvenlik/raporlar/ altına ve .claude/guvenlik/profil.md dosyasına yazılabilir.' };
  }
  if (arac === 'Agent' || arac === 'Task') {
    if (IZINLI_AJANLAR.has(gi?.subagent_type)) return { engel: false };
    return { engel: true, sebep: 'Güvenlik turunda yalnız guvenlik-tanici, guvenlik-harita, guvenlik-inceleyici, guvenlik-dogrulayici ve guvenlik-liste ajanları çağrılabilir.' };
  }
  if (arac === 'NotebookEdit') return { engel: true, sebep: 'Güvenlik turunda not defteri düzenlenemez.' };
  return { engel: false };
}

function cli() {
  let veri = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (p) => { veri += p; });
  process.stdin.on('error', hata);
  process.stdin.on('end', () => {
    try {
      const girdi = JSON.parse(veri);
      const kok = process.env.CLAUDE_PROJECT_DIR || girdi?.cwd || process.cwd();
      const sonuc = denetle(girdi, kok);
      if (sonuc.engel) { process.stderr.write(sonuc.sebep + '\n'); process.exit(2); }
      process.exit(0);
    } catch {
      hata();
    }
  });
}
function hata() {
  process.stderr.write('guvenlik-tur-kapisi hata verdi, güvenlik için engellendi\n');
  process.exit(2);
}

if (dogrudanMi(import.meta.url)) {
  try { cli(); } catch { hata(); }
}
