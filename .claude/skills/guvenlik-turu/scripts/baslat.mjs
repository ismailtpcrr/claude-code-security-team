// Tur başlangıç betiği: güvenlik turunun dosya listesini git'ten çıkarır ve süzer, saatli tur klasörünü açar,
// dosyalar.json ile durum.json iskeletini yazar; `denetle` kayıtlı turdan beri kodun değişip değişmediğine bakar.
// Kullanım (proje kökünden):
//   node .claude/skills/guvenlik-turu/scripts/baslat.mjs <dal|tam|klasör> <hafif|derin> [ana-dal]
//   node .claude/skills/guvenlik-turu/scripts/baslat.mjs denetle .claude/guvenlik/raporlar/<tur klasörü>
//   node .claude/skills/guvenlik-turu/scripts/baslat.mjs devam
// Çıktı (stdout, tek satır JSON): başlangıçta {klasor, kaynak_sayi, arka_plan_sayi, yeni_sayi, silinen_sayi, silinen_kaynak_sayi, dusulen, onceki_sayi};
// denetle'de {ayni, neden}; devam'da {klasor | null, ayni, neden} (en yeni bitmemiş tur + denetle).
// Yazdığı yer yalnız yeni tur klasörü (ilk dosyası kendi .gitignore'u; fikir: claude-security her rapor klasörüne `*`
// içeren .gitignore yazar, kullanıcı raporu depoda tutmak isterse o tek dosyayı siler; jobs/scan-codebase.md 4. adım).
// Çıkış kodu: 0 tamam, 1 işlem hatası, 2 kullanım hatası ya da proje kökünde değil, 3 ana dal bulunamadı, 4 profil yok.
// Fikir: claude-security başlangıç kaydını model değil betik yazar (scripts/write_scan_meta.py;
// skills/claude-security/jobs/scan-codebase.md:81) ve her taramayı zaman damgalı klasöre koyar (jobs/scan-codebase.md:151).
// Kod kopyalanmadı. Güvenlik: git yalnız execFileSync ile (kabuk yok), yol listeleri -z ile; gizli dosyaların içeriği
// okunmaz, adları hiçbir çıktıya yazılmaz (yalnız sayıları).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  readFileSync, readdirSync, writeFileSync, mkdirSync, lstatSync, realpathSync, readlinkSync, openSync, readSync, closeSync, constants,
} from 'node:fs';
import { join, posix, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { profilDesenleri, profilMaddeleri, suz, sistemMi, gizliMi, paketKlasorleri } from './dosya-listesi.mjs';
import { oncekiRaporBul, tasinacaklar, konumuGuncelle } from './onceki.mjs';
import { farkBol, degisiklikMetni } from './degisiklik.mjs';
import { duzeltmeMi, dosyalariAyir, gecmisSec } from './gecmis.mjs';

const RAPORLAR = '.claude/guvenlik/raporlar';
const PROFIL = '.claude/guvenlik/profil.md';
const KULLANIM = 'Kullanım: node .claude/skills/guvenlik-turu/scripts/baslat.mjs <dal|tam|klasör> <hafif|derin> [ana-dal]'
  + ' | denetle .claude/guvenlik/raporlar/<tur klasörü> | devam';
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

function argumanlar(argv) {
  if (argv[0] === 'devam') {
    if (argv.length !== 1) dur(2, KULLANIM);
    return { komut: 'devam' };
  }
  if (argv[0] === 'denetle') {
    if (argv.length !== 2) dur(2, KULLANIM);
    const klasor = goreliYol(argv[1]);
    const ad = klasor?.startsWith(`${RAPORLAR}/`) ? klasor.slice(RAPORLAR.length + 1) : '';
    if (!ad || ad.includes('/')) dur(2, `tur klasörü ${RAPORLAR}/<ad> biçiminde olmalı\n${KULLANIM}`);
    return { komut: 'denetle', klasor };
  }
  const [kapsamArg, seviye, anaArg, ...fazla] = argv;
  if (!kapsamArg || !['hafif', 'derin'].includes(seviye) || fazla.length > 0) dur(2, KULLANIM);
  if (kapsamArg !== 'dal' && anaArg !== undefined) dur(2, `ana dal yalnız dal kapsamında verilir\n${KULLANIM}`); // (bizim kararımız, kaynaksız)
  if (kapsamArg === 'dal' || kapsamArg === 'tam') {
    return { komut: 'baslat', kapsam: kapsamArg, seviye, anaDal: anaArg === undefined ? null : anaDalBicimi(anaArg) };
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
}

const profilOku = (kok) => {
  try { return readFileSync(join(kok, PROFIL), 'utf8'); } catch { return null; }
};

const commitAl = (kok) => gitDene(kok, ['rev-parse', '--verify', '-q', 'HEAD^{commit}']);
const commitVarMi = (kok, ad) => gitDene(kok, ['rev-parse', '--verify', '-q', `${ad}^{commit}`]) !== null;

// Ana dal: verilmişse o; yoksa origin/HEAD'in gösterdiği, sonra master, sonra main. Hiçbiri yoksa çıkış 3.
function anaDalBul(kok, verilen) {
  if (verilen) {
    if (!commitVarMi(kok, verilen)) dur(3, 'ana dal bulunamadı (verilen ad depoda yok)');
    return verilen;
  }
  const adaylar = [gitDene(kok, ['symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD']), 'master', 'main'];
  for (const a of adaylar) if (a && commitVarMi(kok, a)) return a;
  return dur(3, 'ana dal bulunamadı; ana dalı üçüncü argüman olarak ver');
}

// Kapsamın ham yol listeleri. izlenen: dal'da ana dalla ortak atadan bu yana değişen (silinen hariç) izlenen dosyalar,
// tam/klasörde izlenen dosyalar (çalışma ağacında silinenler hariç). izlenmeyen: .gitignore'da olmayan izlenmeyenler.
// --literal-pathspecs: klasör adındaki *, ?, [ ve : desen sayılmasın. --no-renames: yeniden adlandırma silinen + yeni olur,
// yapılandırmadan bağımsız. tam/klasörde çalışma ağacında silinen izlenen dosya da `silinen`e gider. (bizim kararımız, kaynaksız)
function hamListeler(kok, kapsam, ana) {
  const yolAyraci = kapsam === 'tam' || kapsam === 'dal' ? [] : ['--', kapsam];
  const lsFiles = (...a) => ayir(git(kok, ['--literal-pathspecs', 'ls-files', '-z', ...a, ...yolAyraci]));
  const izlenmeyen = lsFiles('--others', '--exclude-standard');
  if (kapsam === 'dal') {
    const fark = (suzgec) => ayir(git(kok, ['diff', '-z', '--name-only', '--no-renames', `--diff-filter=${suzgec}`, '--merge-base', ana, '--']));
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
    ...[...adlar].map(([y, eski]) => ({ yol: nfc(y), eski: nfc(eski), fark: degisenFarklar(kok, ana, [eski, y], 'R', '-M')[0]?.fark ?? '' })),
    ...degisenFarklar(kok, ana, ham.izlenen.filter((y) => kaynakta(y) && !adlar.has(y))),
    ...degisenFarklar(kok, ana, ham.izlenen.filter(arkada)).map((x) => ({ ...x, tur: 'arka plan' })),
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

function baslat(kok, { kapsam, seviye, anaDal }, simdi = new Date()) {
  if (kapsam !== 'dal' && kapsam !== 'tam') klasorDenetle(kok, kapsam);
  const profil = profilOku(kok);
  if (profil === null) dur(4, `profil yok (${PROFIL}); önce profil adımı`);
  const commit = commitAl(kok);
  if (!commit) dur(1, 'depoda commit yok; önce bir commit gerekir'); // (bizim kararımız, kaynaksız)
  const ana = kapsam === 'dal' ? anaDalBul(kok, anaDal) : null;

  const desenler = { gizli: profilDesenleri(profil, 'Gizli dosyalar'), kapsamDisi: profilDesenleri(profil, 'Kapsam dışı'), kapsam };
  const ham = hamListeler(kok, kapsam, ana);
  const { altModul, seyrek } = incelenemeyen(kok);
  const yokSay = new Set([...altModul, ...seyrek]);
  const buradaki = (y) => kapsam === 'dal' || kapsam === 'tam' || y.startsWith(`${kapsam}/`) || nfc(y).startsWith(`${kapsam}/`);
  ham.izlenen = ham.izlenen.filter((y) => !yokSay.has(y));
  ham.silinen = ham.silinen.filter((y) => !yokSay.has(y));
  const sonuc = suz([...ham.izlenen, ...ham.izlenmeyen], desenler);
  const yeni = gecenler(ham.izlenmeyen, sonuc);
  // Silinenler de süzülür (gizli/kapsam dışı/kaynak olmayan silinenin adı yazılmaz); sayıları dusulen'e katılmaz.
  const silinenSonuc = suz(ham.silinen, desenler);
  // Yeniden adlandırılan dosya silinmiş sayılmaz; eski ya da yeni yolu kaynak değilse (ör. gizli) eşleştirilmez, eski ad yazılmaz.
  const kaynakSilinen = new Set(silinenSonuc.kaynak);
  const yeniKaynak = new Set(sonuc.kaynak);
  const adlar = new Map(kapsam === 'dal'
    ? [...yenidenAdlandirilan(kok, ana)].filter(([y, eski]) => yeniKaynak.has(nfc(y)) && kaynakSilinen.has(nfc(eski))) : []);
  const tasinmis = new Set([...adlar.values()].map(nfc));
  const silinen = gecenler(ham.silinen, silinenSonuc).filter((y) => !tasinmis.has(y));
  const silinenKaynak = kapsam === 'dal' ? silinen.filter((y) => kaynakSilinen.has(y)) : [];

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
    writeFileSync(join(raporlar, ad, `onceki-${i + 1}.md`), `${konumuGuncelle(kayit.metin, kayit.dosya, satir).trimEnd()}\n`, { flag: 'wx' });
  });

  // paket_klasorleri: npm audit yalnız kökte çalışır; kök dışındaki package.json klasörleri raporda "denetlenmedi" diye yazılır (M12).
  const dosyalar = {
    kaynak: sonuc.kaynak, arka_plan: sonuc.arka_plan, yeni, silinen,
    silinen_kaynak: silinenKaynak, // yalnız `dal`: silinen kaynak dosyalar; içerikleri degisiklik.md'de, inceleyiciye verilir
    dusulen: sonuc.dusulen, paket_klasorleri: paketKlasorleri(sonuc.kaynak),
    // Profildeki Kapsam dışı maddeleri (desen + neden) rapora yazılsın: yanlış bir dışlama görünür olsun (Gizli dosyalar yazılmaz).
    kapsam_disi_maddeleri: profilMaddeleri(profil, 'Kapsam dışı'),
    gecmis_duzeltmeler: gecmisDuzeltmeler(kok, ana, new Set([...sonuc.kaynak, ...sonuc.arka_plan])),
  };
  const durum = {
    tarih: tarihMetni(simdi),
    saat: `${iki(simdi.getHours())}:${iki(simdi.getMinutes())}`, // biçim SS:DD (bizim kararımız, kaynaksız)
    kapsam,
    seviye,
    ana_dal: ana,
    commit,
    kaydedilmemis: git(kok, ['status', '--porcelain=v1', '-z', '--', '.', TUR_HARIC]) !== '',
    agac_ozeti: agac,
    harita: null,
    baglam_kisaltildi: false,
    parcalar: [],
    isler: [],
    onceki,
    adaylar: tasinan.map((x, i) => ({
      no: i + 1, bulan: 'önceki rapor', dosya: `onceki-${i + 1}.md`, dogrulamalar: [], oy_sonucu: null, durum: 'bekliyor',
    })),
    liste: null,
    kok_nedenler: null,
    kapsam_notlari: incelenemeyenNotlari(altModul.filter(buradaki), seyrek.filter(buradaki), desenler.gizli),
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

// devam: raporlar/ altında durum.json'u okunan, `rapor` alanı boş ve rapor.md'si olmayan en yeni tur klasörü (ad sırası = zaman sırası; sayılar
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
    try { lstatSync(join(ust, ad, 'rapor.md')); continue; } catch { /* rapor yok: bitmemiş */ } // alan güncellenmemiş olsa da bitmiş
    const klasor = `${RAPORLAR}/${ad}`;
    return { klasor, ...denetle(kok, klasor) };
  }
  return { klasor: null, ayni: false, neden: 'bitmemiş tur yok' };
}

function cli() {
  try {
    const a = argumanlar(process.argv.slice(2));
    const kok = kokBul();
    const sonuc = a.komut === 'devam' ? devam(kok) : a.komut === 'denetle' ? denetle(kok, a.klasor) : baslat(kok, a);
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) cli();
