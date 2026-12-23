# Güvenlik turu ayrıntıları

## İçindekiler
- Dosya yerleşimi
- durum.json
- gitleaks (adım 5b)
- Oy birleştirme

## Dosya yerleşimi
Her tur kendi klasöründe: `T` = `.claude/guvenlik/raporlar/<YYYY-AA-GG>-<SSDD>-<kapsam-adı>/` (`<kapsam-adı>`: Türkçe harfler düz harfe, `/` → `-`, yalnız harf/rakam/-; ad çakışırsa `-2`, `-3`). `T`'yi, `dosyalar.json`'u, `durum.json` iskeletini ve `T/.gitignore`'u (`*`) `baslat.mjs` yazar.
- `durum.json` (turun durumu; aşağıda)
- `dosyalar.json` (`baslat.mjs`: `kaynak`, `arka_plan`, `yeni`, `silinen`, `silinen_kaynak` (yalnız `dal`; incelenir), `dusulen` sayıları, `paket_klasorleri`, `kapsam_disi_maddeleri`, `gecmis_duzeltmeler`)
- `degisiklik.md` (`baslat.mjs`; yalnız `dal`: dosya başına değişen satır aralıkları, silinen satırlar, silinen dosyaların eski içeriği, yeniden adlandırmalar)
- `harita.md` (harita ajanı çıktısı; yalnız `derin`)
- `is-N.md` (inceleyici çıktısı), `aday-N.md` (tek aday, bulgu şablonu biçiminde), `dogrulama-N-K.md` (N. adayın K. oyu, doğrulayıcı çıktısı)
- `liste.md` (liste ajanı çıktısı: konu tablosu + yeni adaylar)
- `gitleaks.json` (gitleaks çıktısı; yalnız kuruluysa)
- `anahtar-K.md` (6b: test dosyasındaki K. anahtar için doğrulayıcı çıktısı; numarayı `rapor.mjs` verir)
- `ozet.md`, `elle-kontrol.md` (yöneticinin iki metni; `rapor.mjs` rapora koyar)
- `onceki-K.md` (önceki rapordan taşınan aday; `baslat.mjs` yazar, yalnız `tam`/klasör)
- `rapor.md` (rapor; `rapor.mjs` yazar)
- `bulgular.json` (`{ tam, eksik_nedenleri, kayitlar }`: tarama tam mı ve rapora giren adayların kaydı, kod iziyle; `tam: false` ise sonraki tur bu raporu "önceki rapor" saymaz; `rapor.mjs` yazar, sonraki turun `baslat.mjs`'i okur)
Sırlar turun sonunda `rapor.mjs` tarafından klasörün tamamında `gizle.mjs` kalıplarıyla temizlenir. Klasör rapordan sonra kalır; eski turlar birbirine karışmaz.

## durum.json
İçindeki dosya yolları `T`'ye göreli. `baslat.mjs` ilk hâlini yazar; sonra yönetici günceller.
```json
{
  "tarih": "YYYY-AA-GG",
  "saat": "SS:DD",
  "kapsam": "dal | tam | <klasör>",
  "seviye": "hafif | derin",
  "ana_dal": "<yalnız dal; yoksa null>",
  "commit": "<baslat.mjs: git rev-parse HEAD>",
  "kaydedilmemis": false,
  "agac_ozeti": "<baslat.mjs: çalışma ağacının sha256 özeti>",
  "harita": "harita.md | null",
  "baglam_kisaltildi": false,
  "parcalar": [
    { "ad": "<parça-1>", "tanim": "<tehdit notu | ->", "dosyalar": ["<yol>"], "durum": "bitti" }
  ],
  "isler": [
    { "no": 1, "parca": "<parça-1>", "dosya": "is-1.md", "durum": "bitti" }
  ],
  "adaylar": [
    { "no": 1, "bulan": "önceki rapor | inceleyici | ikinci bakış | liste", "liste_no": "<yalnız liste: K>", "dosya": "aday-1.md", "dogrulamalar": ["dogrulama-1-1.md"], "oy_sonucu": { "sonuc": "…", "karar": "…", "guven": "yüksek", "onem": "…", "oy": 2, "dogru": 2, "neden": "…" }, "durum": "bekliyor" }
  ],
  "liste": { "dosya": "liste.md", "durum": "bitti | donmedi | bekliyor" },
  "kok_nedenler": [{ "neden": "<tek cümle, dosya:satır>", "adaylar": [3, 14] }],
  "kapsam_notlari": ["<raporun Kapsam bölümüne girecek not>"],
  "rapor": "rapor.md | null"
}
```
`parcalar[].dosyalar`: parçanın son dosya listesi (harita birleştirmesinden sonra); `hafif`de tek parça ve alan yok (= tüm `kaynak`). Kapsam betiği okur.
`oy_sonucu`: `oy-say.mjs` çıktısı, JSON nesnesi olarak aynen (metin değil); oy sayılmadıysa `null`. `devam` ve yönetici içindir: `rapor.mjs` oyları dosyalardan yeniden sayar, fark varsa dosyalar geçerlidir ve Kapsam'a yazılır.
`kaydedilmemis`: tur başında commit edilmemiş değişiklik var mıydı (raporun başındaki Commit satırı).
`onceki`: `baslat.mjs`; `{ "rapor": "<önceki tur klasörü>", "toplam": <bulgu>, "alinan": <taşınan> }` ya da `null` (önceki rapor yok ya da `dal`). Taşınanlar `adaylar`ın başında `onceki-K.md` ile durur. Bir bulgu, dosyası bu turun listesinde ve satırı alt/üst komşusuyla birlikte (sha256 izi) dosyada tek bir yerde duruyorsa taşınır, satırı yeni yerine göre güncellenir. Kimlik bilgisi bulgusu (CWE-798, 259, 321) ve sır içeren satır taşınmaz (iz yazılmaz). Rapor "bu raporda olmayan bir bulgu düzelmiş sayılmaz" der (fikir: claude-security `scripts/lib/last_report.py`, `scripts/save_result.py`; iz ve kimlik kuralı bizim kararımız, kaynaksız).
`isler`: parça başına bir inceleyici; `derin`de ayrıca `"parca": "ikinci bakış"` (3b2; bu ad `parcalar`da yoktur). `harita` dolu olup bu iş yoksa rapor EKSİK olur. `devam`da çıktısı kayıtlıysa yeniden çağrılmaz.
`liste`: 3c'deki liste ajanı; `devam` `bitti` olanı yeniden çağırmaz. Adaylardaki `bulan` rapordaki `Bulan` satırına, `liste_no` konu tablosundaki `yeni-K` eşlemesine gider.
`kok_nedenler`: 4b; `null` = daha bakılmadı, `[]` = bakıldı, ortak neden yok. Rapora girmeyen aday numarası ve tek üyeli grup betikte düşer.
`harita`: `hafif` düzeyde `null`; `derin`de `devam` var olan haritayı yeniden kullanır. `baglam_kisaltildi`: 1d'de bağlam 30 dosyada kesildiyse `true`.
`kapsam_notlari`: turda "Kapsam'a yaz" denen her not (dönmeyen inceleyici, bağlam kısaltıldı, paket denetimi özeti, uygulanmayan adım, gizleme başarısız); rapor betiği yazar.
`devam`: `baslat.mjs devam` raporu yazılmamış (`rapor` alanı boş ve `rapor.md` yok) en yeni turu bulur, `commit` ve `agac_ozeti`ni yeniden hesaplar; farklıysa "kod değişti, baştan başlat" ve dur (her kapsamda).

## gitleaks (adım 5b)
- Komut tam bu biçimde (kapı kancası başka biçimi engeller): `gitleaks git --redact --ignore-gitleaks-allow --report-format json --report-path <raporlar altı yol>/gitleaks.json`. `--redact` sır değerini JSON'a yazmaz; yine de dosya `gizle.mjs`'ten geçer. `--ignore-gitleaks-allow` satır içi `gitleaks:allow` yorumlarını yok sayar (depoda `.gitleaks.toml` varsa komut onu okur). `gitleaks dir` yasak (çalışma ağacındaki izlenmeyen gizli dosyaları okur).
- JSON'daki her kayıttan yalnız `File`, `StartLine`, `RuleID`, `Commit` alınır (`Secret`/`Match` alanları rapora girmez). Bulgu başlığı `[gitleaks] <kural> <dosya>:<satır>`, önem `önemli`; yolunda `test`, `e2e`, `spec`, `fixture`, `mock` ya da `snapshot` ayrı sözcük olarak geçen dosyada önem doğrulayıcının kararına bağlıdır (6b): gerçek → `önemli`; uydurma → bulgu değil, Gözlemler'de tek satır; anlaşılamadı ya da bakılmadı → `küçük` ve "gerçek hizmette kullanılıyorsa önemli say, yenile" notu. Doğrulayıcı yalnız bugün var olan ve gizli olmayan dosyaya bakar; yalnız git geçmişinde kalan anahtar `bakılmadı` olur. `DOĞRU` deyip dört sorudan birine `HAYIR` diyen karar anahtarı elemez, `anlaşılamadı` sayılır. `.env` ve kimlik JSON dosyaları her yerde `önemli`. Betik yazar (`dosya-listesi.mjs` `testDosyasiMi`, `rapor.mjs` `anahtarKarari`); anahtarın canlı olup olmadığı denenmez (bizim kararımız, kaynaksız). Çıkış kodu 1 = sızıntı var (hata değil); 0 = temiz; başka = "gitleaks başarısız" Kapsam'a.
- Komut bulunamazsa Kapsam'a "gitleaks kurulu değil, sır taraması yapılmadı" yazılır ve tur sürer. Başka bir nedenle sonuç yoksa neden aynı biçimde Kapsam'a yazılır. Sabit Kapsam satırları: gitleaks kullanıldı/sonucu yok (rapor nedeni uydurmaz, notlara gönderir); Semgrep kurulmadı (kod kalıbı incelemesini inceleyici ajan yapıyor); saldırı yüzeyi analizi yapılmadı (isteğe bağlı, eklenmedi).

## Oy birleştirme
Oyları `scripts/oy-say.mjs` sayar (testli: `scripts/oy-say.testi.mjs`); yönetici sonucu değiştirmez. Fikir: claude-security oyları kodla sayar, 3 oylayıcı ve 2 oy çoğunluğuyla; ilk iki oy sonucu belirlerse üçüncüyü sormaz (`workflows/scan.js`). Kod kopyalanmadı.
- `kritik` ve `önemli` aday: önce 2 oy (mercekler `ulaşılabilirlik`, `etki`). Olası bir üçüncü oy sonucu ya da önemi değiştirebiliyorsa (iki `DOĞRU` farklı önem verdiyse de) `3. oy gerekli`, üçüncü oy `mevcut koruma` merceğiyle; değiştiremiyorsa sorulmaz. Üç oyda `DOĞRU` ≥2 ise geçer; `DOĞRU` 2'den az ama `BELİRSİZ` ile birlikte en az 2 ise → `karar verilemedi` (elenmiş sayılmaz, Gözlemler'de ayrı başlık). Mercek sırası claude-security'deki sırayı izler (REACHABILITY, IMPACT, DEFENSES); merceklerin Türkçe tanımı bizim kararımız.
- Geçen adayda son güven = `DOĞRU` diyenlerin en düşüğü, bir oy karşı çıktıysa en çok `orta` (fikir: claude-security, `workflows/scan.js` gradeConfirmed); önem = `DOĞRU` oylarının ortancası; iki oyda yüksek olanı (tavan yine adayın önemi).
- Önem tavanı: oylar önemi yalnız düşürür; sonuç önemi adayın (inceleyicinin verdiği) öneminin üstüne çıkmaz. Fikir: claude-security paneli önemi yalnız düşürür (`workflows/scan.js` flooredSeverity; README "can only lower").
- `küçük` aday: 1 oy, mercek yok; karar ve güven aynen, önem en çok `küçük` (tavan). Tek oy maliyet içindir (bizim kararımız, kaynaksız); tavan sayesinde yanlış bir yükseltme rapora giremez.
- `ÖNCEDEN VAR` (yalnız `dal`): açık gerçek ama değişikliğin getirdiği değil. `DOĞRU` sayılmaz; en az iki oy (ya da `küçük` adayda tek oy) böyleyse aday "Önceden var olanlar"a gider. `tam` ve klasör turunda betik bu oyu `DOĞRU` sayar, çünkü orada açığın yaşı önemsizdir (fikir: claude-security, `workflows/scan.js`; `tam` kuralı bizim kararımız, kaynaksız).
- Dört soru: `DOĞRU` ve `ÖNCEDEN VAR` oyunda dört sorudan (Var, Üründe, Ulaşılır, Kazanç) biri `HAYIR` ise betik o oyu `YANLIŞ ALARM` sayar (`cevrildi: "dört soru"`). Satır yoksa, soru eksikse ya da tek değer seçilmemişse oy OKUNAMADI sayılır: çıktıdaki `yeniden_sor` dosyayı söyler, doğrulayıcı bir kez daha çağrılır. Fikir: claude-security bir "gerçek" kararını herhangi bir HAYIR cevabında kodla yanlış alarma çevirir (`workflows/scan.js`).
- Oy kaydı: çıktıdaki `oy` (sayılan oy) ve `dogru` (`DOĞRU` oy) sayıları rapordaki bulgunun `Doğrulama` satırına yazılır. Fikir: claude-security raporu her bulguda oy dökümünü gösterir (`scripts/lib/report.py`).
- Yeniden sorulduktan sonra da okunamayan oy, eksik oy (kritik/önemli adayda 2'den az, alınmamış 3. oy) ya da okunamayan aday önemi → `Gözlemler`, `karar: "karar verilemedi"`, `eksik: true`; rapor taramayı EKSİK işaretler.
- Rapora girme: yalnız oylarla (yukarıdaki kurallar). Güven eşiği yoktur; son güven bulguda yazılır (fikir: claude-security, `workflows/scan.js`).
