// Proje profilini (`.claude/guvenlik/profil.md`) okuyan ortak işlevler: desen → düzenli ifade, `## <bölüm>` maddeleri. Kancalar ve tur
// betikleri aynı kuralı kullansın diye buradadır. Saf işlevler: dosya okumaz, komut çalıştırmaz.
const nfc = (s) => String(s).normalize('NFC');

// Tek bir yol parçası içinde ya da tüm yolda glob → düzenli ifade kaynağı.
// `**/` = sıfır ya da daha çok klasör, `**` = `/` dahil her şey, `*` = `/` hariç her şey, `?` = `/` olmayan tek karakter.
// (`?`'in `/`'ye uymaması git ve kabuk glob'u gibidir; plan yalnız "tek karakter" diyor.)
export function globKaynagi(desen) {
  let k = '';
  for (let i = 0; i < desen.length;) {
    if (desen.startsWith('**/', i)) { k += '(?:.*/)?'; i += 3; continue; }
    if (desen.startsWith('**', i)) { k += '.*'; i += 2; continue; }
    const c = desen[i];
    if (c === '*') k += '[^/]*';
    else if (c === '?') k += '[^/]';
    else k += c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    i += c.length;
  }
  return k;
}

// Profil deseni → RegExp.
// - `/` ile biten desen klasör önekidir (kökten): `ornekler/` → `ornekler/...`, `ornekler` adlı dosyaya uymaz.
// - `/` içermeyen desen yolun herhangi bir parçasına (dosya ya da klasör adı) uyar: `config` → `src/config/x.ts`.
// - `/` içeren desen kökten tam yola ya da klasör önekine uyar: `src/legacy` → `src/legacy`, `src/legacy/a.ts`.
// Baştaki `./` ve `/` atılır (kök zaten başlangıç). Büyük/küçük harf ayrılır (git yolları gibi). (bizim kararımız, kaynaksız)
// Not: gitignore'da yalnız sonda `/` olan desen her düzeyde uyar; burada plan gereği kökten uyar.
export function desenRegex(desen) {
  let d = nfc(desen).trim().replace(/^(?:\.\/)+/, '').replace(/^\/+/, '');
  if (d.endsWith('/')) return new RegExp(`^${globKaynagi(d.replace(/\/+$/, ''))}/.*$`, 'u');
  if (!d.includes('/')) return new RegExp(`^(?:.*/)?${globKaynagi(d)}(?:/.*)?$`, 'u');
  return new RegExp(`^${globKaynagi(d)}(?:/.*)?$`, 'u');
}

// Aynı desen her yolda yeniden derlenmesin.
const onbellek = new Map();
export const derle = (desen) => {
  let r = onbellek.get(desen);
  if (!r) { r = desenRegex(desen); onbellek.set(desen, r); }
  return r;
};

// Atlanan değerler: `yok`, `?`, boş (sondaki nokta vb. yok sayılır).
const bosMu = (d) => ['', 'yok', '?'].includes(d.toLocaleLowerCase('tr').replace(/[.,;!]+$/, '').trim());

// Profilin `## <baslik>` bölümündeki `- ` satırlarından desenler. Satırda ters tırnaklı metin varsa ilki; yoksa ilk
// `:`, ` — ` ya da ` (` öncesi. `- Kanıt: …` satırları atlanır: profil şablonunda kanıt yolu biçimidir, desen değildir
// (yoksa kanıt dosyası kapsam dışı sayılırdı). (bizim kararımız, kaynaksız)
// Bölüm bir sonraki `#` ya da `##` başlığında biter; `###` alt başlıkları bölümün içindedir.
export function profilKalemleri(profilMetni, baslik) {
  const satirlar = nfc(profilMetni).split(/\r?\n/);
  const aranan = nfc(baslik).trim();
  const kalemler = [];
  let icinde = false;
  for (const satir of satirlar) {
    const bas = satir.match(/^(#{1,2})\s+(.*?)\s*$/);
    if (bas) { icinde = bas[1] === '##' && bas[2] === aranan; continue; }
    if (!icinde) continue;
    const madde = satir.match(/^\s*-\s+(.*)$/);
    if (!madde) continue;
    const metin = madde[1].trim();
    if (/^kan[ıiIİ]t\s*:/i.test(metin)) continue;
    const tirnak = metin.match(/`([^`]+)`/);
    let desen;
    if (tirnak) desen = tirnak[1];
    else {
      const kesik = [':', ' — ', ' ('].map((a) => metin.indexOf(a)).filter((i) => i >= 0);
      desen = kesik.length ? metin.slice(0, Math.min(...kesik)) : metin;
    }
    desen = desen.trim();
    if (!bosMu(desen)) kalemler.push({ metin, desen });
  }
  return kalemler;
}
export const profilDesenleri = (profilMetni, baslik) => profilKalemleri(profilMetni, baslik).map((k) => k.desen);
// Desenli maddelerin tam metni (neden dahil); rapor `Kapsam dışı` yollarını nedenleriyle yazar (fikir: claude-security raporu
// inceleme dışında bıraktığı alanları ve nedenini söyler, README "Coverage section").
export const profilMaddeleri = (profilMetni, baslik) => profilKalemleri(profilMetni, baslik).map((k) => k.metin);
