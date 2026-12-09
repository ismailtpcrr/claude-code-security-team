// Güvenlik koruma hook'u (PreToolUse): gizli dosya erişimi, canlı veritabanı isteği
// ve sır içeren commit'leri engeller. Gizli dosya ve commit sırrı koruması her projede çalışır; canlı adres/yasak komut
// kuralları yalnız .claude/guvenlik/profil.md varsa (ondan) okunur.
//
// Canlı koruma profilden okunur (`## Canlı adresler (yasak)` altında `- adres: <desen>`, `## Yasak komutlar` altında
// `- komut: <komut>`, boşsa `- yok`; başka metin yok sayılır). Ayrıştırma hatası Bash'i engeller (fail-closed); profil
// okunamazsa da yalnız Bash engellenir (profil dosyası Edit/Write ile düzeltilebilir). Ağ/kod aracı listesi tek yerde:
// AG_KOD_ARACLARI (sınırı orada yazılı). Not metni yalnız komutun TAMAMI tek echo/printf ya da tek dosyaya tırnaklı
// heredoc iken komut sayılmaz (notMetniAyikla; yalnız gizli ad ve özyinelemeli arama denetimleri için).
//
// Bilinen sınırlar (kasıtlı kaçışlar): hook komut METNİNİ denetler, kabuğu çalıştırmaz. Bu yüzden
// tırnakla bölünmüş ad, joker, köşeli ayraç, $(printf …) ile kurulan ad, `sudo git commit` ve
// `bash -c "…"` ile sarılmış komutlar yakalanmayabilir. Hook kazayı önler; tek savunma değildir
// (asıl koruma: izin kuralları, sırların depoya girmemesi, ayrı kimlik bilgisi).
// Kalan metin tabanlı sınırlar: kabuk jokeriyle gizli dosya (`cat dir/.*`), arşiv/kopya komutları (`tar`, `cp -r`,
// `zip`), değişkenle kurulan yollar, ayrıştırılmayan sarmalayıcılar (`bash -c "…"`, `sh -c`, `eval`), `find -exec`
// içindeki komutun kendi bayrakları/hedefleri ve değeri AYRI uzun seçenekle verilen sarmalayıcılar (ör. `sudo --user x`)
// yakalanmayabilir.
// Özyinelemeli arama/okuma (grep/ug -r, rg, find -exec, find | xargs, git grep --no-index) hedef klasör ağacına dosya
// sisteminden bakılarak denetlenir (yalnız dosya ADLARI okunur, içerik açılmaz). cwd SIRAYLA izlenmez (alt kabuk, popd,
// boru hattı bilinemez): başlangıç cwd'si + komuttaki TÜM cd/pushd hedefleri (builtin/command cd dahil) taranır; kabuğun
// açacağı (joker, { }, $DEĞİŞKEN, ~kullanıcı) hedef ya da çözülemeyen cd/pushd/git -C varsa engellenir.
// Tırnaksız `$(...)` ve backtick içindeki komutlar ayrıştırılır; yalnız TIRNAK İÇİNDEKİ `"$(...)"` ve `bash -c "…"`
// gibi dize içindeki komutlar ayrıştırılmaz. Heredoc gövdesi komut gibi ayrıştırıldığından yanlış pozitif verebilir.
// Ek bilinen atlatmalar (son inceleme M4): betiği stdin'den vermek (`node < betik`, `cat betik | node`), `node -e "import(…)"`
// ile dinamik içe aktarma, `"$PWD/.."` gibi değişkenli yollar; canlı koruma tarafında `npx --yes supabase@sürüm db push`
// (sürüm eki komut adını değiştirir), değer alan npm seçenekleri (`npm --tag x run …`) ve iç içe `npx npm run …`.
// Grep aracının `path` alanı klasörse ağaç taranmaz (yalnız dosya yolu ve glob denetlenir; ripgrep'in .gitignore
// kurallarına güvenilir). Gizli ad denetimi harf duyarsızdır (macOS); joker (`.en?`) hâlâ yakalanmaz.
// Yanlış pozitifler (güvenli yön): `.env.local.example` Bash'te engellenir ama Read'de serbesttir; `jq .key`, heredoc ve not
// metni içinde geçen gizli adlar. M9: özyinelemeli aramada başlangıç cwd'si açık hedef verilse bile HER ZAMAN taranır;
// kökünde gizli dosya olan projede `grep -r x altklasor` de engellenir. Bu yön güvenlidir ve bilerek gevşetilmedi (Grep aracı
// kullanılabilir).
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Sır değeri kalıpları (redaksiyon betiği de bunu içe aktarır).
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
  // https://host:8080/a@b. gizle.mjs bu kalıbı aynen kullanır (tek kaynak). Kaynaksız, bizim kararımız.
  /(?<=\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]*:)(?![[$<{%*])\S+(?=@)/i,
  // Supabase gizli anahtarı: biçim "sb_secret_..." resmî belgede (supabase.com/docs/guides/api/api-keys,
  // "Secret keys: sb_secret_..."); sonekin karakter kümesi ve uzunluğu belgede yok, {16,} bizim kararımız, kaynaksız.
  /sb_secret_[A-Za-z0-9_-]{16,}/,
];

const ORNEK = /\.(example|sample|template|dist)$/i;

// Dosya adı (yol sonu) gizli dosya mı?
function gizliDosyaMi(yol) {
  const ad = basename(String(yol ?? ''));
  // Harf duyarsız (macOS/Windows dosya sistemi); `.env`, `.env.*` ve adı `.env` ile BİTENLER (prod.env, yerel.env).
  // Örnek ekli olanlar (.env.example, prod.env.sample ...) serbest.
  if (/^\.env(\..+)?$/i.test(ad) || /.\.env(\..+)?$/i.test(ad)) return !ORNEK.test(ad);
  return /\.(pem|key|p12|pfx|p8|jks|keystore)$/i.test(ad)
    || /^id_(rsa|dsa|ecdsa|ed25519)/i.test(ad) && !/\.pub$/i.test(ad)
    || /credentials[^/]*\.json$/i.test(ad)
    || /^service-account.*\.json$/i.test(ad);
}

// Komut metninde gizli dosya adı geçiyor mu?
function komutGizliMi(komut) {
  // ':' ayracı: git show HEAD:<yol> biçimi. '<' '>' (bitişik yönlendirme) ve kabuk ayraçları da önek sayılır.
  const env = /(^|[\s'"=/:<>(){};|&`])\.env(\.[\w-]+)?(?![\w-])/gi;
  for (const m of komut.matchAll(env)) {
    if (!ORNEK.test(m[0].replace(/^[\s'"=/:<>(){};|&`]/, ''))) return true;
  }
  // Adı `.env` ile biten dosyalar (prod.env, config/app.env, yerel.env). Kod gövdesi kalıpları (process.env.X,
  // import.meta.env.X, Deno.env, Bun.env) dosya adı değildir: yanlış pozitif olmasın diye atlanır.
  for (const m of komut.matchAll(/([\w-]+)\.env(\.[\w-]+)?(?![\w-])/gi)) {
    if (/^(process|meta|deno|bun)$/i.test(m[1])) continue;
    if (!ORNEK.test(`.env${m[2] ?? ''}`)) return true;
  }
  return /(^|[\s'"=/:<>(){};|&`])(id_(rsa|dsa|ecdsa|ed25519)(?![\w.-]*\.pub(?![\w-]))[\w.-]*|[\w.-]*credentials[\w.-]*\.json|service-account[\w.-]*\.json)(?![\w.-])/i.test(komut)
    || /\.(pem|key|p12|pfx|p8|jks|keystore)(?![\w-])/i.test(komut);
}

// Grep glob'u gizli dosyayı hedefliyor mu? Joker karakterleri '/' sayılır ki "**/*.<ad>" biçimi de yakalansın;
// "*env*", "{pem,key}" gibi jokerli adlar ayrıca denetlenir.
function globGizliMi(glob) {
  const norm = glob.replace(/[*?{},[\]]/g, '/');
  return komutGizliMi(norm)
    || /\*env(?!\w)|\benv\*/.test(glob)
    || /\{[^}]*\b(pem|key|p12|pfx|p8|jks|keystore)\b/i.test(glob);
}

// Genel kural (profilden bağımsız): yerel olmayan adrese psql bağlantısı.
function yerelOlmayanPsqlMi(komut) {
  return /\bpsql\b/.test(komut) && /postgres(ql)?:\/\/[^\s"']*@(?!localhost|127\.0\.0\.1)/.test(komut);
}

// --- Canlı koruma: adresler ve yasak komutlar profilden okunur (hook'ta projeye/yığına özel değer yok) ---
// Ağa çıkan / kod çalıştıran araçlar (TEK YER; sınır: yalnız komut ADI bu listedeyse sayılır, liste dışı bir araç
// ağa çıkıyorsa yakalanmaz, ör. `git clone/fetch`, `docker`, `open`). Not metni ayıklamasında da "çıktısı koda
// dönüşebilir" koruması bu listeyi kullanır (ör. `echo '…' | sh`).
const AG_KOD_ARACLARI = new Set([
  'curl', 'wget', 'http', 'https', 'httpie', 'xh', 'nc', 'ncat', 'netcat', 'telnet', 'ssh', 'scp', 'sftp', 'ftp', 'rsync', 'fetch',
  'psql', 'pg_dump', 'pg_dumpall', 'pg_restore', 'mysql', 'mongosh', 'redis-cli', 'supabase',
  'node', 'nodejs', 'deno', 'bun', 'npx', 'npm', 'pnpm', 'yarn', 'tsx', 'ts-node', 'python', 'python3', 'pip', 'pip3', 'ruby', 'perl', 'php', 'go', 'java',
  'bash', 'sh', 'zsh', 'dash', 'ksh', 'eval', 'source', 'xargs',
]);

const ADRES_ES = /^(\*\.)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
const PROFIL_ADRES_BASLIK = '## Canlı adresler (yasak)';
const PROFIL_KOMUT_BASLIK = '## Yasak komutlar';

// Profili ayrıştırır: yalnız iki başlığın altı okunur, gerisi yok sayılır. Biçim: `- adres: <desen>` / `- komut: <komut>` /
// `- yok`. Dönen: {adresler: [...], komutlar: [[token...]]} ya da {hata: sebep} (fail-closed).
export function profilAyristir(metin) {
  const sonuc = { adresler: [], komutlar: [] };
  const gorulen = new Set();
  const yok = new Set();
  let bolum = null;
  let kodBlogu = false;
  const satirlar = String(metin ?? '').split(/\r?\n/);
  for (let n = 0; n < satirlar.length; n++) {
    const satir = satirlar[n].replace(/\s+$/, '');
    const hata = (s) => ({ hata: `Güvenlik profili ayrıştırılamadı (satır ${n + 1}: ${s}); profili düzelt (Edit/Write ile).` });
    if (/^\s*```/.test(satir)) { kodBlogu = !kodBlogu; continue; } // kod bloğundaki '#' satırı başlık değildir
    if (!kodBlogu && /^#{1,6}\s/.test(satir)) {
      bolum = satir === PROFIL_ADRES_BASLIK ? 'adres' : satir === PROFIL_KOMUT_BASLIK ? 'komut' : null;
      if (bolum) {
        if (gorulen.has(bolum)) return hata('başlık birden çok kez');
        gorulen.add(bolum);
      }
      continue;
    }
    if (!bolum) {
      // tanınmayan başlık (yazım/seviye farkı) altındaki girdi sessizce yok sayılmasın
      if (/^\s*[-*+]\s*(adres|komut)\s*:/i.test(satir)) return hata('girdi, tanınan bir bölüm başlığının altında değil (başlık yazımı: tam olarak "## Canlı adresler (yasak)" / "## Yasak komutlar")');
      continue;
    }
    if (/^- yok$/.test(satir)) { yok.add(bolum); continue; }
    const gevsek = /^\s*[-*+]\s*(adres|komut)\s*:/i.exec(satir);
    if (!gevsek) continue; // açıklama / Kanıt satırı: dikkate alınmaz
    const tur = gevsek[1].toLowerCase();
    const siki = /^- (adres|komut): (\S.*)$/.exec(satir);
    if (!siki || siki[1] !== tur || tur !== bolum) return hata(`"- ${bolum}: <değer>" biçimi bu bölümde beklenir`);
    const deger = siki[2].trim();
    if (bolum === 'adres') {
      if (!ADRES_ES.test(deger)) return hata('adres deseni geçersiz (alan adı; `*.` yalnız başta alt alan jokeri)');
      sonuc.adresler.push(deger.toLowerCase());
    } else {
      if (/[`'"$\\*?;&|<>(){}]/.test(deger)) return hata('komutta tırnak/özel karakter olamaz');
      sonuc.komutlar.push(deger.split(/\s+/));
    }
  }
  for (const b of gorulen) {
    if (!yok.has(b) && !(b === 'adres' ? sonuc.adresler.length : sonuc.komutlar.length)) {
      return { hata: `Güvenlik profili ayrıştırılamadı: "${b === 'adres' ? PROFIL_ADRES_BASLIK : PROFIL_KOMUT_BASLIK}" bölümü anlaşılamadı (ne "- ${b}: <değer>" ne "- yok" var); profili düzelt (Edit/Write ile).` };
    }
  }
  for (const b of yok) {
    if (b === 'adres' ? sonuc.adresler.length : sonuc.komutlar.length) return { hata: 'Güvenlik profili ayrıştırılamadı: "- yok" ile girdi bir arada; profili düzelt (Edit/Write ile).' };
  }
  return sonuc;
}

function adresRegex(desen) {
  const joker = desen.startsWith('*.');
  const govde = (joker ? desen.slice(2) : desen).replace(/\./g, '\\.');
  return new RegExp((joker ? '(?:[a-z0-9-]+\\.)+' : '(?<![\\w-])') + govde + '(?![\\w-])', 'i');
}

// Komut zincirinin bir parçası ağ/kod aracı mı? (sarmalayıcılar ve ORTAM=deger atlanır)
function agAraciVarMi(parcalar) {
  return parcalar.some((p) => {
    const k = komutAdiVeArgs(p.tokenlar);
    if (!k) return false;
    if (AG_KOD_ARACLARI.has(k.ad)) return true;
    return k.ad === 'find' && k.args.some((a) => AG_KOD_ARACLARI.has(basename(a))); // find -exec curl …
  });
}

// Canlı denetimi (ham komut metni üzerinde; not ayıklamasından etkilenmez). Engel sebebi ya da null.
// Yasak komut "<kod çalıştırıcı> <betik yolu>" ise (ör. `node supabase/x.mjs`): komut parçasında bir kod çalıştırıcı varsa ve
// parçadaki herhangi bir (seçenek olmayan) token, cwd ve komuttaki TÜM cd/pushd hedeflerine (özyinelemeli aramadaki gibi küme)
// göre çözülünce profildeki betiğin proje köküne göre çözülmüş yoluna eşitse engellenir. Böylece `./x`, mutlak yol, `a/../x`,
// `cd dizin && node x`, `node -r m x`, `npx tsx x` aynı betik sayılır. Dönen: ihlal edilen profil komutu ya da null.
const betikYoluMu = (t) => t.includes('/') || /\.(mjs|cjs|js|ts|mts|cts)$/.test(t);
function betikYasagi(parcalar, profil, { kok, cwd }) {
  const betikler = [];
  for (const y of profil.komutlar) {
    if (!AG_KOD_ARACLARI.has(basename(y[0]))) continue;
    for (const t of y.slice(1)) if (!t.startsWith('-') && betikYoluMu(t)) betikler.push({ y, yol: resolve(kok, t) });
  }
  if (!betikler.length) return null;
  const tabanlar = [resolve(cwd)];
  for (const p of parcalar) {
    const k = komutAdiVeArgs(p.tokenlar);
    if (!k || (k.ad !== 'cd' && k.ad !== 'pushd')) continue;
    const hedef = k.args.find((a) => !a.startsWith('-'));
    if (hedef === undefined) { tabanlar.push(homedir()); continue; }
    if (p.belirsiz.has(hedef) || hedef === '-') continue;
    for (const b of [...tabanlar]) {
      const y = yolCoz(b, hedef);
      if (!tabanlar.includes(y)) tabanlar.push(y);
    }
  }
  for (const p of parcalar) {
    const k = komutAdiVeArgs(p.tokenlar);
    if (!k || !AG_KOD_ARACLARI.has(k.ad)) continue;
    for (const t of k.args) {
      if (t === '' || t.startsWith('-') || p.belirsiz.has(t)) continue;
      for (const b of tabanlar) {
        const yol = yolCoz(b, t);
        const es = betikler.find((x) => x.yol === yol);
        if (es) return es.y;
      }
    }
  }
  return null;
}

function canliSebep(komut, profil, baglam) {
  if (yerelOlmayanPsqlMi(komut)) return 'Canlı veritabanına istek engellendi; yerel adres kullan.';
  const parcalar = parcalaKomut(komut);
  if (profil.adresler.length && agAraciVarMi(parcalar)) {
    for (const a of profil.adresler) {
      if (adresRegex(a).test(komut)) return `Profilde yasak canlı adres (${a}) ağ/kod aracıyla birlikte geçiyor; yerel adres kullan.`;
    }
  }
  const yasaklar = profil.komutlar.map((y) => ({ y, adaylar: komutAdaylari(y.map((t, i) => (i === 0 ? basename(t) : t))) }));
  for (const p of parcalar) {
    const k = komutAdiVeArgs(p.tokenlar);
    if (!k) continue;
    const adaylar = komutAdaylari([k.ad, ...k.args]);
    for (const { y, adaylar: yAdaylar } of yasaklar) {
      if (yAdaylar.some((ya) => adaylar.some((a) => ya.length <= a.length && ya.every((t, i) => t === a[i])))) {
        return `Profilde yasak komut (${y.join(' ')}) canlıya bağlanır; çalıştırılmadı.`;
      }
    }
  }
  const betik = betikYasagi(parcalar, profil, baglam);
  if (betik) return `Profilde yasak komut (${betik.join(' ')}) canlıya bağlanır; çalıştırılmadı.`;
  return null;
}

// Paket yöneticisi komutlarının eş biçimleri (npm/yarn/pnpm birbirinin yerine sayılır): seçenekler atlanır, `run-script|rum|urn`
// -> `run`; `yarn X`/`pnpm X` hem `X` hem `run X` olarak denenir. Yönetici adı `pm` olur, böylece profildeki `npm run X`
// `yarn X`, `pnpm run X` biçimlerini de kapsar. Diğer komutlar olduğu gibi tek aday döner.
const PM_DEGERLI_SECENEK = new Set(['--prefix', '-C', '--workspace', '-w', '--cwd', '--dir', '--filter', '-F', '--loglevel', '--userconfig', '--cache', '--registry', '--config']);
const PM_RUN_TAKMA = new Set(['run', 'run-script', 'rum', 'urn']);
function komutAdaylari(tokenlar) {
  if (!['npm', 'yarn', 'pnpm'].includes(tokenlar[0])) return [tokenlar];
  const secenekAtla = (i) => {
    while (i < tokenlar.length && tokenlar[i].startsWith('-')) i += PM_DEGERLI_SECENEK.has(tokenlar[i]) ? 2 : 1;
    return i;
  };
  let i = secenekAtla(1);
  if (i >= tokenlar.length) return [['pm']];
  const alt = tokenlar[i];
  if (PM_RUN_TAKMA.has(alt)) {
    i = secenekAtla(i + 1);
    return [['pm', 'run', ...tokenlar.slice(i)]];
  }
  const kalan = tokenlar.slice(i);
  return tokenlar[0] === 'npm' ? [['pm', ...kalan]] : [['pm', ...kalan], ['pm', 'run', ...kalan]];
}

// --- Not metni ayıklama (dar): yalnız iki biçimde uygulanır, başka her durumda komut olduğu gibi denetlenir ---
//  (a) komutun TAMAMI tek bir `echo`/`printf` çağrısı: zincir, boru, alt kabuk, komut ikamesi (`$(`, ters tırnak, `$'`),
//      `#` yorumu, satır sonu yok; yönlendirme yalnız `>`/`>>` ile düz bir dosya adına. Tek tırnaklı argümanların içeriği çıkarılır.
//  (b) komutun TAMAMI tırnaklı heredoc'la tek dosyaya yazma: `cat [> dosya] <<'ETİKET' [> dosya]` + gövde + etiket satırı;
//      gövdede `$(` veya ters tırnak yoksa gövde çıkarılır.
// Yalnız komutGizliMi ve özyinelemeli arama denetimlerinden önce uygulanır. Sınır: yazılan not sonradan çalıştırılırsa
// (`printf 'x' > a.sh; sh a.sh`) görülmez; bu iki biçimin dışındaki karışık komutlarda not içindeki ad yanlış alarm verebilir.
const DOSYA_ADI = '[\\w./-]*[\\w.]';
const HEREDOC_ILK = new RegExp(`^cat(?:[ \\t]+>>?[ \\t]*${DOSYA_ADI})?[ \\t]*<<(-?)[ \\t]*(['"])(\\w+)\\2(?:[ \\t]*>>?[ \\t]*${DOSYA_ADI})?[ \\t]*\\n`);
function notMetniAyikla(komut) {
  const tam = komut.trim();
  const h = HEREDOC_ILK.exec(tam);
  if (h) {
    const govde = tam.slice(h[0].length);
    const satirlar = govde.split('\n');
    const sonSatir = satirlar.findIndex((s) => (h[1] ? s.replace(/^\t+/, '') : s) === h[3]);
    if (sonSatir < 0 || satirlar.slice(sonSatir + 1).some((s) => s.trim() !== '')) return komut;
    const metin = satirlar.slice(0, sonSatir).join('\n');
    if (metin.includes('$(') || metin.includes('`')) return komut;
    return h[0] + satirlar[sonSatir];
  }
  const ilk = /^(echo|printf)(?=[ \t]|$)/.exec(tam);
  if (!ilk) return komut;
  let cikti = ilk[0];
  let i = ilk[0].length;
  let yonlendirmeHedefi = false;
  while (i < tam.length) {
    const c = tam[i];
    if (c === "'") {
      const k = tam.indexOf("'", i + 1);
      if (k < 0 || yonlendirmeHedefi) return komut;
      const metin = tam.slice(i + 1, k);
      cikti += metin.includes('$(') || metin.includes('`') ? tam.slice(i, k + 1) : "''";
      i = k + 1;
    } else if (c === '"') {
      const k = tam.indexOf('"', i + 1);
      if (k < 0 || yonlendirmeHedefi) return komut;
      const metin = tam.slice(i, k + 1);
      if (/[$`\\]/.test(metin)) return komut;
      cikti += metin;
      i = k + 1;
    } else if (c === '>') {
      if (yonlendirmeHedefi) return komut;
      let j = i + 1;
      if (tam[j] === '>') j++;
      while (tam[j] === ' ' || tam[j] === '\t') j++;
      const hedef = new RegExp(`^${DOSYA_ADI}(?=[ \\t]|$)`).exec(tam.slice(j));
      if (!hedef) return komut;
      cikti += tam.slice(i, j) + hedef[0];
      i = j + hedef[0].length;
    } else if (/[;&|()`$<\\#\n\r]/.test(c)) {
      return komut;
    } else { cikti += c; i++; }
  }
  return cikti;
}

// Eklenen satırlarda sır ara; dosya adını döndür (değeri döndürme).
function farkTara(fark) {
  let dosya = '(dosya bilinmiyor)';
  for (const satir of String(fark).split('\n')) {
    if (satir.startsWith('+++ ')) {
      dosya = satir.slice(4).replace(/^b\//, '');
      if (gizliDosyaMi(dosya)) return { dosya, tur: 'gizli dosya' };
      continue;
    }
    if (!satir.startsWith('+')) continue;
    if (SIR_KALIPLARI.some((k) => k.test(satir))) return { dosya, tur: 'sır değeri' };
  }
  return null;
}

// Komuttaki git alt komutlarını (add, commit...) bulur; -C dir, -c k=v, --git-dir=x gibi seçenekleri atlar.
const DEGERLI_SECENEK = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path']);
function gitAltKomutlari(komut) {
  const sonuc = [];
  // parcalaKomut/komutAdiVeArgs: alt kabuk `( )`, `{ }`, sudo/env/time gibi sarmalayıcılar ve tırnaklı metin doğru ayrışır.
  for (const parca of parcalaKomut(komut)) {
    const k = komutAdiVeArgs(parca.tokenlar);
    if (!k || k.ad !== 'git') continue;
    const t = k.args;
    let i = 0;
    while (i < t.length && t[i].startsWith('-')) i += DEGERLI_SECENEK.has(t[i]) ? 2 : 1;
    if (t[i]) sonuc.push(t[i]);
  }
  return sonuc;
}

// --- Özyinelemeli arama: komut metni gizli ad içermese de hedef klasör ağacındaki gizli dosyayı bul ---
const TARAMA_SINIRI = 20000;

// Tırnak/kaçış farkında basit ayrıştırıcı: tırnaklar soyulur; tırnaksız && || ; | & \n ( ) ` parça ayracıdır.
// Yönlendirme (> < >> 2>&1) ve hedefi tokenlardan atılır. Kabuğun açacağı (tırnaksız * ? [, $ADI, ~kullanıcı) tokenlar
// `belirsiz` kümesine girer: gerçek yolu bilinemez.
function parcalaKomut(komut) {
  const parcalar = [];
  let tokenlar = [];
  let belirsiz = new Set();
  let t = '';
  let var_ = false;
  let tirnak = null;
  let bel = false;
  let atla = false; // yönlendirme hedefi atlanacak
  const tokenBitir = () => {
    if (var_) {
      if (atla) atla = false;
      else {
        tokenlar.push(t);
        if (bel) belirsiz.add(t);
      }
    }
    t = ''; var_ = false; bel = false;
  };
  const parcaBitir = (ayrac) => { tokenBitir(); atla = false; parcalar.push({ tokenlar, belirsiz, ayrac }); tokenlar = []; belirsiz = new Set(); };
  const expansionMi = (i) => /[A-Za-z_{(0-9@*#?!$]/.test(komut[i + 1] ?? '');
  for (let i = 0; i < komut.length; i++) {
    const c = komut[i];
    if (tirnak) {
      if (c === tirnak) tirnak = null;
      else if (c === '\\' && tirnak === '"' && i + 1 < komut.length) t += komut[++i];
      else {
        if (c === '$' && tirnak === '"' && expansionMi(i)) bel = true;
        t += c;
      }
      continue;
    }
    if (c === "'" || c === '"') { tirnak = c; var_ = true; continue; }
    if (c === '\\' && i + 1 < komut.length) { t += komut[++i]; var_ = true; continue; }
    if (c === '\n' || c === ';' || c === '(' || c === ')' || c === '`') { parcaBitir(c); continue; }
    if (/\s/.test(c)) { tokenBitir(); continue; }
    if (c === '>' || c === '<') {
      // 2>&1 gibi rakamlı önek ayrı token olmuşsa zararsız; hedef atlanır, '&' yönlendirmenin parçasıdır.
      tokenBitir();
      while (komut[i + 1] === '>' || komut[i + 1] === '<') i++;
      if (komut[i + 1] === '&') i++;
      atla = true;
      continue;
    }
    if (c === '&' || c === '|') {
      if (komut[i + 1] === c) { parcaBitir(c + c); i++; } else parcaBitir(c);
      continue;
    }
    if (c === '*' || c === '?' || c === '[' || c === '{') bel = true;
    if (c === '$' && expansionMi(i)) bel = true;
    if (c === '~' && !var_) bel = 'tilde';
    t += c;
    var_ = true;
  }
  parcaBitir('');
  // ~ ve ~/yol genişletilebilir; ~kullanıcı belirsiz.
  for (const p of parcalar) {
    for (const k of p.tokenlar) {
      if (p.belirsiz.has(k) && (k === '~' || k.startsWith('~/')) && !/[*?[]|\$[A-Za-z_{(0-9@*#?!$]/.test(k)) p.belirsiz.delete(k);
    }
  }
  return parcalar;
}

// Sarmalayıcı komutlar ve değer alan seçenekleri (seçenek değeri atlanır). arg: seçeneklerden sonra atlanacak konumsal sayısı.
const SARMALAYICI = {
  sudo: { deger: ['-u', '-g', '-h', '-p', '-C', '-D', '-R', '-T', '-r', '-t', '-U'], arg: 0 },
  env: { deger: ['-u', '-C', '-S'], arg: 0 },
  nice: { deger: ['-n'], arg: 0 },
  timeout: { deger: ['-k', '-s'], arg: 1 },
  ionice: { deger: ['-c', '-n', '-p', '-P', '-u'], arg: 0 },
  stdbuf: { deger: ['-i', '-o', '-e'], arg: 0 },
  caffeinate: { deger: ['-t', '-w'], arg: 0 },
  xargs: { deger: ['-n', '-I', '-P', '-L', '-s', '-E', '-d', '-a', '-l', '-i'], arg: 0 },
  time: { deger: ['-f', '-o'], arg: 0 },
  exec: { deger: ['-a'], arg: 0 },
  command: { deger: [], arg: 0 },
  nohup: { deger: [], arg: 0 },
  builtin: { deger: [], arg: 0 },
  setsid: { deger: [], arg: 0 },
};
// Komutun önüne gelebilen kabuk anahtar sözcükleri (komut adı sayılmaz).
const ANAHTAR_SOZCUK = new Set(['{', '}', '!', 'if', 'then', 'elif', 'else', 'do', 'while', 'until']);
// Dönen: { ad, args, sarmal: [sarmalayıcı adları] } ya da null.
function komutAdiVeArgs(tokenlar) {
  const sarmal = [];
  let i = 0;
  for (;;) {
    while (i < tokenlar.length && (/^\w+=/.test(tokenlar[i]) || ANAHTAR_SOZCUK.has(tokenlar[i]))) i++; // ORTAM=deger, kabuk anahtar sözcüğü
    const ad = i < tokenlar.length ? basename(tokenlar[i]) : null;
    const s = ad && Object.hasOwn(SARMALAYICI, ad) ? SARMALAYICI[ad] : null;
    if (!s) return ad ? { ad, args: tokenlar.slice(i + 1), sarmal } : null;
    sarmal.push(ad);
    i++;
    while (i < tokenlar.length && (tokenlar[i].startsWith('-') || (ad === 'env' && /^\w+=/.test(tokenlar[i])))) {
      i += s.deger.includes(tokenlar[i]) ? 2 : 1;
    }
    i += s.arg;
  }
}

// Seçenek kısaltması: GNU getopt_long gibi, en az `en` karakterlik önek tam adı belirtir.
const kisaltma = (a, tam, en) => a.length >= en && tam.startsWith(a);

// grep ailesi: özyinelemeli mi, bağları izliyor mu?
function grepOzyinelemeli(args) {
  let ozyin = false;
  let takip = false;
  const dizinDegeri = (v) => v.length >= 1 && 'recurse'.startsWith(v);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') break;
    if (a.startsWith('--')) {
      const [ad, ...kalan] = a.split('=');
      const deger = kalan.length ? kalan.join('=') : null;
      if (kisaltma(ad, '--dereference-recursive', 5) || ad === '--dereference') ozyin = takip = true;
      else if (kisaltma(ad, '--recursive', 3)) ozyin = true;
      else if (kisaltma(ad, '--directories', 5) && dizinDegeri(deger ?? args[i + 1] ?? '')) ozyin = true;
    } else if (/^-[A-Za-z0-9]*d$/.test(a) && dizinDegeri(args[i + 1] ?? '')) ozyin = true;
    else if (/^-[A-Za-z0-9]*d=?[a-z]+$/.test(a) && dizinDegeri(a.replace(/^-[A-Za-z0-9]*?d=?/, ''))) ozyin = true;
    else if (/^-[A-Za-z0-9]+$/.test(a)) {
      if (a.includes('R')) ozyin = takip = true;
      else if (a.includes('r')) ozyin = true;
    }
  }
  return ozyin ? { takip } : null;
}

// Parçanın özyinelemeli içerik araması/okuması olup olmadığına bakar; hedef klasör ağacı için
// {args, belirsiz, takip, taban, find} döner. `devam`: boru hattında bu parçadan sonra gelen parçalar.
function ozyinelemeliParca(parca, devam) {
  const k = komutAdiVeArgs(parca.tokenlar);
  if (!k) return null;
  const { ad, args, sarmal } = k;
  const cikti = (o) => ({ ...o, belirsiz: parca.belirsiz, xargs: sarmal.includes('xargs') });
  if (['grep', 'egrep', 'fgrep', 'rgrep', 'ug', 'ugrep'].includes(ad)) {
    const g = ad === 'rgrep' ? { takip: false } : grepOzyinelemeli(args);
    return g ? cikti({ args, takip: g.takip }) : null;
  }
  if (['rg', 'ag', 'ack'].includes(ad)) {
    const takip = args.some((a) => a === '--follow' || /^-[A-Za-z]*[Lf]/.test(a));
    return cikti({ args, takip });
  }
  if (ad === 'find') {
    // find | ... | xargs: aynı boru hattının sonraki halkalarından biri xargs ise.
    let xargs = false;
    let onceki = parca;
    for (const s of devam) {
      if (onceki.ayrac !== '|') break;
      const kk = komutAdiVeArgs(s.tokenlar);
      if (kk && (kk.ad === 'xargs' || kk.sarmal.includes('xargs'))) xargs = true;
      onceki = s;
    }
    const exec = args.some((a) => ['-exec', '-execdir', '-ok', '-okdir'].includes(a));
    if (!xargs && !exec) return null;
    let i = 0; // başlangıç klasörleri: baştaki -H/-L/-P/-D x/-O n seçeneklerinden sonra, ilk '-', '(' veya '!' öncesi
    let takip = false;
    for (; i < args.length; i++) {
      if (args[i] === '-L') takip = true;
      else if (args[i] === '-D') i++;
      else if (!/^-[HLPO]/.test(args[i])) break;
    }
    const basla = [];
    for (; i < args.length && !/^(-|\(|!)/.test(args[i]); i++) basla.push(args[i]);
    return cikti({ args: basla, takip: takip || args.includes('-follow'), find: true });
  }
  if (ad === 'git') {
    let taban = null;
    let i = 0;
    while (i < args.length && args[i].startsWith('-')) {
      if (args[i] === '-C' && args[i + 1] !== undefined) taban = args[i + 1];
      i += DEGERLI_SECENEK.has(args[i]) ? 2 : 1;
    }
    if (args[i] !== 'grep') return null;
    const rest = args.slice(i + 1);
    if (!rest.some((a) => ['--no-index', '--untracked', '--no-exclude-standard'].includes(a))) return null;
    return cikti({ args: rest, takip: false, taban });
  }
  return null;
}

function klasorMu(yol) {
  try { return statSync(yol).isDirectory(); } catch { return false; }
}

const yolCoz = (taban, a) => resolve(taban, a === '~' || a.startsWith('~/') ? join(homedir(), a.slice(1)) : a);

// Taranacak klasörler: taban (başlangıç cwd'si ve komuttaki cd/pushd hedefleri) HER ZAMAN (find'da başlangıç yolu verilmişse yalnız onlar, çünkü
// find'ın konumsal argümanları kesindir); ayrıca bayrak olmayan, var olan klasöre çözülen her token. Kabuğun açacağı
// ya da `~kullanıcı` gibi çözülemeyen yol benzeri token varsa null (denetlenemedi).
function hedefKlasorler(o, taban) {
  const adaylar = o.args.filter((a) => a !== '' && !a.startsWith('-'));
  if (adaylar.some((a) => o.belirsiz.has(a))) return null;
  const klasorler = adaylar.map((a) => yolCoz(taban, a)).filter(klasorMu);
  if (o.find && adaylar.length) return klasorler;
  return [taban, ...klasorler];
}

// Genişlik öncelikli ağaç taraması; yalnız adlar kontrol edilir. {gizli: ad} | {buyuk: true} | null
function agacTara(baslangiclar, takip, sinir) {
  const gorulen = new Set();
  const kuyruk = [];
  const ekle = (yol) => {
    let gercek;
    try { gercek = realpathSync(yol); } catch { return; }
    if (gorulen.has(gercek)) return;
    gorulen.add(gercek);
    kuyruk.push(yol);
  };
  for (const b of baslangiclar) ekle(b);
  let sayac = 0;
  for (let q = 0; q < kuyruk.length; q++) {
    const dizin = kuyruk[q];
    let girdiler;
    try { girdiler = readdirSync(dizin, { withFileTypes: true }); } catch { continue; } // okunamayan klasör: grep de okuyamaz
    for (const e of girdiler) {
      if (++sayac > sinir) return { buyuk: true };
      if (gizliDosyaMi(e.name)) return { gizli: e.name };
      const yol = join(dizin, e.name);
      if (e.isDirectory()) {
        if (e.name !== '.git') ekle(yol);
      } else if (e.isSymbolicLink() && takip) {
        let gercek;
        try { gercek = realpathSync(yol); } catch { continue; }
        if (gizliDosyaMi(gercek)) return { gizli: basename(gercek) };
        if (klasorMu(gercek) && basename(gercek) !== '.git') ekle(yol);
      }
    }
  }
  return null;
}

const DENETLENEMEDI = 'Özyinelemeli aramanın hedefi denetlenemedi (joker, değişken, ~kullanıcı, çözülemeyen cd); açık bir klasör yolu ver veya git grep kullan.';

// Komutta özyinelemeli arama varsa hedef ağaçta gizli dosya ara; engel sebebi ya da null.
// cwd sırayla takip edilmez (alt kabuk, popd, boru hattı bilinemez): taban kümesi = başlangıç cwd'si + komuttaki TÜM
// cd/pushd hedefleri (göreli olanlar kümedeki her tabana göre çözülür). Çözülemeyen cd/pushd hedefi engeller.
function ozyinelemeliGizliAra(komut, girdi, ortam) {
  const sinir = ortam.taramaSiniri ?? TARAMA_SINIRI;
  const parcalar = parcalaKomut(komut);
  const ozyin = parcalar.map((p, i) => ozyinelemeliParca(p, parcalar.slice(i + 1)));
  if (!ozyin.some(Boolean)) return null;
  const tabanlar = [resolve(girdi.cwd ?? ortam.kok ?? process.cwd())];
  let cdBelirsiz = false;
  for (const p of parcalar) {
    const k = komutAdiVeArgs(p.tokenlar);
    if (!k || (k.ad !== 'cd' && k.ad !== 'pushd')) continue;
    const hedef = k.args.find((a) => !a.startsWith('-'));
    if (hedef === undefined) { tabanlar.push(homedir()); continue; }
    if (p.belirsiz.has(hedef) || hedef === '-') { cdBelirsiz = true; continue; }
    const var_ = [...tabanlar].map((t) => yolCoz(t, hedef)).filter(klasorMu);
    if (!var_.length) cdBelirsiz = true;
    for (const y of var_) if (!tabanlar.includes(y)) tabanlar.push(y);
  }
  if (cdBelirsiz) return DENETLENEMEDI;
  for (const o of ozyin) {
    if (!o) continue;
    if (o.xargs || (o.taban && o.belirsiz.has(o.taban))) return DENETLENEMEDI;
    for (const kok of [...tabanlar]) {
      const taban = o.taban ? yolCoz(kok, o.taban) : kok;
      const hedefler = hedefKlasorler(o, taban);
      if (!hedefler) return DENETLENEMEDI;
      const sonuc = agacTara(hedefler, o.takip, sinir);
      if (sonuc?.buyuk) return 'Klasör çok büyük, denetlenemedi; daha dar bir klasör hedefle.';
      if (sonuc?.gizli) return `Klasörde gizli dosya var (${sonuc.gizli}); git grep kullan (yalnız izlenen dosyalar) veya alt klasörü hedefle.`;
    }
  }
  return null;
}

export function denetle(girdi, ortam) {
  const arac = girdi.tool_name;
  const gi = girdi.tool_input ?? {};
  const engelle = (sebep) => ({ engel: true, sebep });

  if (['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(arac)) {
    const yol = gi.file_path ?? gi.notebook_path;
    if (gizliDosyaMi(yol)) return engelle(`Gizli dosyaya erişim engellendi: ${basename(String(yol))}`);
  }
  if (arac === 'Grep') {
    for (const alan of [gi.path, gi.glob]) {
      if (alan && (gizliDosyaMi(alan) || globGizliMi(String(alan)))) return engelle(`Grep gizli dosyayı hedefleyemez: ${basename(String(alan))}`);
    }
  }
  if (arac === 'Bash') {
    const komut = String(gi.command ?? '');
    if (ortam.profilOkumaHatasi) return engelle('Güvenlik profili okunamadı; Bash engellendi. Profili düzelt (Edit/Write ile; o dosya engellenmez).');
    const profil = profilAyristir(ortam.profilMetni);
    if (profil.hata) return engelle(profil.hata);
    const denetlenecek = notMetniAyikla(komut); // yalnız gizli ad ve özyinelemeli arama denetimleri için
    if (komutGizliMi(denetlenecek)) return engelle('Komut gizli bir dosyaya (.env, anahtar vb.) dokunuyor.');
    const cwd = resolve(girdi.cwd ?? ortam.kok ?? process.cwd());
    const canli = canliSebep(komut, profil, { kok: resolve(ortam.kok ?? cwd), cwd });
    if (canli) return engelle(canli);
    const ozyinSebep = ozyinelemeliGizliAra(denetlenecek, girdi, ortam);
    if (ozyinSebep) return engelle(ozyinSebep);
    const altKomutlar = gitAltKomutlari(komut);
    if (altKomutlar.includes('commit')) {
      if (altKomutlar.includes('add')) return engelle('git add ve git commit tek komutta olamaz: önce git add, sonra ayrı komutta git commit çalıştır (sır taraması için).');
      // Yerleşik tarama HER durumda çalışır (staged + commit -a çalışma ağacı); gitleaks varsa EK katmandır:
      // ikisinden biri bulursa engellenir; gitleaks beklenmedik çıkış verirse de engellenir (fail-closed).
      for (const fark of [ortam.stagedFark, ortam.calismaFark]) {
        const bulgu = fark ? farkTara(fark()) : null;
        if (bulgu) return engelle(`Commit engellendi: ${bulgu.dosya} içinde ${bulgu.tur} var.`);
      }
      const g = ortam.gitleaksStaged ? ortam.gitleaksStaged() : { yok: true };
      if (g && !g.yok) {
        if (g.durum === 1) return engelle(`Commit engellendi (gitleaks): ${gitleaksOzet(g.cikti)}`);
        if (g.durum !== 0) return engelle('Commit engellendi: gitleaks taraması tamamlanamadı (güvenlik için engellendi).');
      }
    }
  }
  return { engel: false };
}

// gitleaks çıktısından yalnız dosya:satır (kural) çıkarır; sır değeri alınmaz (--redact zaten maskeler).
function gitleaksOzet(cikti) {
  try {
    const liste = JSON.parse(cikti).map((b) => `${String(b.File)}:${Number(b.StartLine)} (${String(b.RuleID)})`);
    if (liste.length) return [...new Set(liste)].slice(0, 10).join(', ');
  } catch { /* çözülemedi: genel mesaj */ }
  return 'sızıntı bulundu (ayrıntı okunamadı).';
}

// Staged içeriği gitleaks ile tarar. gitleaks kurulu değilse { yok: true } (yerleşik taramaya düşülür);
// başka çalıştırma hatası { hata: true }; aksi hâlde { durum, cikti }. calistir: testlerde sahte spawnSync.
// Depodaki .gitleaks.toml / .gitleaksignore / gitleaks:allow yorumları taramayı susturamasın diye: gömülü varsayılan
// kurallar geçici bir yapılandırma dosyasıyla (`useDefault`) zorlanır (--config, depo yapılandırmasından ve
// GITLEAKS_CONFIG ortam değişkenlerinden önceliklidir), yok sayma dosyası boş geçici klasöre yönlendirilir ve
// satır içi `gitleaks:allow` yok sayılır. gitleaks `.gitleaksignore` dosyasını kaynak (çalışma) klasöründe de aradığı
// için çalışma klasörü boş geçici klasördür; depo GIT_DIR/GIT_WORK_TREE ile gösterilir (cwd'deki depoyu görmez). Zaman aşımı: takılan gitleaks status:null verir → engel.
export function gitleaksStagedTara(kok, calistir = spawnSync) {
  const gecici = mkdtempSync(join(tmpdir(), 'gk-gitleaks-'));
  try {
    const yapilandirma = join(gecici, 'gitleaks.toml');
    writeFileSync(yapilandirma, '[extend]\nuseDefault = true\n');
    const r = calistir('gitleaks', ['git', '--staged', '--redact', '--no-banner', '--ignore-gitleaks-allow', '--timeout', '25',
      '--config', yapilandirma, '--gitleaks-ignore-path', gecici, '--report-format', 'json', '--report-path', '-'],
    { cwd: gecici, env: { ...process.env, GIT_DIR: join(kok, '.git'), GIT_WORK_TREE: kok }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 30000, stdio: ['ignore', 'pipe', 'ignore'] });
    if (r.error) return r.error.code === 'ENOENT' ? { yok: true } : { hata: true };
    return { durum: r.status, cikti: r.stdout ?? '' };
  } finally {
    rmSync(gecici, { recursive: true, force: true });
  }
}

// git stderr'i çıktıya sızmasın.
function gitFark(kok, args) {
  return execFileSync('git', args, { cwd: kok, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
}

// Profil okunamazsa (izin, klasör vb.) yalnız Bash engellenir; profili Edit/Write ile düzeltmek mümkün kalır.
function profilOku(yol) {
  if (!existsSync(yol)) return { profilMetni: '' };
  try { return { profilMetni: readFileSync(yol, 'utf8') }; } catch { return { profilMetni: '', profilOkumaHatasi: true }; }
}

function cli() {
  try {
    let veri = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (p) => { veri += p; });
    process.stdin.on('error', hata);
    process.stdin.on('end', () => {
      try {
        const girdi = JSON.parse(veri);
        const kok = process.env.CLAUDE_PROJECT_DIR || girdi.cwd || process.cwd();
        const profilYolu = join(kok, '.claude', 'guvenlik', 'profil.md');
        const ortam = {
          kok,
          profilVar: existsSync(profilYolu),
          ...profilOku(profilYolu), // her çağrıda taze (önbellek yok)
          stagedFark: () => gitFark(kok, ['diff', '--cached', '-U0']),
          calismaFark: () => gitFark(kok, ['diff', '-U0']),
          gitleaksStaged: () => gitleaksStagedTara(kok),
        };
        const sonuc = denetle(girdi, ortam);
        if (sonuc.engel) { process.stderr.write(sonuc.sebep + '\n'); process.exit(2); }
        process.exit(0);
      } catch {
        hata();
      }
    });
  } catch {
    hata();
  }
}
function hata() {
  process.stderr.write('guvenlik-koruma hata verdi, güvenlik için engellendi\n');
  process.exit(2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) cli();
