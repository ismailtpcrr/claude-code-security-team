// Tur başlangıç betiği: güvenlik turunun dosya listesini git'ten çıkarır ve süzer, saatli tur klasörünü açar,
// dosyalar.json ile durum.json iskeletini yazar; `denetle` kayıtlı turdan beri kodun değişip değişmediğine bakar.
// Kullanım (proje kökünden):
//   node .claude/skills/guvenlik-turu/scripts/baslat.mjs <dal|commit|tam|klasör> <hafif|derin> [ana-dal] [--klasor <yol>]
//     (`commit` = yalnız son commit; `--klasor` yalnız `dal` ve `commit`te: değişikliğin o klasördeki kısmı)
//   node .claude/skills/guvenlik-turu/scripts/baslat.mjs denetle .claude/guvenlik/raporlar/<tur klasörü>
//   node .claude/skills/guvenlik-turu/scripts/baslat.mjs devam
//   node .claude/skills/guvenlik-turu/scripts/baslat.mjs urun .claude/guvenlik/raporlar/<tur klasörü> <klasör ya da dosya> [<…> …]
// Çıktı (stdout, tek satır JSON): başlangıçta {klasor, kaynak_sayi, arka_plan_sayi, yeni_sayi, silinen_sayi, silinen_kaynak_sayi, dusulen, onceki_sayi, ana_dal, bicim, parca_sayi, kayitli_gizli_sayi};
// denetle'de {ayni, neden}; devam'da {klasor | null, ayni, neden} (en yeni bitmemiş tur + denetle);
// urun'da {tasinan, kaynak_sayi} (arka planda kalan, ama ajanın ürün kodu dediği klasör ve dosyalar kaynağa geçer).
// Yazdığı yer yalnız tur klasörü (ilk dosyası kendi .gitignore'u; fikir: claude-security her rapor klasörüne `*`
// içeren .gitignore yazar, kullanıcı raporu depoda tutmak isterse o tek dosyayı siler; jobs/scan-codebase.md 4. adım).
// Çıkış kodu: 0 tamam, 1 işlem hatası, 2 kullanım hatası ya da proje kökünde değil, 3 ana dal bulunamadı, 4 profil yok.
// Fikir: claude-security başlangıç kaydını model değil betik yazar (scripts/write_scan_meta.py;
// skills/claude-security/jobs/scan-codebase.md:81) ve her taramayı zaman damgalı klasöre koyar (jobs/scan-codebase.md:151).
// Kod kopyalanmadı. Güvenlik: git yalnız execFileSync ile (kabuk yok), yol listeleri -z ile; gizli dosyaların içeriği
// okunmaz, adları hiçbir çıktıya yazılmaz (yalnız sayıları).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, lstatSync, realpathSync, readlinkSync, openSync, readSync, closeSync, constants,
} from 'node:fs';
import { join, posix, sep } from 'node:path';
import { arkaPlanMi, belgeMi, profilDesenleri, kapsamDisiKalemleri, kayitliGizliler, suz, sistemMi, gizliMi, paketKlasorleri, adaGoreKlasor, adaGoreKlasorler } from './dosya-listesi.mjs';
import { ONCEKI_LISTE, oncekiRaporBul, tasinacaklar, konumuGuncelle } from './onceki.mjs';
import { farkBol, degisiklikMetni } from './degisiklik.mjs';
import { duzeltmeMi, dosyalariAyir, gecmisSec } from './gecmis.mjs';
import { adayGuveniOku, guvensiz } from './oy-say.mjs';
import { dogrudanMi } from '../../../hooks/guvenlik-yalniz-git.mjs';

const RAPORLAR = '.claude/guvenlik/raporlar';
const PROFIL = '.claude/guvenlik/profil.md';
const KULLANIM = 'Kullanım: node .claude/skills/guvenlik-turu/scripts/baslat.mjs <dal|commit|tam|klasör> <hafif|derin> [ana-dal] [--klasor <yol>]'
  + ' | denetle .claude/guvenlik/raporlar/<tur klasörü> | devam | urun .claude/guvenlik/raporlar/<tur klasörü> <klasör|dosya>…';
// git çıktısı için üst sınır (execFileSync varsayılanı 1 MB, büyük farkta yetmez). (bizim kararımız, kaynaksız)
const AZAMI_CIKTI = 256 * 1024 * 1024;

const nfc = (s) => String(s).normalize('NFC');

class CikisHatasi extends Error {
  constructor(kod, mesaj) { super(mesaj); this.kod = kod; }
}
const dur = (kod, mesaj) => { throw new CikisHatasi(kod, mesaj); };

// git'i kabuksuz çalıştırır. --no-optional-locks: status/diff index'i yeniden yazmasın (git(1) belgesi; salt okuma).
// Hata mesajına git'in stderr'i ve argümanlar konmaz (argümanda gizli dosya adı olabilir).
function git(kok, arglar, { ham = false } = {}) {
  try {
    return execFileSync('git', ['--no-optional-locks', ...arglar], {
      cwd: kok, encoding: ham ? 'buffer' : 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: AZAMI_CIKTI,
    });
  } catch (e) {
    if (e.code === 'ENOENT') dur(1, 'git bulunamadı');
    const alt = arglar.find((a) => !a.startsWith('-')) ?? 'git';
    dur(1, `git ${alt} başarısız`);
  }
}
const gitDene = (kok, arglar) => {
  try { return git(kok, arglar).trim(); } catch (e) { if (e.message === 'git bulunamadı') throw e; return null; }
};
// -z çıktısı: NUL ile ayrılmış yollar (Türkçe/boşluklu adlar tırnaklanmaz, bozulmaz).
const ayir = (cikti) => cikti.split('\0').filter(Boolean);

