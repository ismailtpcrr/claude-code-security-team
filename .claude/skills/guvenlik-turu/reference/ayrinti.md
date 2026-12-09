# Güvenlik turu ayrıntıları

## İçindekiler
- Dosya yerleşimi
- durum.json
- gitleaks (adım 5c)
- Oy birleştirme

## Dosya yerleşimi
Hepsi `.claude/guvenlik/raporlar/` altında; `<tarih>` = YYYY-AA-GG, `<kapsam>` = `/` yerine `-`, yalnız harf/rakam/-.
- `<tarih>-<kapsam>-durum.json` (dal/tam aynı günde çakışmaz)
- `<tarih>-<kapsam>-calisma/harita.md` (harita ajanı çıktısı; yalnız `derin`)
- `<tarih>-<kapsam>-calisma/is-N.md` (inceleyici çıktısı), `aday-N.md` (tek aday, bulgu şablonu biçiminde), `dogrulama-N.md` (doğrulayıcı çıktısı)
- `<tarih>-<kapsam>-calisma/uyum.md` (uyum ajanı çıktısı; yalnız `tam` ve profilde `Uyum` varsa)
- `<tarih>-<kapsam>-calisma/gitleaks.json` (gitleaks çıktısı; yalnız kuruluysa)
- `<tarih>-<kapsam>.md` (rapor)
Her dosya yazılır yazılmaz `gizle.mjs`'ten geçer. Çalışma klasörü rapordan sonra kalabilir.

## durum.json
```json
{
  "tarih": "YYYY-AA-GG",
  "kapsam": "tam",
  "seviye": "hafif | derin",
  "harita": "<tarih>-<kapsam>-calisma/harita.md | null",
  "baglam_kisaltildi": false,
  "commit": "<git rev-parse HEAD çıktısı>",
  "calisma_agaci": "<yalnız dal: git status --porcelain çıktısı (içerik değil, yol satırları)>",
  "parcalar": [
    { "ad": "<klasör-1>", "tanim": "<tehdit notu | ->", "ek_paketler": ["<dosya adı>"], "durum": "bitti" },
    { "ad": "<klasör-2>", "tanim": "<tanım>", "durum": "bekliyor" }
  ],
  "isler": [
    { "no": 1, "parca": "<klasör-1>", "dosya": "<tarih>-<kapsam>-calisma/is-1.md", "durum": "bitti" }
  ],
  "adaylar": [
    { "no": 1, "dosya": "<tarih>-<kapsam>-calisma/aday-1.md", "dogrulamalar": ["<tarih>-<kapsam>-calisma/dogrulama-1.md"], "durum": "bekliyor" }
  ],
  "uyum": { "dosya": "<tarih>-<kapsam>-calisma/uyum.md", "durum": "bitti | atlandi | bekliyor" },
  "rapor": "<tarih>-<kapsam>.md"
}
```
`uyum`: `atlandi` = kısmi tur veya profilde `Uyum` yok; `devam` `bitti` olanı yeniden çalıştırmaz.
`harita`: `hafif` düzeyde `null`; `derin`de `devam` var olan haritayı yeniden kullanır. `baglam_kisaltildi`: 1d'de bağlam 30 dosyada kesildiyse `true`.
`devam`: dosya yoksa "devam edilecek tur yok"; `commit` ≠ `git rev-parse HEAD` ise "kod değişti, baştan başlat"; `dal` kapsamında `git status --porcelain` çıktısı `calisma_agaci`'ndan farklıysa da aynı; ikisinde de dur.

## gitleaks (adım 5c)
- Komut tam bu biçimde (kapı hook'u başka biçimi engeller): `gitleaks git --redact --ignore-gitleaks-allow --report-format json --report-path <raporlar altı yol>/gitleaks.json`. `--redact` sır değerini JSON'a yazmaz; yine de dosya `gizle.mjs`'ten geçer. `--ignore-gitleaks-allow` satır içi `gitleaks:allow` yorumlarını yok sayar (tur komutu depo `.gitleaks.toml`'unu okur; commit kancası ise gömülü varsayılan kurallarla ve depo yapılandırmasından bağımsız tarar). `gitleaks dir` yasak (çalışma ağacındaki izlenmeyen gizli dosyaları okur).
- JSON'daki her kayıttan yalnız `File`, `StartLine`, `RuleID`, `Commit` alınır (`Secret`/`Match` alanları rapora girmez). Bulgu başlığı `[gitleaks] <kural> <dosya>:<satır>`, önem varsayılan `önemli` (canlı anahtar türü ise `kritik`; yönetici karar verir). Çıkış kodu 1 = sızıntı var (hata değil); 0 = temiz; başka = "gitleaks başarısız" Kapsam'a.
- Komut bulunamazsa Kapsam'a "gitleaks kurulu değil, sır taraması yapılmadı" yazılır ve tur sürer. Sabit Kapsam satırları: gitleaks kullanıldı/kurulu değil; Semgrep kurulmadı (kod kalıbı incelemesini inceleyici ajan yapıyor); saldırı yüzeyi analizi yapılmadı (isteğe bağlı, eklenmedi).

## Oy birleştirme
- `kritik` ve `önemli` aday: 3 doğrulayıcı, mercekler `ulaşılabilirlik`, `mevcut koruma`, `etki` (her birine bir); `DOĞRU` ≥2 ise geçer. Son güven = `DOĞRU` diyenlerin en düşüğü. Önem = en az 2 `DOĞRU`nun desteklediği en yüksek önem (claude-security README kuralı; mercekler bizim kararımız).
- `küçük` aday: 1 doğrulayıcı, mercek yok; karar ve önem aynen.
- Rapora girme: `DOĞRU` ve son güven ≥ 8.
