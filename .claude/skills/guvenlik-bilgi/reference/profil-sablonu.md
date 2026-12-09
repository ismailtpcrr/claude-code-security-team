# Güvenlik profili şablonu

Alan kümesi, OWASP Threat Modeling Cheat Sheet'in dört sorusundan (ne inşa ediyoruz / ne ters gidebilir / ne yapacağız / iyi iş çıkardık mı) esinlenmiştir: https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html . Alanların tek tek seçimi bu sistemin kendi kararıdır (kaynakta birebir liste yok).

Biçim: her alanın altına bilgiyi yaz; kanıt için `Kanıt: <dosya yolu>`, bilinmiyorsa `?` kullan.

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

## Uyum
Uyulması gereken yasa ve standartlar (ör. KVKK, GDPR, COPPA).

## Ek paketler
Konu listesine eklenecek paket dosyaları (`konular.md` "Ek paketler" tablosundan), her biri tespit işaretiyle: `- <dosya adı>: <tespit işareti, yol>` ya da `- yok`.

## Gizli dosyalar
Okunmaması gereken gizli dosya yolları (içerikleri asla gösterilmez).

## Kapsam dışı
İncelenmeyecek yollar ve her biri için neden (ör. proje kopyaları, bilerek açıklı örnekler).

## Canlı adresler (yasak)
Test edilmesi yasak canlı/üretim adresleri. Koruma hook'u bu bölümü makine olarak okur; yalnız şu biçimdeki satırlar sayılır (başka metin, ör. açıklama ve `Kanıt:`, yok sayılır):
- `- adres: <desen>`: alan adı deseni; `*` yalnız en başta alt alan jokeri olarak (`*.ornek.com`). Bu adres, ağa çıkan/kod çalıştıran bir araçla (curl, node, psql vb.) aynı komutta geçerse komut engellenir.
- Hiç yoksa tek satır: `- yok`.
Doldurma: kodda, örnek ortam dosyasında ve belgelerde bulunan gerçek/üretim adreslerini desen olarak yaz; değerler gizli dosyadaysa yalnız bilinen alan adı desenini yaz, değeri değil.

## Yasak komutlar
Çalıştırılırsa canlıya bağlanan ya da canlıyı değiştiren komutlar. Hook bu bölümü makine olarak okur; yalnız şu biçim sayılır:
- `- komut: <komut>`: boşlukla ayrılmış sözcükler (tırnak, `$`, `*`, `;` gibi özel karakter yok). Komut zincirinin herhangi bir yerinde bu sözcüklerle başlayan çağrı (başına `cd x &&`, `timeout`, `env` gelebilir, sonuna argüman eklenebilir) engellenir; `npm run deploy` ile `npm run deploy2` farklıdır. Paket yöneticisi komutlarında `npm`/`yarn`/`pnpm` ve `run`/`run-script` biçimleri eş sayılır.
- Hiç yoksa tek satır: `- yok`.
Doldurma: manifest betiklerinden (ör. `package.json` scripts) canlı veritabanına, üretim API'sine veya üçüncü taraf servise bağlanan komutları bul; betiğin doğrudan çalıştırma biçimini de (`node <betik>`) ayrı satır olarak öner. Biçim hatası (ör. `- komut:` boş, desen geçersiz) hook'un tüm Bash komutlarını engellemesine yol açar.

## Test komutları
Testleri, tipi ve lint'i çalıştıran komutlar.

## Güncelleme
Profilin son güncellendiği tarih ve neden.

