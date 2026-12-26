// Diğer araçlar için tur kapısı: Antigravity CLI (`agy`, Gemini), Codex ve OpenCode'un araç öncesi girdisini
// guvenlik-tur-kapisi.mjs'in anladığı biçime çevirir ve aynı kuralları uygular. Kural burada yeniden yazılmaz, yalnız araç adları çevrilir.
//   node .claude/hooks/guvenlik-diger-araclar.mjs agy|codex|opencode  (kanca; .agents/hooks.json, .codex/hooks.json ve .opencode/plugins/guvenlik-turu.js çağırır)
//   node .claude/hooks/guvenlik-diger-araclar.mjs basla               (turun ilk komutu; koruma açıldı mı, onu söyler)
// Claude Code'da kapı beceriyle açılır; bu araçlarda beceriye bağlı kanca yok, kanca hep çalışır. Bu yüzden kapı `basla` (ya da bir tur
// betiği) görülünce o oturum için açılır: `.claude/guvenlik/etkin/<oturum özeti>`. Alt ajanlar aynı oturum kimliğini taşır
// (OpenCode'da eklenti alt oturumun `parentID` zincirini kök oturuma çözer). Yeni oturumda kapı kapalıdır. (bizim kararımız, kaynaksız)
// agy ve Codex kancanın KENDİSİ çökerse komutu geçirir (resmî belgeleri: antigravity.google/docs/hooks "fail open";
// learn.chatgpt.com/docs/hooks); OpenCode eklentisi hata fırlatınca aracı durdurur. Yine de her hata yakalanıp "engelle"ye çevrilir ve
// `basla` kancanın çalıştığını sınar.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ETKIN = '.claude/guvenlik/etkin';
const BASLA = 'node .claude/hooks/guvenlik-diger-araclar.mjs basla';
const TAZE_MS = 60_000;
const OKUMA_NOTU = ' Dosya okumak için: `cat`, `nl -ba`, `head -n N`, `tail -n N`, `wc -l`, `sed -n \'1,200p\'` (yalnız proje içindeki, gizli olmayan dosya) ve `ls`; aramak için `git grep -l` sonra `git grep -n <kalıp> -- <dosya>`.';
// Adı bunlardan birini taşıyan başka araç (MCP, tarayıcı, zamanlayıcı, yeni ajan tanımı) turda kapalıdır.
const YAZABILEN = /mcp|write|edit|replace|create|delete|define_subagent|schedule|generate|browser|execute|patch|notebook/i;
const ZARARSIZ = new Set(['write_todos', 'write_stdin', 'todowrite']);
// OpenCode'da MCP araçları `<sunucu>_<araç>` adıyla (mcp öneki olmadan) gelir; bu yüzden yalnız bilinen zararsız yerleşik araçlar serbesttir.
const OPENCODE_SERBEST = new Set(['question', 'skill', 'todowrite', 'todoread']);

const metin = (x) => (typeof x === 'string' ? x : '');

