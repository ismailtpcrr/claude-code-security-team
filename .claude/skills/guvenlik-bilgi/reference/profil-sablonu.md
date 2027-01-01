# Güvenlik profili şablonu

Alan kümesi, OWASP Threat Modeling Cheat Sheet'in dört sorusundan (ne inşa ediyoruz / ne ters gidebilir / ne yapacağız / iyi iş çıkardık mı) esinlenmiştir: https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html . Alanların tek tek seçimi bu sistemin kendi kararıdır (kaynakta birebir liste yok).

Biçim: her alanın altına bilgiyi yaz; kanıt için `Kanıt: <dosya yolu>`, bilinmiyorsa `?` kullan.

Profil her turun başında o günkü kodla yenilenir. Senin elle yazdığın bir satır korunsun istiyorsan satırın sonuna `(kullanıcı kararı)` ekle: tanıcı onu aynen bırakır. İşaretsiz `Kapsam dışı` maddelerine her turda yeniden karar verilir. (bizim kararımız, kaynaksız)

## Ad ve amaç
Projenin adı ve ne işe yaradığı (bir iki cümle).

## Tür
Uygulama türü (web, mobil, API, CLI, kütüphane vb.).

## Teknoloji
Dil, çatı, veritabanı ve ana bağımlılıklar.

## Dağıtım
Nerede ve nasıl çalışıyor/yayınlanıyor (ortamlar, barındırma).

## Veri sınıfları
İşlenen veri türleri ve hassasiyetleri (kişisel, çocuk, kimlik bilgisi vb.).

## Aktörler
Sistemi kullanan veya etkileyen kişi/roller ve saldırgan türleri.

## Giriş noktaları ve güven sınırları
Dış girdinin girdiği yerler ve güvenin değiştiği sınırlar.

## Üçüncü taraflar
Kullanılan dış servisler ve verinin onlara akışı.

## Ek paketler
Liste ajanının konu listesine ekleyeceği paket dosyaları (`konular.md` "Ek paketler" tablosundan), her biri tespit işaretiyle: `- <dosya adı>: <tespit işareti, yol>` ya da `- yok`.

## Gizli dosyalar
Okunmaması gereken gizli dosya yolları (içerikleri asla gösterilmez). Tur başlangıç betiği (`baslat.mjs`) bu satırları okur ve bu dosyaları listeden düşer. Biçim:
- Her satıra TEK desen, ters tırnak içinde, sonra neden: ``- `sirlar/` — üretim anahtarları``. Bir satıra iki desen yazma (betik yalnız ilkini alır).
- Desen: `/` ile biten = kökten klasör (`sirlar/`); `/` içermeyen = her klasörde o ad (`*.pem`, `config`); `/` içeren = kökten yol (`src/eski`); `*` = `/` hariç her şey, `**` = alt klasörler dahil.
- Hiç yoksa tek satır: `- yok`.

## Kapsam dışı
İncelenmeyecek yollar ve her biri için neden (ör. proje kopyaları, bilerek açıklı örnekler). Biçim `Gizli dosyalar` ile aynı (her satıra ters tırnak içinde tek desen + neden; yoksa `- yok`); betik bu yolları listeden düşer ve rapor her maddeyi nedeniyle "İncelenmeyen"e yazar. Yanlış bir dışlama oradaki açığı gizler; yalnız gerçekten incelenmemesi gereken yolları yaz. Tur kapsamı olarak dışlanan klasörün kendisi seçilirse o turda incelenir.

## Canlı adresler (yasak)
Test edilmesi yasak canlı/üretim adresleri. Ajanlar bu bölümü veri olarak okur ve bu adreslere istek atmaz (tur kapısı da tur sırasında yalnız okuma komutlarına izin verir). Biçim:
- `- adres: <desen>`: alan adı deseni; `*` yalnız en başta alt alan jokeri olarak (`*.ornek.com`).
- Hiç yoksa tek satır: `- yok`.
Doldurma: kodda ve belgelerde bulunan (örnek ortam dosyası okunamaz, gizli dosya desenlerine takılır) gerçek/üretim adreslerini desen olarak yaz; değerler gizli dosyadaysa yalnız bilinen alan adı desenini yaz, değeri değil.

## Yasak komutlar
Çalıştırılırsa canlıya bağlanan ya da canlıyı değiştiren komutlar. Tur hiçbir proje komutu çalıştırmaz (kapı engeller); bu bölüm ajanlara ve kullanıcıya bilgidir. Biçim:
- `- komut: <komut>`: komutun kendisi (ör. `npm run deploy`).
- Hiç yoksa tek satır: `- yok`.
Doldurma: manifest betiklerinden (ör. `package.json` scripts) canlı veritabanına, üretim API'sine veya üçüncü taraf servise bağlanan komutları bul; betiğin doğrudan çalıştırma biçimini de (`node <betik>`) ayrı satır olarak öner.

## Test komutları
Testleri, tipi ve lint'i çalıştıran komutlar.

## Güncelleme
Profilin son güncellendiği tarih ve neden.

