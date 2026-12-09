// Güvenlik turu kapısı (PreToolUse; guvenlik-turu becerisinin frontmatter'ında kayıtlı, beceri çağrıldıktan
// sonra oturum boyunca geçerli): tur sırasında ana oturumun yapabileceklerini daraltır. Resmî db-reader
// kalıbı: izinsizse stderr + exit 2; hata olursa da engeller (fail-closed). Komut çalıştırmaz, yalnız denetler.
//   Bash : tek salt okur git (yalniz-git kuralları + rev-parse/symbolic-ref okuma), gizle.mjs <raporlar altı yol>,
//          `npm audit --json`, `gitleaks git --redact --ignore-gitleaks-allow --report-format json --report-path <raporlar altı dosya>`. İstisna yok:
//          agent_type hiçbir alt ajana Bash serbestliği vermez. Write/Edit kuralları herkes için aynıdır.
//   Agent/Task : yalnız guvenlik-tanici, guvenlik-harita, guvenlik-inceleyici, guvenlik-dogrulayici, guvenlik-uyum.
//   Write/Edit/MultiEdit : yalnız .claude/guvenlik/raporlar/ altı ve .claude/guvenlik/profil.md.
// Bilinen sınır: yalnız Bash ve dosya yazan araçlar denetlenir; MCP araçları ve Read/Grep/Glob kapsam dışıdır
// (gizli dosyaları guvenlik-koruma hook'u ayrıca korur). Kaynaksız, bizim kararımız.
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { izinliMi as gitIzinliMi } from './guvenlik-yalniz-git.mjs';

const KABUK_OZEL = /[;&|<>`$\\\n\r]/;
const RAPOR_DIZINI = '.claude/guvenlik/raporlar';
const PROFIL = '.claude/guvenlik/profil.md';
const GIZLE_BETIGI = '.claude/skills/guvenlik-turu/scripts/gizle.mjs';
const IZINLI_AJANLAR = new Set(['guvenlik-tanici', 'guvenlik-harita', 'guvenlik-inceleyici', 'guvenlik-dogrulayici', 'guvenlik-uyum']);
const YAZAN_ARACLAR = new Set(['Write', 'Edit', 'MultiEdit']);

// Var olan en yakın üst dizini gerçek yola çevirir (symlink ile dışarı kaçışı kapatır); yoksa ham yol.
function gercek(yol) {
  const eksik = [];
  let p = yol;
  while (!existsSync(p)) {
    const ust = dirname(p);
    if (ust === p) return yol;
    eksik.unshift(p.slice(ust.length + (ust.endsWith(sep) ? 0 : 1)));
    p = ust;
  }
  try { return join(realpathSync(p), ...eksik); } catch { return yol; }
}

function yazmaIzinliMi(yol, kok) {
  if (typeof yol !== 'string' || yol.trim() === '') return false;
  const hedef = gercek(resolve(kok, yol));
  if (hedef === gercek(resolve(kok, PROFIL))) return true;
  const rel = relative(gercek(resolve(kok, RAPOR_DIZINI)), hedef);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function bashIzinliMi(komut, kok) {
  if (typeof komut !== 'string' || KABUK_OZEL.test(komut)) return false;
  const t = komut.trim().split(/\s+/);
  if (t[0] === 'npm') return t.length === 3 && t[1] === 'audit' && t[2] === '--json';
  if (t[0] === 'gitleaks') {
    // Yalnız git geçmişi taraması (`dir` yok: çalışma ağacındaki izlenmeyen gizli dosyaları okurdu); rapor yolu raporlar altında.
    if (!(t.length === 8 && t[1] === 'git' && t[2] === '--redact' && t[3] === '--ignore-gitleaks-allow' && t[4] === '--report-format'
      && t[5] === 'json' && t[6] === '--report-path' && /^[\w./-]+$/.test(t[7]) && t[7].startsWith(RAPOR_DIZINI + '/')
      && !t[7].endsWith('/') && !t[7].split('/').includes('..'))) return false;
    return yazmaIzinliMi(t[7], kok); // kök çözülür, sembolik bağ ile dışarı kaçış kapalı
  }
  if (t[0] === 'node') {
    return t.length === 3 && t[1] === GIZLE_BETIGI
      && t[2].startsWith(RAPOR_DIZINI + '/') && !t[2].split('/').includes('..');
  }
  return gitIzinliMi(komut, ['rev-parse', 'symbolic-ref']);
}

export function denetle(girdi, kok) {
  const arac = girdi?.tool_name;
  const gi = girdi?.tool_input;
  if (typeof arac !== 'string' || arac === '') return { engel: true, sebep: 'Araç adı okunamadı, güvenlik için engellendi.' };
  if (arac === 'Bash') {
    if (bashIzinliMi(gi?.command, kok)) return { engel: false };
    return { engel: true, sebep: 'Güvenlik turunda Bash yalnız: tek salt okur git (diff/log/show/status/ls-files/grep/rev-parse/symbolic-ref), `node .claude/skills/guvenlik-turu/scripts/gizle.mjs <raporlar altı dosya>`, `npm audit --json` ve `gitleaks git --redact --ignore-gitleaks-allow --report-format json --report-path <raporlar altı dosya>`.' };
  }
  if (YAZAN_ARACLAR.has(arac)) {
    if (yazmaIzinliMi(gi?.file_path, kok)) return { engel: false };
    return { engel: true, sebep: 'Güvenlik turunda yalnız .claude/guvenlik/raporlar/ altına ve .claude/guvenlik/profil.md dosyasına yazılabilir.' };
  }
  if (arac === 'Agent' || arac === 'Task') {
    if (IZINLI_AJANLAR.has(gi?.subagent_type)) return { engel: false };
    return { engel: true, sebep: 'Güvenlik turunda yalnız guvenlik-tanici, guvenlik-harita, guvenlik-inceleyici, guvenlik-dogrulayici ve guvenlik-uyum ajanları çağrılabilir.' };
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { cli(); } catch { hata(); }
}