function gercekYol(yol) {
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

function projeIcindeGizlisizMi(yol, kok, GIZLI_AD) {
  if (typeof yol !== 'string' || !yol.trim()) return false;
  const parca = yol.replace(/[[\]]/g, '').split(/[\\/]/).pop();
  if (!parca || GIZLI_AD.test(parca)) return false;
  try {
    const hedef = gercekYol(resolve(kok, yol));
    const rel = relative(realpathSync(kok), hedef);
    if (rel.startsWith('..') || isAbsolute(rel)) return false;
    const son = hedef.split(/[\\/]/).pop();
    return Boolean(son && !GIZLI_AD.test(son));
  } catch {
    return false;
  }
}

// Aracın girdisi → { oturum, cwd, cagrilar: [{ tool_name, tool_input }] }; tanınmayan araç adıyla kalır.
export function cevir(arac, g) {
  if (arac === 'agy') {
    const ad = metin(g?.toolCall?.name);
    const a = g?.toolCall?.args ?? {};
    const tek = (tool_name, tool_input) => [{ tool_name, tool_input }];
    let cagrilar = tek(ad, a);
    if (ad === 'run_command') cagrilar = tek('Bash', { command: a.CommandLine });
    else if (ad === 'write_file') cagrilar = tek('Write', { file_path: a.Path });
    else if (ad === 'edit_file') cagrilar = tek('Edit', { file_path: a.Path });
    else if (ad === 'read_file') cagrilar = tek('Read', { file_path: a.Path });
    else if (ad === 'invoke_subagent') {
      // Belge `Subagents` listesi der; agy 1.6.3 tek ajanı düz alanlarla gönderdi (2026-12-24 denemesi). İkisi birden gelirse hepsi denetlenir.
      const liste = Array.isArray(a.Subagents) ? [...a.Subagents] : [];
      if (!liste.length || 'TypeName' in a || 'Workspace' in a) liste.push(a);
      cagrilar = liste.map((s) => ({ tool_name: 'Agent', tool_input: { subagent_type: ['', 'inherit'].includes(metin(s?.Workspace)) ? s?.TypeName : null } }));
    }
    return { oturum: metin(g?.rootConversationId) || metin(g?.conversationId), cwd: metin(a.Cwd) || metin(g?.cwd), cagrilar };
  }
  if (arac === 'opencode') {
    const ad = metin(g?.tool);
    const a = g?.input ?? {};
    const tek = (tool_name, tool_input) => [{ tool_name, tool_input }];
    let cagrilar;
    if (ad === 'shell' || ad === 'bash') cagrilar = tek('Bash', { command: a.command });
    else if (ad === 'read') cagrilar = tek('Read', { file_path: a.path ?? a.filePath });
    else if (ad === 'write') cagrilar = tek('Write', { file_path: a.path ?? a.filePath });
    else if (ad === 'edit' || ad === 'multiedit') cagrilar = tek('Edit', { file_path: a.path ?? a.filePath });
    else if (ad === 'patch' || ad === 'apply_patch') {
      const yama = metin(a.patchText) || metin(a.command);
      const yollar = [...yama.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+?)\s*$/gm)].map((m) => m[1]);
      cagrilar = (yollar.length ? yollar : [null]).map((y) => ({ tool_name: 'Write', tool_input: { file_path: y } }));
    } else if (ad === 'subagent' || ad === 'task') cagrilar = tek('Agent', { subagent_type: a.agent ?? a.subagent_type });
    else if (ad === 'glob' || ad === 'grep' || ad === 'list') cagrilar = tek('Search', { aranan: ad, path: a.path, include: a.include, pattern: a.pattern });
    else if (OPENCODE_SERBEST.has(ad)) cagrilar = tek(ad, a);
    else cagrilar = tek('YasakArac', { ad });
    return { oturum: metin(g?.rootSessionID) || metin(g?.sessionID), cwd: metin(g?.cwd) || metin(a.workdir), cagrilar };
  }
  const ad = metin(g?.tool_name);
  const a = g?.tool_input ?? {};
  let cagrilar = [{ tool_name: ad, tool_input: a }];
  if (ad === 'apply_patch') {
    const yollar = [...metin(a.command).matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+?)\s*$/gm)].map((m) => m[1]);
    cagrilar = (yollar.length ? yollar : [null]).map((y) => ({ tool_name: 'Write', tool_input: { file_path: y } }));
  } else if (/(^|[._])spawn_agent$/.test(ad)) cagrilar = [{ tool_name: 'Agent', tool_input: { subagent_type: a.agent_type } }];
  return { oturum: metin(g?.session_id), cwd: metin(a.workdir) || metin(a.cwd) || metin(g?.cwd), cagrilar };
}

// Bu araçlarda ayrı Read/Grep aracı olmayabilir: dosya kabukla okunur. Yalnız tek, salt okur komut ve proje içindeki dosya.
export function okumaIzinliMi(komut, kok, { sozcukler, GIZLI_AD }) {
  const t = sozcukler(komut);
  if (!t) return false;
  const [ad, ...arg] = t;
  const icerde = (yol, dosya) => {
    try {
      const gercek = realpathSync(resolve(kok, yol));
      const rel = relative(realpathSync(kok), gercek);
      if (rel.startsWith('..') || isAbsolute(rel)) return false;
      if ([yol, gercek].some((y) => GIZLI_AD.test(y.split('/').pop()))) return false;
      return !dosya || statSync(gercek).isFile();
    } catch { return false; }
  };
  const dosyalar = (l) => l.length > 0 && l.every((y) => !y.startsWith('-') && icerde(y, true));
  if (ad === 'ls') return arg.every((x) => (x.startsWith('-') ? /^-[alhR1]+$/.test(x) : icerde(x, false)));
  if (ad === 'sed') return arg[0] === '-n' && /^\d+(,(\d+|\$))?p$/.test(arg[1] ?? '') && dosyalar(arg.slice(2));
  if (ad === 'cat' || ad === 'nl' || ad === 'wc') {
    const izinli = { cat: '-n', nl: '-ba', wc: '-l' }[ad];
    return dosyalar(arg[0] === izinli ? arg.slice(1) : arg);
  }
  if (ad === 'head' || ad === 'tail') {
    if (arg[0] === '-n') return /^\d+$/.test(arg[1] ?? '') && dosyalar(arg.slice(2));
    return dosyalar(/^-n?\d+$/.test(arg[0] ?? '') ? arg.slice(1) : arg);
  }
  return false;
}

const izYolu = (kok, oturum) => join(kok, ETKIN, createHash('sha256').update(oturum).digest('hex').slice(0, 32));
function izBirak(kok, oturum) {
  mkdirSync(join(kok, ETKIN), { recursive: true });
  writeFileSync(join(kok, ETKIN, '.gitignore'), '*\n');
  writeFileSync(izYolu(kok, oturum), '');
}