// Tur klasörü adı: <YYYY-AA-GG>-<SSDD>-<ad> (yerel saat). Ad: kapsam; Türkçe harfler düz harfe, `/` ve
// [A-Za-z0-9-] dışı karakterler `-`, ardışık `-` teke, baş/son `-` atılır; boş kalırsa `kapsam` (bizim kararımız, kaynaksız).
const TURKCE = { ç: 'c', ğ: 'g', ı: 'i', İ: 'I', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', Ö: 'O', Ş: 'S', Ü: 'U' };
const iki = (n) => String(n).padStart(2, '0');
const tarihMetni = (t) => `${t.getFullYear()}-${iki(t.getMonth() + 1)}-${iki(t.getDate())}`;

export function turAdi(tarih, kapsam) {
  const ad = nfc(kapsam)
    .replace(/[çğıİöşüÇĞÖŞÜ]/g, (h) => TURKCE[h])
    .replace(/[^A-Za-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${tarihMetni(tarih)}-${iki(tarih.getHours())}${iki(tarih.getMinutes())}-${ad || 'kapsam'}`;
}

// Tur klasörünü açar; ad varsa `-2`, `-3`… dener. mkdir atomik olduğu için aynı anda iki çağrı aynı klasörü alamaz;
// eski tur klasörüne yazılmaz (genel rapor M8). Dönen: açılan klasörün adı.
export function turKlasoruAc(ust, ad) {
  for (let i = 1; i <= 1000; i++) {
    const aday = i === 1 ? ad : `${ad}-${i}`;
    try {
      mkdirSync(join(ust, aday));
      return aday;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
  }
  return dur(1, 'tur klasörü açılamadı (çok fazla aynı adlı klasör)');
}

// Tek dosyanın özeti: sembolik bağın hedefi izlenmez (bağın kendisi özetlenir), okunamayan dosya işaretle geçer.
function dosyaOzeti(yol) {
  let bilgi;
  try { bilgi = lstatSync(yol); } catch { return 'yok'; }
  if (bilgi.isSymbolicLink()) {
    try { return `bag:${readlinkSync(yol)}`; } catch { return 'yok'; }
  }
  if (!bilgi.isFile()) return 'dosya-degil';
  const h = createHash('sha256');
  let fd;
  try {
    fd = openSync(yol, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)); // lstat ile open arasında bağa çevrilirse açılmaz
    const tampon = Buffer.alloc(64 * 1024);
    let n;
    while ((n = readSync(fd, tampon, 0, tampon.length, null)) > 0) h.update(tampon.subarray(0, n));
  } catch {
    return 'okunamadi';
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
  return h.digest('hex');
}

// Tur dosyaları çalışma ağacı özetine girmez: tur sürerken yazılan dosyalar "değişti" saydırmasın
// (tur klasörünün .gitignore'u silinmiş olsa da). (bizim kararımız, kaynaksız)
const TUR_HARIC = `:(exclude,literal)${RAPORLAR}`;

// Çalışma ağacı özeti (sha256 hex): `git status --porcelain=v1 -z` + `git diff -z HEAD` çıktısı + her `yeni` dosyanın yolu ve
// içeriğinin sha256'sı. Gizli dosya içeriği okunmaz: değişen izlenen gizli dosyalar farktan pathspec ile çıkarılır
// (yalnız durum satırları kalır); `yeni` listesindeki gizli, sistem, mutlak ya da `..` içeren yollar atlanır (savunma;
// liste zaten süzülmüştür). Bizim eklerimiz (kaynaksız): --untracked-files=all (izlenmeyen klasöre eklenen dosya da
// görünsün), --no-ext-diff/--no-textconv/--no-color/--no-renames (yapılandırmadan bağımsız ve dış komutsuz fark),
// üçüncü argüman `gizli` (profilin Gizli dosyalar desenleri).
export function agacOzeti(kok, yeni, gizli = []) {
  const h = createHash('sha256');
  const parca = (etiket, veri) => {
    const b = Buffer.isBuffer(veri) ? veri : Buffer.from(String(veri));
    h.update(`${etiket}:${b.length}\0`);
    h.update(b);
  };
  parca('durum', git(kok, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--', '.', TUR_HARIC], { ham: true }));
  const degisen = ayir(git(kok, ['diff', '-z', '--name-only', '--no-renames', 'HEAD', '--', '.', TUR_HARIC]));
  const gizliHaric = degisen.filter((y) => gizliMi(y, gizli)).map((y) => `:(exclude,literal)${y}`);
  parca('fark', git(kok, ['diff', '-z', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', 'HEAD', '--', '.', TUR_HARIC,
    ...gizliHaric], { ham: true }));
  for (const ham of Array.isArray(yeni) ? yeni : []) {
    if (typeof ham !== 'string' || !ham) continue;
    const y = nfc(ham);
    if (posix.isAbsolute(y) || y.includes('\\') || y.split('/').some((p) => p === '..' || p === '')) continue;
    if (sistemMi(y) || gizliMi(y, gizli)) continue;
    parca('yeni', y);
    parca('icerik', dosyaOzeti(join(kok, y)));
  }
  return h.digest('hex');
}

// --- Argüman denetimi (G/Ç yok) ---

// Ana dal: plan deseni; ayrıca `-` ile başlayamaz (git seçeneği olmasın) ve `..` içeremez (aralık sözdizimi olmasın).
// (ek iki kural bizim kararımız, kaynaksız)
const ANA_DAL = /^[A-Za-z0-9._/-]+$/;
function anaDalBicimi(ad) {
  if (!ANA_DAL.test(ad) || ad.startsWith('-') || ad.includes('..')) dur(2, `ana dal adı geçersiz (izinli: A-Z a-z 0-9 . _ / -)\n${KULLANIM}`);
  return ad;
}

// Göreli yol: `..`, `\`, NUL içermez, `/` ile başlamaz; `./` ve sondaki `/` atılır.
function goreliYol(ham) {
  const k = nfc(ham);
  if (!k || k.includes('..') || k.includes('\\') || k.includes('\0') || k.startsWith('/')) return null;
  const n = posix.normalize(k).replace(/\/+$/, '');
  return n && n !== '.' ? n : null;
}

function turYolu(ham) {
  const klasor = goreliYol(ham);
  const ad = klasor?.startsWith(`${RAPORLAR}/`) ? klasor.slice(RAPORLAR.length + 1) : '';
  if (!ad || ad.includes('/')) dur(2, `tur klasörü ${RAPORLAR}/<ad> biçiminde olmalı\n${KULLANIM}`);
  return klasor;
}

function argumanlar(argv) {
  if (argv[0] === 'devam') {
    if (argv.length !== 1) dur(2, KULLANIM);
    return { komut: 'devam' };
  }
  if (argv[0] === 'denetle') {
    if (argv.length !== 2) dur(2, KULLANIM);
    return { komut: 'denetle', klasor: turYolu(argv[1]) };
  }
  if (argv[0] === 'urun' && argv.length >= 3) {
    const klasor = turYolu(argv[1]);
    const secilen = argv.slice(2).map(goreliYol);
    if (secilen.includes(null)) dur(2, `klasör göreli olmalı, .. ve \\ içermemeli\n${KULLANIM}`);
    return { komut: 'urun', klasor, secilen };
  }
  // Değişikliğin yalnız bir klasörü (fikir: claude-security `--scope`, jobs/scan-changes.md).
  let dalKlasoru = null;
  if (argv.at(-2) === '--klasor') {
    dalKlasoru = goreliYol(argv.at(-1));
    if (!dalKlasoru || !['dal', 'commit'].includes(argv[0])) dur(2, `--klasor yalnız dal ve commit kapsamında, göreli yolla verilir\n${KULLANIM}`);
    argv = argv.slice(0, -2);
  }
  const [kapsamArg, seviye, anaArg, ...fazla] = argv;
  if (!kapsamArg || !['hafif', 'derin'].includes(seviye) || fazla.length > 0) dur(2, KULLANIM);
  if (kapsamArg !== 'dal' && anaArg !== undefined) dur(2, `ana dal yalnız dal kapsamında verilir\n${KULLANIM}`); // (bizim kararımız, kaynaksız)
  // Yalnız son commit: ilk atasına göre değişiklik turu (fikir: claude-security `--commit`, jobs/scan-changes.md).
  if (kapsamArg === 'commit') return { komut: 'baslat', kapsam: 'dal', seviye, anaDal: 'HEAD^', dalKlasoru };
  if (kapsamArg === 'dal' || kapsamArg === 'tam') {
    return { komut: 'baslat', kapsam: kapsamArg, seviye, dalKlasoru, anaDal: anaArg === undefined ? null : anaDalBicimi(anaArg) };
  }
  const klasor = goreliYol(kapsamArg);
  if (!klasor) dur(2, `klasör göreli olmalı, .. ve \\ içermemeli (tüm depo için "tam")\n${KULLANIM}`);
  return { komut: 'baslat', kapsam: klasor, seviye, anaDal: null };
}

// --- G/Ç ---

// Proje kökü = cwd olmalı (git rev-parse --show-toplevel).
function kokBul() {
  const cwd = process.cwd();
  let ust;
  try {
    ust = git(cwd, ['rev-parse', '--show-toplevel']).trim();
  } catch (e) {
    if (e.message === 'git bulunamadı') throw e;
    dur(2, `git deposu değil; proje kökünden çalıştır\n${KULLANIM}`);
  }
  if (nfc(realpathSync(ust)) !== nfc(realpathSync(cwd))) dur(2, `proje kökünden çalıştır (git rev-parse --show-toplevel)\n${KULLANIM}`);
  return cwd;
}

// Klasör depoda var, gerçek klasör (sembolik bağ değil) ve depo içinde olmalı. (bağ yasağı bizim kararımız, kaynaksız)
function klasorDenetle(kok, klasor) {
  let bilgi;
  try { bilgi = lstatSync(join(kok, klasor)); } catch { dur(2, `klasör depoda yok\n${KULLANIM}`); }
  if (!bilgi.isDirectory()) dur(2, `klasör değil ya da sembolik bağ\n${KULLANIM}`);
  const gercek = realpathSync(join(kok, klasor));
  if (!gercek.startsWith(realpathSync(kok) + sep)) dur(2, `klasör depo dışında\n${KULLANIM}`);
  // Mac ve Windows `SRC`yi de açar ama git yolu harfi harfine arar: 0 dosyalık tur çıkardı.
  if (nfc(realpathSync.native(join(kok, klasor))) !== nfc(join(realpathSync.native(kok), klasor))) dur(2, `klasör adı depodakiyle aynı yazılmalı\n${KULLANIM}`);
}

// `--klasor`: klasör diskte olmalı; değişiklik onu tümüyle sildiyse eski hâlinde (ana dalda) olmalı. Yazım hatası boş bir "TAM" raporu vermesin.
function dalKlasorunuDenetle(kok, klasor, ana) {
  if (existsSync(join(kok, klasor)) || !gitDene(kok, ['--literal-pathspecs', 'ls-tree', '-r', '--name-only', ana, '--', `${klasor}/`])) klasorDenetle(kok, klasor);
}

const profilOku = (kok) => {
  try { return readFileSync(join(kok, PROFIL), 'utf8'); } catch { return null; }
};

const commitAl = (kok) => gitDene(kok, ['rev-parse', '--verify', '-q', 'HEAD^{commit}']);
const commitVarMi = (kok, ad) => gitDene(kok, ['rev-parse', '--verify', '-q', `${ad}^{commit}`]) !== null;

// Ana dal: verilmişse o; yoksa dalın izlediği uzak dal (kendi itilmiş kopyası değilse; ör. `develop`tan açılan dal), sonra origin/HEAD'in
// gösterdiği, origin/main, origin/master, main, master. Hiçbiri yoksa çıkış 3. (sıra fikri: claude-security scripts/lib/change_base.py)
function anaDalBul(kok, verilen) {
  if (verilen) {
    if (!commitVarMi(kok, verilen)) dur(3, 'ana dal bulunamadı (verilen ad depoda yok)');
    return verilen;
  }
  const izlenen = gitDene(kok, ['rev-parse', '--abbrev-ref', '@{upstream}']);
  const itilen = gitDene(kok, ['rev-parse', '--abbrev-ref', '@{push}']);
  const adaylar = [izlenen !== itilen ? izlenen : null, gitDene(kok, ['symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD']),
    'origin/main', 'origin/master', 'main', 'master'];
  for (const a of adaylar) if (a && commitVarMi(kok, a)) return a;
  return dur(3, 'ana dal bulunamadı; ana dalı üçüncü argüman olarak ver');
}

// Kapsamın ham yol listeleri. izlenen: dal'da ana dalla ortak atadan bu yana değişen (silinen hariç) izlenen dosyalar,
// tam/klasörde izlenen dosyalar (çalışma ağacında silinenler hariç). izlenmeyen: .gitignore'da olmayan izlenmeyenler.
// --literal-pathspecs: klasör adındaki *, ?, [ ve : desen sayılmasın. --no-renames: yeniden adlandırma silinen + yeni olur,
// yapılandırmadan bağımsız. tam/klasörde çalışma ağacında silinen izlenen dosya da `silinen`e gider. (bizim kararımız, kaynaksız)
function hamListeler(kok, kapsam, ana, dalKlasoru = null) {
  const yolAyraci = dalKlasoru ? ['--', dalKlasoru] : kapsam === 'tam' || kapsam === 'dal' ? [] : ['--', kapsam];
  const lsFiles = (...a) => ayir(git(kok, ['--literal-pathspecs', 'ls-files', '-z', ...a, ...yolAyraci]));
  const izlenmeyen = lsFiles('--others', '--exclude-standard');
  if (kapsam === 'dal') {
    const fark = (suzgec) => ayir(git(kok, ['--literal-pathspecs', 'diff', '-z', '--name-only', '--no-renames', `--diff-filter=${suzgec}`, '--merge-base', ana,
      '--', ...yolAyraci.slice(1)]));
    return { izlenen: fark('d'), izlenmeyen, silinen: fark('D') };
  }
  const silinen = lsFiles('--deleted');
  const silinenKume = new Set(silinen);
  return { izlenen: lsFiles().filter((y) => !silinenKume.has(y)), izlenmeyen, silinen };
}

// Değişen kaynak dosyaların farkı (`dal`): yalnız süzgeçten geçmiş yollar istenir, gizli dosyanın farkı hiç alınmaz.
// Yollar 200'erlik gruplarla verilir (komut satırı sınırı). Bölüm sayısı ad sayısına uymazsa (ör. dosya → sembolik bağ iki
// bölüm verir) grup dosya dosya alınır. (bizim kararımız, kaynaksız)
function degisenFarklar(kok, ana, yollar, suzgec = 'd', adlandirma = '--no-renames') {
  const diff = (ek, grup) => git(kok, ['--literal-pathspecs', 'diff', '--no-ext-diff', '--no-textconv', '--no-color', adlandirma, '-U0',
    '--inter-hunk-context=0', '--submodule=short', ...ek, `--diff-filter=${suzgec}`, '--merge-base', ana, '--', ...grup]);
  const sonuc = [];
  for (let i = 0; i < yollar.length; i += 200) {
    const grup = yollar.slice(i, i + 200);
    const adlar = ayir(diff(['-z', '--name-only'], grup));
    const bolumler = farkBol(diff([], grup));
    if (adlar.length === bolumler.length) adlar.forEach((yol, k) => sonuc.push({ yol: nfc(yol), fark: bolumler[k] }));
    else for (const yol of adlar) sonuc.push({ yol: nfc(yol), fark: diff([], [yol]) });
  }
  return sonuc;
}

// Yeniden adlandırılan dosyalar (`dal`): Map(yeni yol → eski yol). Yalnız commit'lenmiş ya da `git add` edilmiş olanlar görünür.
// (fikir: claude-security değişiklik farkını yeniden adlandırma tespitiyle alır, workflows/scan.js)
function yenidenAdlandirilan(kok, ana) {
  const p = ayir(git(kok, ['diff', '-z', '--name-status', '-M', '--diff-filter=R', '--merge-base', ana, '--']));
  const m = new Map();
  for (let i = 0; i + 2 < p.length; i += 3) m.set(p[i + 2], p[i + 1]);
  return m;
}

// `dal` turunun değişiklik özeti: değişen, yeniden adlandırılan ve SİLİNEN kaynak dosyalar + değişen arka plan dosyalarının
// yalnız satır aralıkları (değişikliğin eklediği belge satırı kanıt sayılmasın diye). Gizli/kapsam dışı yollar girmez.
function degisiklikYaz(kok, ana, ham, sonuc, yeni, silinenKaynak, adlar) {
  const kume = (liste) => { const k = new Set(liste); return (y) => k.has(nfc(y)); };
  const kaynakta = kume(sonuc.kaynak);
  const arkada = kume(sonuc.arka_plan);
  const silinende = kume(silinenKaynak);
  const farklar = [
    ...degisenFarklar(kok, ana, ham.silinen.filter(silinende), 'D').map((x) => ({ ...x, tur: 'silindi' })),
    ...[...adlar].map(([y, eski]) => ({ yol: nfc(y), eski: nfc(eski), fark: degisenFarklar(kok, ana, [eski, y], 'R', '-M')[0]?.fark ?? '', ...(arkada(y) ? { tur: 'arka plan' } : {}) })),
    ...degisenFarklar(kok, ana, ham.izlenen.filter((y) => kaynakta(y) && !adlar.has(y))),
    ...degisenFarklar(kok, ana, ham.izlenen.filter((y) => arkada(y) && !adlar.has(y))).map((x) => ({ ...x, tur: 'arka plan' })),
  ];
  return degisiklikMetni(farklar, yeni, ana);
}

// Depoda kayıtlı ama burada incelenemeyen yollar: alt modüller (ayrı depo) ve seyrek checkout ile diske alınmamış dosyalar.
// Sessizce "incelendi" sanılmasın. (fikir: claude-security eksik çalışma ağacını bildirir, scripts/write_scan_meta.py)
function incelenemeyen(kok) {
  const altModul = [];
  const seyrek = [];
  for (const k of ayir(git(kok, ['ls-files', '-z', '-s', '-t']))) {
    const m = k.match(/^(\S) (\d{6}) [0-9a-f]+ \d\t([\s\S]+)$/);
    if (m?.[2] === '160000') altModul.push(m[3]);
    else if (m?.[1] === 'S') seyrek.push(m[3]);
  }
  return { altModul, seyrek };
}

// Geçmiş güvenlik düzeltmeleri: önce yalnız mesajlar okunur, sonra eşleşen en yeni 400 commit'in dosya adları (sayı bizim
// kararımız, kaynaksız). `dal`da ortak atadan geriye bakılır: dalın kendi commit'leri geçmiş değil, değişikliktir.
// Kök commit ve birleştirmeler sayılmaz. Geçmiş okunamazsa tur durmaz, liste boş kalır.
function gecmisDuzeltmeler(kok, ana, izinli) {
  const uc = ana ? gitDene(kok, ['merge-base', ana, 'HEAD']) : 'HEAD';
  if (!uc) return [];
  try {
    const ortak = ['--no-show-signature', '--no-color', '--encoding=UTF-8'];
    const eslesen = new Map();
    for (const k of ayir(git(kok, ['log', '-z', '--no-merges', '--min-parents=1', ...ortak, '--format=%H%x01%as%x01%s%x01%B', uc, '--']))) {
      const [commit, tarih, baslik, ...govde] = k.split('\x01');
      const puan = duzeltmeMi(baslik ?? '', govde.join(' '));
      if (puan) eslesen.set(commit, { commit, tarih, puan });
      if (eslesen.size === 400) break;
    }
    if (!eslesen.size) return [];
    const dosyalar = dosyalariAyir(git(kok, ['log', '--no-walk=unsorted', '-z', '--name-only', '--no-renames', '--no-relative', ...ortak,
      '--format=%x02%H', ...eslesen.keys(), '--']));
    return gecmisSec([...eslesen.values()].map((k) => ({ ...k, dosyalar: dosyalar.get(k.commit) ?? [] })), izinli);
  } catch (e) {
    if (e instanceof CikisHatasi) return [];
    throw e;
  }
}

// Kaynak dosyayı okur (önceki raporun izini aramak için): yalnız normal dosya, sembolik bağ izlenmez; okunamazsa null.
function kaynakOku(kok, yol) {
  let fd;
  try {
    if (!lstatSync(join(kok, yol)).isFile()) return null;
    fd = openSync(join(kok, yol), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    return readFileSync(fd, 'utf8');
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

// liste içinden süzgeçten geçenler (kaynak ya da arka plan), liste sırasıyla, tekrarsız, NFC.
function gecenler(liste, sonuc) {
  const gecen = new Set([...sonuc.kaynak, ...sonuc.arka_plan]);
  return [...new Set(liste.map(nfc))].filter((y) => gecen.has(y));
}

function incelenemeyenNotlari(altModul, seyrek, gizli) {
  const adlar = altModul.filter((y) => !gizliMi(y, gizli));
  return [
    ...(altModul.length ? [`alt modül incelenmedi (ayrı depo; kendi klasöründe ayrıca tara): ${adlar.join(', ') || altModul.length}`] : []),
    ...(seyrek.length ? [`${seyrek.length} dosya bu bilgisayarda yok (seyrek checkout), incelenmedi`] : []),
  ];
}

// Turun biçimi (fikir: claude-security jobs/scan-codebase.md, jobs/scan-changes.md, workflows/scan.js):
//   tek    = tek inceleyici (`hafif`; en çok 5 dosyalık klasör; yalnız arka plan dosyası olan kapsam)
//   grup   = `dal derin`: değişen dosyalar 25'erlik gruplara bölünür + değişiklikten dışarı bakan bir inceleyici; harita yok
//   harita = `tam`/klasör `derin`: harita ajanı parçalara böler + ikinci bakış
//   null   = incelenecek dosya yok
// Grup sayısının üst sınırı CS'de 12, bizde 6 (az ajan; bizim kararımız, kaynaksız).
const GRUP_DOSYASI = 25;
const AZAMI_GRUP = 6;
const KUCUK_KLASOR = 5;
// Büyüklüğe, yalnız klasör adı yüzünden arka planda duran dosyalar da girer: ürün çıkarlarsa tek inceleyiciye yığılmasınlar (fikir:
// claude-security küçük kapsamı bütün dosyaları sayarak belirler, workflows/scan.js SMALL_SCOPE_FILES).
export function turBicimi({ kapsam, seviye, kaynak, arka_plan, silinen_kaynak, ada_gore_klasorler = [] }) {
  const silinenAsil = silinen_kaynak.filter((y) => !arkaPlanMi(y, kapsam) && !belgeMi(y)).length;
  if (kaynak.length + arka_plan.length + silinen_kaynak.length === 0) return null;
  const asil = kaynak.length + silinenAsil + (kapsam === 'dal' ? 0 : ada_gore_klasorler.reduce((t, x) => t + x.dosya_sayisi, 0));
  if (seviye === 'hafif' || asil === 0) return 'tek';
  if (kapsam === 'dal') return 'grup';
  return kapsam !== 'tam' && asil <= KUCUK_KLASOR ? 'tek' : 'harita';
}
export function degisiklikGruplari({ kaynak, arka_plan, silinen_kaynak }) {
  const hepsi = [...kaynak.map((y) => [y, 'dosyalar']), ...arka_plan.map((y) => [y, 'arka_plan']), ...silinen_kaynak.map((y) => [y, 'silinen'])]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const k = Math.min(AZAMI_GRUP, Math.ceil(hepsi.length / GRUP_DOSYASI));
  const boy = Math.ceil(hepsi.length / k);
  return Array.from({ length: k }, (_, i) => {
    const grup = { ad: `değişiklik ${i + 1}/${k}`, tanim: '-', dosyalar: [], arka_plan: [], silinen: [], durum: 'bekliyor' };
    for (const [y, tur] of hepsi.slice(i * boy, (i + 1) * boy)) grup[tur].push(y);
    return grup;
  });
}

function baslat(kok, { kapsam, seviye, anaDal, dalKlasoru = null }, simdi = new Date()) {
  if (kapsam !== 'dal' && kapsam !== 'tam') klasorDenetle(kok, kapsam);
  const profil = profilOku(kok);
  if (profil === null) dur(4, `profil yok (${PROFIL}); önce profil adımı`);
  const commit = commitAl(kok);
  if (!commit) dur(1, 'depoda commit yok; önce bir commit gerekir'); // (bizim kararımız, kaynaksız)
  const ana = kapsam === 'dal' ? anaDalBul(kok, anaDal) : null;
  if (dalKlasoru) dalKlasorunuDenetle(kok, dalKlasoru, ana);

  const kapsamDisi = kapsamDisiKalemleri(profil, kapsam);
  const desenler = { gizli: profilDesenleri(profil, 'Gizli dosyalar'), kapsamDisi: kapsamDisi.desenler, kapsam };
  const ham = hamListeler(kok, kapsam, ana, dalKlasoru);
  const { altModul, seyrek } = incelenemeyen(kok);
  const yokSay = new Set([...altModul, ...seyrek]);
  const buradaki = (y) => kapsam === 'dal' || kapsam === 'tam' || y.startsWith(`${kapsam}/`) || nfc(y).startsWith(`${kapsam}/`);
  ham.izlenen = ham.izlenen.filter((y) => !yokSay.has(y));
  ham.silinen = ham.silinen.filter((y) => !yokSay.has(y));
  const sonuc = suz([...ham.izlenen, ...ham.izlenmeyen], desenler);
  const yeni = gecenler(ham.izlenmeyen, sonuc);
  // Silinenler de süzülür (gizli/kapsam dışı/kaynak olmayan silinenin adı yazılmaz); sayıları dusulen'e katılmaz.
  const silinenSonuc = suz(ham.silinen, desenler);
  // Yeniden adlandırılan dosya silinmiş sayılmaz; iki yolu da aynı türden (kaynak ya da arka plan) değilse eşleştirilmez, eski ad yazılmaz.
  const ikisiDe = (alan) => {
    const [yeniler, eskiler] = [new Set(sonuc[alan]), new Set(silinenSonuc[alan])];
    return ([y, eski]) => yeniler.has(nfc(y)) && eskiler.has(nfc(eski));
  };
  const adlar = new Map(kapsam === 'dal' ? [...yenidenAdlandirilan(kok, ana)].filter((x) => ikisiDe('kaynak')(x) || ikisiDe('arka_plan')(x)) : []);
  const tasinmis = new Set([...adlar.values()].map(nfc));
  const silinen = gecenler(ham.silinen, silinenSonuc).filter((y) => !tasinmis.has(y));
  // Silinen test ve belge de verilir: kalkan bir güvenlik testi, kalkan denetimin izidir (fikir: claude-security değişen her dosyayı
  // türüne bakmadan gruplara koyar, silineni farktan okutur, workflows/scan.js).
  const silinenKaynak = kapsam === 'dal' ? silinen : [];

  const raporlar = join(kok, RAPORLAR);
  // Önceki rapor (Aşama 3; dal turunda yok, claude-security de yalnız kod tabanı taramasında yapar): aynı kapsamın son bitmiş
  // raporundaki bulgulardan kodu değişmemiş olanlar aday olarak taşınır. Yalnız bu turun kaynak + arka plan listesindeki
  // dosyalar okunur (gizli dosya o listede olamaz).
  let onceki = null;
  let tasinan = [];
  if (kapsam !== 'dal') {
    const bulunan = oncekiRaporBul(raporlar, kapsam);
    if (bulunan) {
      const izinli = new Set([...sonuc.kaynak, ...sonuc.arka_plan]);
      tasinan = tasinacaklar(bulunan.kayitlar, (y) => kaynakOku(kok, y), izinli)
        .filter((x) => typeof x.kayit.metin === 'string' && x.kayit.metin.trim());
      onceki = { rapor: bulunan.ad, toplam: bulunan.kayitlar.length, alinan: tasinan.length };
    }
  }
  mkdirSync(raporlar, { recursive: true });
  const agac = agacOzeti(kok, yeni, desenler.gizli);
  const ad = turKlasoruAc(raporlar, turAdi(simdi, kapsam));
  const klasor = `${RAPORLAR}/${ad}`;
  // İlk dosya: tur klasörü commit'e girmesin (CS gibi klasörün kendi .gitignore'u; silinirse yalnız o tur depoya girer).
  writeFileSync(join(raporlar, ad, '.gitignore'), '*\n', { flag: 'wx' });
  tasinan.forEach(({ kayit, satir }, i) => {
    writeFileSync(join(raporlar, ad, `onceki-${i + 1}.md`), `${guvensiz(konumuGuncelle(kayit.metin, kayit.dosya, satir)).trimEnd()}\n`, { flag: 'wx' });
  });

  // paket_klasorleri: npm audit yalnız kökte çalışır; kök dışındaki package.json klasörleri raporda "denetlenmedi" diye yazılır (M12).
  const dosyalar = {
    kaynak: sonuc.kaynak, arka_plan: sonuc.arka_plan, yeni, silinen,
    ada_gore_klasorler: adaGoreKlasorler(sonuc.arka_plan, kapsam), // ürün kodu mu, harita ajanı ya da inceleyici karar verir (`urun`)
    silinen_kaynak: silinenKaynak, // yalnız `dal`: silinen kaynak, test ve belge dosyaları; içerikleri degisiklik.md'de, inceleyiciye verilir
    dusulen: sonuc.dusulen, paket_klasorleri: paketKlasorleri(sonuc.kaynak),
    // Profildeki Kapsam dışı maddeleri (desen + neden) rapora yazılsın: yanlış bir dışlama görünür olsun (Gizli dosyalar yazılmaz).
    kapsam_disi_maddeleri: kapsamDisi.maddeler,
    gecmis_duzeltmeler: gecmisDuzeltmeler(kok, ana, new Set([...sonuc.kaynak, ...sonuc.arka_plan])),
    // git'te kayıtlı gizli adlı dosyalar: `dal`da da bütün depo (sızıntı hangi dalda olursa olsun sızıntıdır), klasör turunda yalnız o klasör.
    kayitli_gizli: kayitliGizliler(ayir(git(kok, ['--literal-pathspecs', 'ls-files', '-z', ...(kapsam === 'dal' || kapsam === 'tam' ? [] : ['--', kapsam])])), desenler.gizli),
  };
  const bicim = turBicimi({ kapsam, seviye, ...dosyalar });
  const parcalar = bicim === 'grup' ? degisiklikGruplari(dosyalar) : bicim === 'tek' ? [{ ad: 'tek', tanim: '-', durum: 'bekliyor' }] : [];
  const bicimNotlari = [
    ...(anaDal === 'HEAD^' ? ['yalnız son commit (ve varsa kaydedilmemiş değişiklikler) incelendi'] : []),
    ...(dalKlasoru ? [`değişikliğin yalnız ${dalKlasoru}/ klasöründeki kısmı incelendi`] : []),
    ...(bicim === 'tek' && seviye === 'derin' ? ['kapsam küçük: `derin` istendi, tek inceleyici yeterli görüldü'] : []),
    ...(bicim === 'tek' && seviye === 'hafif' ? ['hafif düzey: tek inceleyici'] : []),
    ...(bicim === 'grup' && dosyalar.kaynak.length + dosyalar.arka_plan.length + silinenKaynak.length > AZAMI_GRUP * GRUP_DOSYASI
      ? [`değişiklik çok büyük: ${AZAMI_GRUP} gruba bölündü, grup başına ${GRUP_DOSYASI} dosyadan fazla düştü; \`tam\` tur daha uygun olabilir`] : []),
  ];
  const durum = {
    tarih: tarihMetni(simdi),
    saat: `${iki(simdi.getHours())}:${iki(simdi.getMinutes())}`, // biçim SS:DD (bizim kararımız, kaynaksız)
    kapsam,
    seviye,
    bicim,
    ana_dal: ana,
    dal_klasoru: dalKlasoru, // `--klasor`: değişikliğin yalnız bu klasördeki kısmı
    commit,
    kaydedilmemis: git(kok, ['status', '--porcelain=v1', '-z', '--', '.', TUR_HARIC]) !== '',
    agac_ozeti: agac,
    harita: null,
    baglam_kisaltildi: false,
    parcalar,
    isler: [],
    onceki,
    adaylar: tasinan.map((x, i) => ({
      no: i + 1, bulan: x.kayit.liste ? ONCEKI_LISTE : 'önceki rapor', guven: adayGuveniOku(x.kayit.metin), dosya: `onceki-${i + 1}.md`, dogrulamalar: [], oy_sonucu: null, durum: 'bekliyor',
    })),
    liste: null,
    kok_nedenler: null,
    kapsam_notlari: [...bicimNotlari, ...incelenemeyenNotlari(altModul.filter(buradaki), seyrek.filter(buradaki), desenler.gizli)],
    rapor: null,
  };
  if (kapsam === 'dal') {
    writeFileSync(join(raporlar, ad, 'degisiklik.md'), degisiklikYaz(kok, ana, ham, sonuc, yeni, silinenKaynak, adlar));
  }
  writeFileSync(join(raporlar, ad, 'dosyalar.json'), `${JSON.stringify(dosyalar, null, 2)}\n`);
  writeFileSync(join(raporlar, ad, 'durum.json'), `${JSON.stringify(durum, null, 2)}\n`); // en son: tur başladı işareti
  return {
    klasor,
    kaynak_sayi: sonuc.kaynak.length,
    arka_plan_sayi: sonuc.arka_plan.length,
    yeni_sayi: yeni.length,
    silinen_sayi: silinen.length,
    silinen_kaynak_sayi: silinenKaynak.length,
    dusulen: sonuc.dusulen,
    onceki_sayi: tasinan.length,
    ana_dal: ana,
    bicim,
    parca_sayi: parcalar.length,
    kayitli_gizli_sayi: dosyalar.kayitli_gizli.length,
  };
}

