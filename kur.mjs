// Kurulum: güvenlik turunu bir projeye kopyalar. Yalnız dosya kopyalar; ağa çıkmaz, komut çalıştırmaz.
//   node kur.mjs <proje klasörü> [claude] [gemini] [codex] [opencode]   (araç yazılmazsa dördü de)
// Yalnız bu sistemin `guvenlik-*` dosyalarını yazar (yeniden çalıştırmak günceller). Projenin kendi ayar dosyalarını silmez:
// settings.json ve hooks.json varsa yalnız eksik kayıtları ekler; okunamıyorsa dokunmaz ve söyler. (bizim kararımız, kaynaksız)
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEPO = dirname(fileURLToPath(import.meta.url));
export const ARACLAR = ['claude', 'gemini', 'codex', 'opencode'];
const BIZIM = /guvenlik-diger-araclar\.mjs/;

// Birleştiriciler: var olan ayar + bizimki → yeni ayar. Var olan hiçbir kayıt silinmez ya da değişmez.
const nesne = (x) => x && typeof x === 'object' && !Array.isArray(x);
export function ayarBirlestir(var_, biz) {
  const izin = var_.permissions ?? {};
  const deny = izin.deny ?? [];
  if (!nesne(izin) || !Array.isArray(deny)) throw new Error('permissions.deny beklenen biçimde değil');
  return { ...var_, permissions: { ...izin, deny: [...deny, ...biz.permissions.deny.filter((d) => !deny.includes(d))] } };
}
export const agyKancaBirlestir = (var_, biz) => ({ ...var_, ...biz });
export function codexKancaBirlestir(var_, biz) {
  const kancalar = var_.hooks ?? {};
  const once = kancalar.PreToolUse ?? [];
  if (!nesne(kancalar) || !Array.isArray(once)) throw new Error('hooks.PreToolUse beklenen biçimde değil');
  const kalan = once.filter((g) => !BIZIM.test(JSON.stringify(g)));
  return { ...var_, hooks: { ...kancalar, PreToolUse: [...kalan, ...biz.hooks.PreToolUse] } };
}

const bagMi = (yol) => { try { return lstatSync(yol).isSymbolicLink(); } catch { return false; } };

export function kur(hedef, araclar = ARACLAR) {
  const sonuc = { yazilan: 0, birlestirilen: [], dokunulmayan: [] };
  // Sembolik bağ üzerinden proje dışına yazılmaz.
  const bagsiz = (goreli) => {
    const p = goreli.split('/');
    const bag = p.map((_, i) => p.slice(0, i + 1).join('/')).find((y) => bagMi(join(hedef, y)));
    if (bag) throw new Error(`${bag} bir sembolik bağ; kurulum oraya yazmaz`);
  };
  const kopyala = (klasor) => {
    for (const ad of readdirSync(join(DEPO, klasor)).filter((a) => a.startsWith('guvenlik-') && !a.endsWith('.testi.mjs'))) {
      bagsiz(`${klasor}/${ad}`);
      cpSync(join(DEPO, klasor, ad), join(hedef, klasor, ad), { recursive: true, filter: (k) => !/\.testi\.mjs$|\.DS_Store$/.test(basename(k)) });
      sonuc.yazilan++;
    }
  };
  const birlestir = (dosya, islev) => {
    bagsiz(dosya);
    const biz = JSON.parse(readFileSync(join(DEPO, dosya), 'utf8'));
    const yol = join(hedef, dosya);
    let yeni = biz;
    if (existsSync(yol)) {
      try {
        const eski = JSON.parse(readFileSync(yol, 'utf8'));
        if (!nesne(eski)) throw new Error('JSON nesnesi değil');
        yeni = islev(eski, biz);
        if (JSON.stringify(yeni) === JSON.stringify(eski)) return;
      } catch (e) {
        sonuc.dokunulmayan.push(`${dosya}: ${e.message}`);
        return;
      }
      sonuc.birlestirilen.push(dosya);
    }
    mkdirSync(dirname(yol), { recursive: true });
    writeFileSync(yol, `${JSON.stringify(yeni, null, 2)}\n`);
  };
  // Asıl sistem her araç için gerekir.
  for (const k of ['.claude/agents', '.claude/hooks', '.claude/skills']) kopyala(k);
  if (araclar.includes('claude')) birlestir('.claude/settings.json', ayarBirlestir);
  if (araclar.includes('gemini') || araclar.includes('codex')) kopyala('.agents/skills');
  if (araclar.includes('gemini')) { kopyala('.agents/agents'); birlestir('.agents/hooks.json', agyKancaBirlestir); }
  if (araclar.includes('codex')) { kopyala('.codex/agents'); birlestir('.codex/hooks.json', codexKancaBirlestir); }
  if (araclar.includes('opencode')) {
    for (const k of ['.opencode/agents', '.opencode/plugins', '.opencode/commands', '.opencode/skills']) kopyala(k);
  }
  return sonuc;
}

const BASLAT = {
  claude: 'Claude Code : projede `claude` aç, `/guvenlik-turu dal` yaz',
  gemini: 'Gemini      : projede `agy` aç, `/guvenlik-turu dal` yaz',
  codex: 'Codex       : projede `codex` aç, `/hooks` ile kancaya güven ver, `$guvenlik-turu dal` yaz',
  opencode: 'OpenCode    : projede `opencode` aç, `/guvenlik-turu dal` yaz',
};

// argv[1] gerçek yola çevrilir: proje sembolik bağlı yoldan açılsa da çalışır.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [hedefArg, ...secim] = process.argv.slice(2);
  const hata = (m) => { process.stderr.write(`${m}\nKullanım: node kur.mjs <proje klasörü> [claude] [gemini] [codex] [opencode]\n`); process.exit(2); };
  if (!hedefArg || hedefArg.startsWith('-')) hata('Proje klasörünü yaz.');
  const yanlis = secim.find((a) => !ARACLAR.includes(a));
  if (yanlis) hata(`Bilinmeyen araç: ${yanlis}`);
  const hedef = resolve(hedefArg);
  if (!existsSync(hedef) || !statSync(hedef).isDirectory()) hata(`Klasör yok: ${hedef}`);
  if (hedef === DEPO) hata('Hedef bu deponun kendisi; kendi projenin klasörünü yaz.');
  const araclar = secim.length ? secim : ARACLAR;
  try {
    const s = kur(hedef, araclar);
    const satirlar = [`Kuruldu: ${hedef}`, ...s.birlestirilen.map((d) => `Var olan dosyana eklendi: ${d}`),
      ...s.dokunulmayan.map((d) => `DİKKAT, dokunulmadı; kaydı elle ekle: ${d}`), '', 'Başlatmak için:', ...araclar.map((a) => `  ${BASLAT[a]}`)];
    process.stdout.write(`${satirlar.join('\n')}\n`);
    if (s.dokunulmayan.length) process.exitCode = 1;
  } catch (e) {
    process.stderr.write(`Kurulum yarım kaldı: ${e.message}\n`);
    process.exitCode = 1;
  }
}