// Karar: null = geçer, metin = engel nedeni.
export async function karar(arac, girdi, kok) {
  const { oturum, cwd, cagrilar } = cevir(arac, girdi);
  const komut = metin(cagrilar[0]?.tool_input?.command).trim();
  const kabuk = cagrilar[0]?.tool_name === 'Bash';
  const turKomutu = kabuk && (komut === BASLA || /guvenlik-turu\/scripts\//.test(komut));
  if (!turKomutu && !(oturum && existsSync(izYolu(kok, oturum)))) return null; // tur yok: normal işe karışma
  if (!oturum) return 'Oturum kimliği okunamadı; tur koruması açılamaz.';
  if (turKomutu) izBirak(kok, oturum);
  if (cwd && kabuk) {
    let ayni = false;
    try { ayni = realpathSync(resolve(kok, cwd)) === realpathSync(kok); } catch { ayni = false; }
    if (!ayni) return 'Güvenlik turu proje kökünden çalıştırılır; aracı proje kökünde aç.';
  }
  if (komut === BASLA && kabuk) return null;

  const { denetle } = await import('./guvenlik-tur-kapisi.mjs');
  const kurallar = await import('./guvenlik-yalniz-git.mjs');
  for (const c of cagrilar) {
    if (c.tool_name === 'YasakArac') return `Güvenlik turunda \`${c.tool_input?.ad || '?'}\` aracı kapalı.`;
    if (c.tool_name === 'Read') {
      if (!projeIcindeGizlisizMi(c.tool_input?.file_path, kok, kurallar.GIZLI_AD)) return 'Gizli dosya (şifre, anahtar) veya proje dışı dosya okunamaz.';
      continue;
    }
    if (c.tool_name === 'Search') {
      const p = metin(c.tool_input?.path).trim();
      if (p && !projeIcindeGizlisizMi(p, kok, kurallar.GIZLI_AD)) return 'Gizli dosya veya proje dışı klasör aranamaz.';
      const suz = c.tool_input?.aranan === 'glob' ? metin(c.tool_input?.pattern) : metin(c.tool_input?.include);
      if (suz && suz.replace(/[*?[\]]/g, '').split(/[\\/]/).some((s) => kurallar.GIZLI_AD.test(s))) return 'Gizli dosya deseninde arama yapılamaz.';
      continue;
    }
    if (kabuk && okumaIzinliMi(c.tool_input.command, kok, kurallar)) continue;
    const s = denetle(c, kok);
    if (s.engel) return s.sebep + (kabuk ? OKUMA_NOTU : '');
    if (!['Bash', 'Write', 'Edit', 'Agent'].includes(c.tool_name) && YAZABILEN.test(c.tool_name) && !ZARARSIZ.has(c.tool_name)) return `Güvenlik turunda \`${c.tool_name}\` aracı kapalı.`;
  }
  return null;
}

export function cikti(arac, sebep) {
  if (arac === 'agy' || arac === 'opencode') return JSON.stringify(sebep === null ? {} : { decision: 'deny', reason: sebep });
  return sebep === null ? '' : JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: sebep } });
}

async function kanca(arac, kok) {
  let sebep;
  try {
    let veri = '';
    process.stdin.setEncoding('utf8');
    for await (const p of process.stdin) veri += p;
    sebep = await karar(arac, JSON.parse(veri), kok);
  } catch (e) {
    // Hangi oturum olduğu bilinmiyorsa da engellenir: sessizce açık kalmaktansa görünür hata.
    sebep = `Güvenlik turu kancası hata verdi, güvenlik için engellendi (${e.message}).`;
  }
  process.stdout.write(cikti(arac, sebep));
}

function basla(kok) {
  let acik = false;
  try { acik = readdirSync(join(kok, ETKIN)).some((ad) => ad !== '.gitignore' && Date.now() - statSync(join(kok, ETKIN, ad)).mtimeMs < TAZE_MS); } catch { /* iz yok */ }
  process.stdout.write(acik ? 'KORUMA AÇIK: tura başlayabilirsin.\n'
    : 'KORUMA KAPALI: kanca çalışmadı. Tura BAŞLAMA; kullanıcıya proje klasörüne ve kancalara güven vermesini söyle (`/hooks` ya da OpenCode eklentisi).\n');
  process.exitCode = acik ? 0 : 1;
}

// argv[1] gerçek yola çevrilir: proje sembolik bağlı yoldan açılsa da çalışır; sanal/eksik yolda (ör. Bun /$bunfs) içe aktarma çökmez.
const dogrudan = (() => {
  if (!process.argv[1]) return false;
  try { return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; } catch { return false; }
})();
if (dogrudan) {
  const kok = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const mod = process.argv[2];
  if (mod === 'basla') basla(kok);
  else await kanca(mod === 'agy' || mod === 'opencode' ? mod : 'codex', kok);
}