// Kayıtlı turdan beri değişiklik var mı (F-9, M7: her kapsamda). Önce commit, sonra çalışma ağacı özeti.
// Gizli desenleri profilin şu anki hâlinden okunur; profil yoksa yalnız sabit gizli ad deseni. (bizim kararımız, kaynaksız)
export function denetle(kok, klasor) {
  let durum;
  let dosyalar;
  try {
    durum = JSON.parse(readFileSync(join(kok, klasor, 'durum.json'), 'utf8'));
    dosyalar = JSON.parse(readFileSync(join(kok, klasor, 'dosyalar.json'), 'utf8'));
  } catch {
    dur(1, 'durum.json ya da dosyalar.json okunamadı');
  }
  if (commitAl(kok) !== durum?.commit) return { ayni: false, neden: 'commit değişti' };
  const profil = profilOku(kok);
  const gizli = profil === null ? [] : profilDesenleri(profil, 'Gizli dosyalar');
  return agacOzeti(kok, dosyalar?.yeni, gizli) === durum.agac_ozeti
    ? { ayni: true, neden: null }
    : { ayni: false, neden: 'çalışma ağacı değişti' };
}

// Ajanın "ürün kodu" dediği klasör ve dosyaları arka plandan kaynağa alır: parça, okuma hesabı, liste ajanı ve rapor aynı listeyi
// kullansın. Klasör yalnız `ada_gore_klasorler`deki bir klasör ya da onun altı olabilir; içindeki `x.test.ts` gibi dosyalar kalır. Dosya tek
// tek verilirse arka plandaki her dosya geçebilir (ör. modele giden `prompts/sistem.md`, ürünün içe aktardığı `test_runner.py`).
// Aynı klasör ikinci kez verilirse bir şey değişmez.
function urun(kok, klasor, secilen) {
  const oku = (ad) => {
    const yol = join(kok, klasor, ad);
    try {
      if (!lstatSync(yol).isFile()) throw new Error();
      return [yol, JSON.parse(readFileSync(yol, 'utf8'))];
    } catch { return dur(1, `${ad} okunamadı`); }
  };
  const [dosyalarYolu, dosyalar] = oku('dosyalar.json');
  const [durumYolu, durum] = oku('durum.json');
  const icinde = (y, k) => y === k || y.startsWith(`${k}/`);
  const izinli = Array.isArray(dosyalar.ada_gore_klasorler) ? dosyalar.ada_gore_klasorler : [];
  const arkada = new Set([...dosyalar.arka_plan, ...dosyalar.kaynak]);
  // Bir ad yanlışsa ötekiler yine geçer; yanlış ad çıktıda söylenir.
  const gecerli = (s) => arkada.has(s) || izinli.some((x) => icinde(s, x.klasor));
  const gecersiz = secilen.filter((s) => !gecerli(s));
  if (gecersiz.length === secilen.length) dur(2, `arka plan listesinde böyle bir dosya ya da klasör yok: ${gecersiz.join(', ')}`);
  secilen = secilen.filter(gecerli);
  const tasinir = (y) => secilen.includes(y) || (adaGoreKlasor(y, durum.kapsam) !== null && secilen.some((s) => icinde(y, s)));
  const tasinan = dosyalar.arka_plan.filter(tasinir);
  if (tasinan.length) {
    dosyalar.kaynak = [...dosyalar.kaynak, ...tasinan];
    dosyalar.arka_plan = dosyalar.arka_plan.filter((y) => !tasinir(y));
    dosyalar.paket_klasorleri = paketKlasorleri(dosyalar.kaynak);
    for (const p of Array.isArray(durum.parcalar) ? durum.parcalar : []) {
      if (!Array.isArray(p?.dosyalar) || !Array.isArray(p.arka_plan)) continue;
      p.dosyalar.push(...p.arka_plan.filter(tasinir));
      p.arka_plan = p.arka_plan.filter((y) => !tasinir(y));
    }
    durum.kapsam_notlari = [...(durum.kapsam_notlari ?? []),
      `adı ya da türü yüzünden arka plandaydı, ama ürün kodu olduğu için incelendi: ${secilen.join(', ')} (${tasinan.length} dosya)`];
    writeFileSync(dosyalarYolu, `${JSON.stringify(dosyalar, null, 2)}\n`);
    writeFileSync(durumYolu, `${JSON.stringify(durum, null, 2)}\n`);
  }
  return { tasinan: tasinan.length, kaynak_sayi: dosyalar.kaynak.length, ...(gecersiz.length ? { gecersiz } : {}) };
}

