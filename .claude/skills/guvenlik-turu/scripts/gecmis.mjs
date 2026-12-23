// Geçmiş güvenlik düzeltmeleri: mesajı güvenlik düzeltmesi gibi görünen commit'leri seçer (inceleyici o dosyalara daha
// dikkatli bakar). Yalnız içe alınır (baslat.mjs); saf işlevler: git çalıştırmaz.
// Fikir: claude-security geçmiş düzeltmeleri betikle ve geniş bir sözcük listesiyle bulur (scripts/lib/history.py).
// Kod ve liste kopyalanmadı: sözcükler bizim konu başlıklarımızdan (konular.md, OWASP/CWE adları) ve Türkçe karşılıklarından.

const AZAMI_COMMIT = 40; // tura verilen en çok commit ve commit başına dosya (bizim kararımız, kaynaksız)
const AZAMI_DOSYA = 5;

// Büyük/küçük ve ı/İ/i ayrımı kalkar: `GÜVENLİK`, `SIZINTI` ve `XSS INJECTION` aynı kurala uyar.
const duzlestir = (s) => String(s).normalize('NFC').replace(/[İı]/g, 'i').toLowerCase();
// Sözcük başı zorunlu (`urls` içindeki `rls`, `landscape` içindeki `scap` eşleşmez); sonuna ek gelebilir. `$` = sözcük burada biter.
const derle = (kokler) => new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${kokler.map((k) => (k.endsWith('$') ? `${k.slice(0, -1)}(?![\\p{L}\\p{N}])` : k)).join('|')})`, 'u',
);

// Kesin: mesajın tamamında aranır.
const KESIN = derle(['security', 'güvenlik', 'vuln', 'zafiyet', 'cve-\\d', 'ghsa-', 'cwe-\\d', 'xss', 'csrf', 'ssrf', 'xxe', 'idor$', 'redos$', 'rce$',
  '(?:sql|command|code|prompt|template) injection', 'enjeksiyon', 'exploit', '(?:path|directory) traversal', 'prototype pollution']);
// İpucu: tek başına kesin değildir, yalnız başlıkta aranır.
const IPUCU = derle(['açiğ', 'inject', 'traversal', 'zip.?slip', 'saniti[sz]', 'temizle(?:me|n) girdi', '(?:un)?escap(?:e|ed|ing)$', 'bypass', 'atlatma',
  'auth$', 'oauth', 'authenticat', 'authori[sz]', 'yetki', 'kimlik doğrula', 'permission', 'privilege', 'rls$', 'access control', 'credential', 'secret',
  'leak', 'sizinti', 'sizdir', 'hard.?coded', 'unsafe', 'untrusted', 'deseriali[sz]', 'overflow', 'out.of.bounds', 'use.after.free', 'crash', 'çökme',
  'dos$', 'denial of service', 'rate.?limit', 'race condition', 'open redirect', 'spoof', 'hijack', 'cors$', 'csp$', 'harden', 'sikilaştir', 'validat',
  'doğrulama ekle']);

// 2 = kesin, 1 = ipucu, 0 = değil.
export function duzeltmeMi(baslik, mesaj) {
  if (KESIN.test(duzlestir(mesaj)) || KESIN.test(duzlestir(baslik))) return 2;
  return IPUCU.test(duzlestir(baslik)) ? 1 : 0;
}

// `git log -z --name-only --format=%x02%H` çıktısı → Map(commit → dosyalar). Commit kimliği olmayan parça atılır.
export function dosyalariAyir(cikti) {
  const m = new Map();
  for (const parca of String(cikti).split('\x02')) {
    const [kimlik, ...adlar] = parca.split('\0');
    if (!/^[0-9a-f]{40,64}$/.test(kimlik)) continue;
    m.set(kimlik, adlar.map((a) => a.replace(/^\n/, '')).filter(Boolean));
  }
  return m;
}

// kayitlar: [{ commit, tarih, puan, dosyalar }] (yeniden eskiye). Yalnız turun listesindeki dosyalar kalır (gizli dosya adı
// sızmaz); dosyası kalmayan commit düşer; kesinler önce. Commit mesajı yazılmaz: inceleyici `git show` ile bakar.
export function gecmisSec(kayitlar, izinli) {
  return kayitlar
    .map((k) => ({ ...k, dosyalar: k.dosyalar.map((d) => d.normalize('NFC')).filter((d) => izinli.has(d)) }))
    .filter((k) => k.dosyalar.length)
    .sort((a, b) => b.puan - a.puan)
    .slice(0, AZAMI_COMMIT)
    .map((k) => ({ commit: k.commit.slice(0, 12), tarih: k.tarih, dosyalar: k.dosyalar.slice(0, AZAMI_DOSYA) }));
}
