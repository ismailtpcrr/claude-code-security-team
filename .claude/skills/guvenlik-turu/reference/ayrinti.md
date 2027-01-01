# Güvenlik turu ayrıntıları

## İçindekiler
- Dosya yerleşimi
- durum.json
- gitleaks (adım 5b)
- Oy birleştirme

## Dosya yerleşimi
Her tur kendi klasöründe: `T` = `.claude/guvenlik/raporlar/<YYYY-AA-GG>-<SSDD>-<kapsam-adı>/` (`<kapsam-adı>`: Türkçe harfler düz harfe, `/` → `-`, yalnız harf/rakam/-; ad çakışırsa `-2`, `-3`). `T`'yi, `dosyalar.json`'u, `durum.json` iskeletini ve `T/.gitignore`'u (`*`) `baslat.mjs` yazar.
- `durum.json` (turun durumu; aşağıda)
- `dosyalar.json` (`baslat.mjs`: `kaynak`, `arka_plan`, `yeni`, `silinen`, `silinen_kaynak` (yalnız `dal`; incelenir), `dusulen` sayıları, `paket_klasorleri`, `kapsam_disi_maddeleri`, `gecmis_duzeltmeler`, `kayitli_gizli` (git'te kayıtlı gizli adlı dosyaların adları; açılmaz), `ada_gore_klasorler` (adı yüzünden arka planda olanlar; ürün çıkan klasör ve dosyayı `baslat.mjs urun` `kaynak`a geçirir))
- `degisiklik.md` (`baslat.mjs`; yalnız `dal`: dosya başına değişen satır aralıkları, silinen satırlar, silinen dosyaların eski içeriği, yeniden adlandırmalar)
- `tanici.md` (tanıcının `Notlar` bölümü; yönlendirmeye çalışan metinler rapora girsin diye)
- `harita.md` (harita ajanı çıktısı; yalnız `bicim: harita`)
- `kullanici-notu.md` (kullanıcının bu tur için yazdığı bilgi; yalnız yazdıysa)
- `is-N.md` (inceleyici çıktısı), `aday-N.md` (tek aday, bulgu şablonu biçiminde; `adaylar.mjs` yazar), `dogrulama-N-K.md` (N. adayın K. oyu, doğrulayıcı çıktısı)
- `liste.md` (liste ajanı çıktısı: konu tablosu + yeni adaylar)
- `gitleaks.json` (gitleaks çıktısı; yalnız kuruluysa)
- `anahtar-K.md` (6b: K. gitleaks kaydı için doğrulayıcı çıktısı; numarayı `rapor.mjs` verir), `anahtar-K-kod.md` (o kaydın işaretlediği satırlar; yalnız karar beklerken durur)
- `paket.md` (5. adım: `npm audit` özeti; `rapor.mjs` "Araç kayıtları"na koyar)
- `ozet.md`, `elle-kontrol.md` (yöneticinin iki metni; `rapor.mjs` rapora koyar)
- `onceki-K.md` (önceki rapordan taşınan aday; `baslat.mjs` yazar, yalnız `tam`/klasör)
- `rapor.md` (rapor; `rapor.mjs` yazar)
- `bulgular.json` (`{ tam, eksik_nedenleri, bekleyen, kayitlar }`: tarama tam mı, hangi iş bekliyor (`kok_nedenler`, `anahtarlar`, yazılmamış yönetici metni) ve rapora giren adayların kaydı, kod iziyle, listeden gelende `liste: true`; `tam: false` ise sonraki tur bu raporu "önceki rapor" saymaz; `rapor.mjs` yazar, sonraki turun `baslat.mjs`'i okur)
Sırlar turun sonunda `rapor.mjs` tarafından klasörün tamamında `gizle.mjs` kalıplarıyla temizlenir. Klasör rapordan sonra kalır; eski turlar birbirine karışmaz.

## durum.json
İçindeki dosya yolları `T`'ye göreli. `baslat.mjs` ilk hâlini yazar; sonra yönetici günceller.
```json
{
  "tarih": "YYYY-AA-GG",
  "saat": "SS:DD",
  "kapsam": "dal | tam | <klasör>",
  "seviye": "hafif | derin",
  "bicim": "tek | grup | harita | null",
  "ana_dal": "<yalnız dal; yoksa null>",
  "dal_klasoru": "<yalnız --klasor; yoksa null>",
  "commit": "<baslat.mjs: git rev-parse HEAD>",
  "kaydedilmemis": false,
  "agac_ozeti": "<baslat.mjs: çalışma ağacının sha256 özeti>",
  "harita": "harita.md | null",
  "baglam_kisaltildi": false,
  "parcalar": [
    { "ad": "<parça-1>", "tanim": "<tehdit notu | ->", "dosyalar": ["<yol>"], "arka_plan": ["<yalnız grup>"], "silinen": ["<yalnız grup>"], "durum": "bitti" }
  ],
  "isler": [
    { "no": 1, "parca": "<parça-1>", "dosya": "is-1.md", "durum": "bitti" }
  ],
  "adaylar": [
    { "no": 1, "bulan": "önceki rapor | önceki rapor (liste) | inceleyici | ikinci bakış | dışarı bakış | liste", "guven": "düşük | orta | yüksek", "liste_no": "<yalnız liste: K ya da [K, …]>", "dosya": "aday-1.md", "bildirilen": [{ "kaynak": "is-1", "konum": "<yol:satır>", "baslik": "…" }], "dogrulamalar": ["dogrulama-1-1.md"], "oy_sonucu": { "sonuc": "…", "karar": "…", "guven": "yüksek", "onem": "…", "oy": 2, "dogru": 2, "neden": "…" }, "durum": "bekliyor" }
  ],
  "liste": { "dosya": "liste.md", "durum": "bitti | donmedi | bekliyor" },
  "kok_nedenler": [{ "neden": "<tek cümle, dosya:satır>", "adaylar": [3, 14] }],
  "kapsam_notlari": ["<raporun Kapsam bölümüne girecek not>"],
  "rapor": "rapor.md | null"
}
```
`bicim`: turun biçimi, `baslat.mjs` seçer. `tek`: bir inceleyici (`hafif`, en çok 5 dosyalık klasör, yalnız arka plan dosyası). Küçük klasör hesabına adı yüzünden arka planda duran dosyalar (`ada_gore_klasorler`) da girer. `grup`: `dal derin`; 25 dosyalık gruplar, en çok 6 (claude-security'de 12; bizde az ajan için 6, bizim kararımız, kaynaksız) + `dışarı bakış`. `harita`: `tam`/klasör `derin`. `null`: incelenecek dosya yok.
`parcalar[].dosyalar`: parçanın son dosya listesi (harita birleştirmesinden sonra); `tek`te alan yok (= tüm `kaynak`); `grup`u `baslat.mjs` yazar. Kapsam betiği okur; `dal`da değişen arka plan dosyaları da okunmalıdır.
`adaylar`: `adaylar.mjs` yazar (elle ekleme, silme yok: klasörde durup burada yazmayan `is-N.md`, `aday-N.md` ya da `onceki-K.md` raporu EKSİK yapar). `guven`: adayı yazanın güveni; doğrulayıcı görmesin diye aday dosyasında durmaz (fikir: claude-security, `workflows/scan.js`). `bulan`: adayı bildiren ajan türleri, virgülle; yalnız `liste` ya da `önceki rapor (liste)` ise aday raporun "Ek liste kontrolü" bölümüne gider. `liste_bildirimleri` (varsa): listenin ana incelemenin adayıyla aynı satır için yazdığı; adayı değiştirmez, `bulan`a eklenmez. `bildirilen`: her bildirim ayrı kayıttır; rapor kaç ajanın bildirdiğini ve hiçbir adayın kaybolmadığını buradan denetler. Betik yeniden çalıştırılabilir: kayıtlı bildirim ikinci kez eklenmez, oyu alınmış adayın metni değişmez.
`oy_sonucu`: `oy-say.mjs` çıktısı, JSON nesnesi olarak aynen (metin değil); oy sayılmadıysa `null`. `devam` ve yönetici içindir: `rapor.mjs` oyları dosyalardan yeniden sayar, fark varsa dosyalar geçerlidir ve Kapsam'a yazılır.
`kaydedilmemis`: tur başında commit edilmemiş değişiklik var mıydı (raporun başındaki Commit satırı).
`onceki`: `baslat.mjs`; `{ "rapor": "<önceki tur klasörü>", "toplam": <bulgu>, "alinan": <taşınan> }` ya da `null` (önceki rapor yok ya da `dal`). Taşınanlar `adaylar`ın başında `onceki-K.md` ile durur. Bir bulgu, dosyası bu turun listesinde ve satırı üstteki ve alttaki 3 komşu satırla birlikte (sha256 izi) dosyada tek bir yerde duruyorsa taşınır, satırı yeni yerine göre güncellenir. Kimlik bilgisi bulgusu (CWE-798, 259, 321) ve sır içeren satır taşınmaz (iz yazılmaz). Rapor "bu raporda olmayan bir bulgu düzelmiş sayılmaz" der (fikir: claude-security `scripts/lib/last_report.py`, `scripts/save_result.py`; izin biçimi ve kimlik kuralı bizim kararımız, kaynaksız).
`isler`: parça başına bir inceleyici; `bicim: harita`da ayrıca `"parca": "ikinci bakış"`, `bicim: grup`ta `"parca": "dışarı bakış"` (3b2; bu adlar `parcalar`da yoktur). Bu iş yoksa rapor EKSİK olur. `devam`da çıktısı kayıtlıysa yeniden çağrılmaz.
`liste`: 3c'deki liste ajanı; `devam` `bitti` olanı yeniden çağırmaz. Dönmemesi ya da eksik kalması taramayı EKSİK yapmaz. Adaylardaki `bulan` rapordaki `Bulan` satırına, `liste_no` konu tablosundaki `yeni-K` eşlemesine gider.
`kok_nedenler`: 4b; `null` = daha bakılmadı, `[]` = bakıldı, ortak neden yok. Listedeki ilk aday bulgunun kendisi, ötekiler onun yollarıdır. Rapora girmeyen aday numarası, kimlik bilgisi adayı ve tek üyeli grup betikte düşer. `bulgular.json` her adayı ayrı tutar (sonraki turda ayrı ayrı doğrulanır).
`harita`: yalnız `bicim: harita`da dolar (harita ajanı dönmediyse `null` kalır); `devam` var olan haritayı yeniden kullanır. `baglam_kisaltildi`: 1d'de bağlam 30 dosyada kesildiyse `true`.
`kapsam_notlari`: turda "Kapsam'a yaz" denen her not (dönmeyen ajan, bağlam kısaltıldı, kullanıcı notu, paket denetiminin yapılamaması, uygulanmayan adım, gizleme başarısız); rapor betiği yazar.
`devam`: `baslat.mjs devam` işi bitmemiş en yeni turu bulur (`rapor` alanı boş ve `bulgular.json` "tam, bekleyen iş yok" demiyor; `rapor.md`'nin varlığı yetmez, çünkü betik iş sürerken de çalışır), `commit` ve `agac_ozeti`ni yeniden hesaplar; farklıysa "kod değişti, baştan başlat" ve dur (her kapsamda).

## gitleaks (adım 5b)
- Komut tam bu biçimde (kapı kancası başka biçimi engeller): `gitleaks git --redact --ignore-gitleaks-allow --report-format json --report-path <raporlar altı yol>/gitleaks.json`. `--redact` sır değerini JSON'a yazmaz; yine de dosya `gizle.mjs`'ten geçer. `--ignore-gitleaks-allow` satır içi `gitleaks:allow` yorumlarını yok sayar (depoda `.gitleaks.toml` varsa komut onu okur). `gitleaks dir` yasak (çalışma ağacındaki izlenmeyen gizli dosyaları okur).
- JSON'daki her kayıttan yalnız `File`, `StartLine`, `EndLine`, `RuleID`, `Commit` alınır (`Secret`/`Match` alanları okunmaz). Kayıt başlığı `[gitleaks] <kural> <dosya>:<satır>`; raporda "Araç kayıtları" bölümündedir, bulgu sayısına girmez. Her kaydın gerçek olup olmadığına bir doğrulayıcı bakar (6b; en çok 10, ürün dosyaları önce): gerçek → `önemli`; değil → bulgu değil, Gözlemler'de tek satır; anlaşılamadı ya da bakılmadı → silinmez, "kesin değil" uyarısıyla `önemli` kalır; yolunda `test`, `e2e`, `spec`, `fixture`, `mock` ya da `snapshot` ayrı sözcük olarak geçen dosyada `küçük`. gitleaks geçmişe baktığı için `rapor.mjs` işaretlenen satırları o commit'ten okuyup çevresiyle `anahtar-K-kod.md`'ye yazar (tanınan sır biçimleri gizlenir; karar gelince dosya silinir); aynı satır birden çok commit'te geçiyorsa bir kez bakılır, aynı yerde eskiden başka bir değer durduysa ayrı bakılır. Gizli dosyadaki (`.env`, anahtar dosyası) ya da satırı okunamayan kayıt doğrulayıcıya gitmez, `bakılmadı` kalır. `DOĞRU` deyip dört sorudan birine `HAYIR` diyen karar anahtarı elemez, `anlaşılamadı` sayılır. `.env` ve kimlik JSON dosyaları her yerde `önemli`. Betik yazar (`rapor.mjs` `bakilacakAnahtarlar`, `anahtarKarari`; `dosya-listesi.mjs` `testDosyasiMi`); anahtarın canlı olup olmadığı denenmez (bizim kararımız, kaynaksız). Çıkış kodu 1 = sızıntı var (hata değil); 0 = temiz; başka = "gitleaks başarısız" Kapsam'a.
- Komut bulunamazsa Kapsam'a "gitleaks kurulu değil, sır taraması yapılmadı" yazılır ve tur sürer. Başka bir nedenle sonuç yoksa neden aynı biçimde Kapsam'a yazılır. Sabit Kapsam satırları: gitleaks kullanıldı/sonucu yok (rapor nedeni uydurmaz, notlara gönderir); Semgrep kurulmadı (kod kalıbı incelemesini inceleyici ajan yapıyor); saldırı yüzeyi analizi yapılmadı (isteğe bağlı, eklenmedi).

## Oy birleştirme
Oyları `scripts/oy-say.mjs` sayar (testli: `scripts/oy-say.testi.mjs`); yönetici sonucu değiştirmez. Fikir: claude-security oyları kodla sayar, 3 oylayıcı ve 2 oy çoğunluğuyla; ilk iki oy sonucu belirlerse üçüncüyü sormaz (`workflows/scan.js`). Kod kopyalanmadı.
- `kritik`, `ciddi` ve `önemli` aday: önce 2 oy (mercekler `ulaşılabilirlik`, `etki`). Olası bir üçüncü oy sonucu ya da önemi değiştirebiliyorsa (iki `DOĞRU` farklı önem verdiyse de) `3. oy gerekli`, üçüncü oy `mevcut koruma` merceğiyle; değiştiremiyorsa sorulmaz. Üç oyda `DOĞRU` ≥2 ise geçer; `DOĞRU` 2'den az ama `BELİRSİZ` ile birlikte en az 2 ise → `karar verilemedi` (elenmiş sayılmaz, Gözlemler'de ayrı başlık) ve `eksik: true`: `BELİRSİZ` yalnız okuması yasak bir depo dosyası kararı engellediğinde verilir, doğrulama tamamlanmamıştır; dosyanın yolu `Açılamayan dosya`da ya da `Gerekçe`de yoksa betik oyu `YANLIŞ ALARM` sayar (fikir: claude-security COULD_NOT_READ, `workflows/scan.js`). Mercek sırası claude-security'deki sırayı izler (REACHABILITY, IMPACT, DEFENSES); merceklerin Türkçe tanımı bizim kararımız.
- Geçen adayda son güven = adayı yazanın güveni; oybirliği yoksa `yüksek` `orta`ya iner. Doğrulayıcı güven vermez (fikir: claude-security, `workflows/scan.js` gradeConfirmed); önem = `DOĞRU` oylarının ortancası; iki oyda yüksek olanı (tavan yine adayın önemi).
- Önem tavanı: oylar önemi yalnız düşürür; sonuç önemi adayın (inceleyicinin verdiği) öneminin üstüne çıkmaz. Fikir: claude-security paneli önemi yalnız düşürür (`workflows/scan.js` flooredSeverity; README "can only lower").
- `küçük` aday: 1 oy, mercek yok; önem en çok `küçük` (tavan). Tek oy maliyet içindir (bizim kararımız, kaynaksız); tavan sayesinde yanlış bir yükseltme rapora giremez.
- `ÖNCEDEN VAR` (yalnız `dal`): açık gerçek ama değişikliğin getirdiği değil. `DOĞRU` sayılmaz; en az iki oy (ya da `küçük` adayda tek oy) böyleyse aday "Önceden var olanlar"a gider. `tam` ve klasör turunda betik bu oyu `DOĞRU` sayar, çünkü orada açığın yaşı önemsizdir (fikir: claude-security, `workflows/scan.js`; `tam` kuralı bizim kararımız, kaynaksız).
- Dört soru: `DOĞRU` ve `ÖNCEDEN VAR` oyunda dört sorudan (Var, Üründe, Ulaşılır, Kazanç) biri `HAYIR` ise betik o oyu `YANLIŞ ALARM` sayar (`cevrildi: "dört soru"`). Satır yoksa, soru eksikse ya da tek değer seçilmemişse oy OKUNAMADI sayılır: çıktıdaki `yeniden_sor` dosyayı söyler, doğrulayıcı yeniden çağrılır (SKILL.md kural 8). Fikir: claude-security bir "gerçek" kararını herhangi bir HAYIR cevabında kodla yanlış alarma çevirir (`workflows/scan.js`).
- Oy kaydı: çıktıdaki `oy` (sayılan oy) ve `dogru` (`DOĞRU` oy) sayıları rapordaki bulgunun `Doğrulama` satırına yazılır. Fikir: claude-security raporu her bulguda oy dökümünü gösterir (`scripts/lib/report.py`).
- Yeniden sorulduktan sonra da okunamayan oy, eksik oy (`küçük` dışındaki adayda 2'den az, alınmamış 3. oy) ya da okunamayan aday önemi → `Gözlemler`, `karar: "karar verilemedi"`, `eksik: true`; rapor taramayı EKSİK işaretler.
- Rapora girme: yalnız oylarla (yukarıdaki kurallar). Güven eşiği yoktur; son güven bulguda yazılır (fikir: claude-security, `workflows/scan.js`).