// Rapor betiği çalışmış ve geriye iş kalmamış mı? rapor.md'nin varlığı yetmez: betik iş sürerken de çalışır (EKSİK, bakılmamış kök neden ya
// da anahtar); tur o arada kesildiyse `devam` onu bulmalıdır.
function raporuBitmis(klasor) {
  try {
    if (!lstatSync(join(klasor, 'rapor.md')).isFile()) return false;
    const b = JSON.parse(readFileSync(join(klasor, 'bulgular.json'), 'utf8'));
    return b?.tam === true && !(Array.isArray(b.bekleyen) && b.bekleyen.length);
  } catch { return false; }
}

// devam: raporlar/ altında durum.json'u okunan, `rapor` alanı boş ve raporu bitmemiş (raporuBitmis) en yeni tur klasörü (ad sırası = zaman sırası; sayılar
// sayı olarak: `-10` > `-2`), sonra denetle. Klasör olmayan, sembolik bağ ya da durum.json'u bozuk olan atlanır.
// Neden betik: raporlar klasörü .gitignore'lu, Glob'un onu gösterip göstermediği doğrulanmadı. (bizim kararımız, kaynaksız)
function devam(kok) {
  const ust = join(kok, RAPORLAR);
  let adlar = [];
  try { adlar = readdirSync(ust); } catch { /* raporlar klasörü yok */ }
  const sirala = new Intl.Collator('en', { numeric: true }).compare;
  for (const ad of adlar.sort(sirala).reverse()) {
    try { if (!lstatSync(join(ust, ad)).isDirectory()) continue; } catch { continue; }
    let durum;
    try { durum = JSON.parse(readFileSync(join(ust, ad, 'durum.json'), 'utf8')); } catch { continue; }
    if (!durum || typeof durum !== 'object' || durum.rapor) continue;
    if (raporuBitmis(join(ust, ad))) continue; // alan güncellenmemiş olsa da bitmiş
    const klasor = `${RAPORLAR}/${ad}`;
    return { klasor, ...denetle(kok, klasor) };
  }
  return { klasor: null, ayni: false, neden: 'bitmemiş tur yok' };
}

function cli() {
  try {
    const a = argumanlar(process.argv.slice(2));
    const kok = kokBul();
    const sonuc = a.komut === 'devam' ? devam(kok) : a.komut === 'urun' ? urun(kok, a.klasor, a.secilen) : a.komut === 'denetle' ? denetle(kok, a.klasor) : baslat(kok, a);
    process.stdout.write(`${JSON.stringify(sonuc)}\n`);
  } catch (e) {
    if (e instanceof CikisHatasi) {
      process.stderr.write(`${e.message}\n`);
      process.exit(e.kod);
    }
    // Beklenmeyen hata: yalnız hata kodu yazılır (mesajda yol olabilir).
    process.stderr.write(`baslat.mjs hata verdi (${e?.code ?? 'bilinmeyen'})\n`);
    process.exit(1);
  }
}

if (dogrudanMi(import.meta.url)) cli();
