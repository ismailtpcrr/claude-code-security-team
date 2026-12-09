# Ek kontroller (ASVS 5.0 karşılığı doğrulanmamış etiket maddeleri)

- Kaynak: OpenCRE REST API https://opencre.org/rest/v1/ (standart ve CRE kayıtları; CRE sayfaları https://opencre.org/cre/<kimlik>), https://opencre.org
- Resmî ASVS 4.0.3→5.0.0 eşleme dosyası: https://github.com/OWASP/ASVS/blob/621f8e2cce5c2eabaf626d4f3608585938fa1831/5.0/mappings/mapping_v4.0.3_to_v5.0.0.yml (OWASP/ASVS, `master` @ 621f8e2cce5c2eabaf626d4f3608585938fa1831, 2026-12-02)
- Resmî madde sayfaları: https://github.com/OWASP/Top10 (2025 @ 3a31f35346c3f4e90f350395124382fa53af2afe), https://github.com/OWASP/API-Security (2023 @ 33cea37b2ffde3e2e62f6b5d79a029a22a846633), https://cwe.mitre.org/top25/archive/2025/2025_cwe_top25.html
- Tarih: 2026-12-05
- Lisans: OpenCRE deposu (https://github.com/OWASP/OpenCRE) LICENSE dosyası CC0-1.0 (GitHub lisans algılaması; depo @ 2402133d177e7a86a88ef5862cb87882b55e8606). ASVS eşleme dosyası: CC-BY-SA-4.0 (OWASP/ASVS LICENSE.md), Top 10 ve API Top 10: CC-BY-SA-4.0, CWE: MITRE CWE Terms of Use (bkz. ../kaynaklar.md). Bu dosya aynı koşullarla (atıf + CC-BY-SA-4.0) paylaşılır.

## Bu dosya nedir

- Aşağıdaki maddelerin OpenCRE ve resmî eşleme dosyalarıyla doğrulanmış bir ASVS 5.0 karşılığı yoktur (bkz. `eslestirme.md`). İnceleyiciler ASVS kontrollerine EK olarak bunları da sorar.
- Her madde kendi listesinden gelir; "ne kontrol edilir" satırı resmî madde açıklamasının Türkçe kısa özetidir (bağlantı verilmiştir). Bellek güvenliği (CWE-787, 416, 125, 476, 121, 122) maddeleri yalnız bellek-güvensiz dil/yerel kod varsa uygulanır; yoksa Kapsam bölümünde gerekçeyle atlanır.

## İçindekiler

- Top 10:2025
- API Top 10 2023
- CWE Top 25 2025

## Top 10:2025

- **A01:2025** Broken Access Control (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Kullanıcıların kendilerine verilen izinlerin dışında hareket edememesi; bozulunca yetkisiz veri ifşası, değiştirme/silme veya iş sınırlarının aşılması görülür.
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A01_2025-Broken_Access_Control.md
- **A02:2025** Security Misconfiguration (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Sistem, uygulama veya bulut hizmetinin güvenlik açısından yanlış yapılandırılması (varsayılanlar, gereksiz özellikler, açık ayarlar).
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A02_2025-Security_Misconfiguration.md
- **A03:2025** Software Supply Chain Failures (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Yazılımın derlenmesi, dağıtılması veya güncellenmesi zincirinde üçüncü taraf kod, araç veya bağımlılıklardaki zafiyet ya da kötü niyetli değişiklikler.
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A03_2025-Software_Supply_Chain_Failures.md
- **A04:2025** Cryptographic Failures (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Aktarımda ve saklamada verinin şifrelenmemesi, zayıf şifreleme, anahtar sızıntısı ve ilgili kriptografik hatalar.
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A04_2025-Cryptographic_Failures.md
- **A05:2025** Injection (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Güvenilmeyen girdinin yorumlayıcıya (tarayıcı, veritabanı, komut satırı) gönderilip komut olarak çalıştırılabilmesi.
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A05_2025-Injection.md
- **A06:2025** Insecure Design (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Eksik veya etkisiz kontrol tasarımı; iş mantığı kusurları, tehdit modellemesi ve güvenli tasarım kalıplarının yokluğu (uygulama hatasından farklıdır).
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A06_2025-Insecure_Design.md
- **A07:2025** Authentication Failures (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Sistemin geçersiz veya yanlış kullanıcıyı meşru saymaya kandırılabilmesi (zayıf kimlik doğrulama, oturum, kimlik bilgisi yönetimi).
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A07_2025-Authentication_Failures.md
- **A08:2025** Software or Data Integrity Failures (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Geçersiz veya güvenilmeyen kod/verinin güvenilir sayılması; yazılım güncellemeleri ve kritik verinin bütünlüğünün doğrulanmaması.
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A08_2025-Software_or_Data_Integrity_Failures.md
- **A09:2025** Security Logging & Alerting Failures (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Yetersiz günlükleme, izleme, tespit ve uyarı nedeniyle saldırıların fark edilmemesi ve hızlı yanıt verilememesi.
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A09_2025-Security_Logging_and_Alerting_Failures.md
- **A10:2025** Mishandling of Exceptional Conditions (kaynak liste: Top 10:2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Hatalı hata yönetimi, mantık hataları, açık kalarak başarısız olma (fail open) ve olağan dışı koşullardan doğan durumlar.
  - Resmî açıklama: https://github.com/OWASP/Top10/blob/3a31f35346c3f4e90f350395124382fa53af2afe/2025/docs/en/A10_2025-Mishandling_of_Exceptional_Conditions.md

## API Top 10 2023

- **API6:2023** Unrestricted Access to Sensitive Business Flows (kaynak liste: API Top 10 2023; durum: doğrulanamadı)
  - Ne kontrol edilir: Hassas iş akışlarına (satın alma, rezervasyon, yorum vb.) aşırı/otomatik erişimin sınırlanmaması; iş akışının zarar verecek biçimde kötüye kullanılması.
  - Resmî açıklama: https://github.com/OWASP/API-Security/blob/33cea37b2ffde3e2e62f6b5d79a029a22a846633/editions/2023/en/0xa6-unrestricted-access-to-sensitive-business-flows.md
- **API9:2023** Improper Inventory Management (kaynak liste: API Top 10 2023; durum: doğrulanamadı)
  - Ne kontrol edilir: API sürümleri, ortamlar ve uç noktaların eksik/güncel olmayan envanter ve belgelendirmesi; eski veya unutulmuş uç noktaların açık kalması.
  - Resmî açıklama: https://github.com/OWASP/API-Security/blob/33cea37b2ffde3e2e62f6b5d79a029a22a846633/editions/2023/en/0xa9-improper-inventory-management.md

## CWE Top 25 2025

- **CWE-862** Missing Authorization (kaynak liste: CWE Top 25 2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Bir kaynağa erişilirken veya işlem yapılırken yetki denetiminin hiç yapılmaması.
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/862.html
- **CWE-787** Out-of-bounds Write (kaynak liste: CWE Top 25 2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Verinin tamponun sonunun ötesine veya başının önüne yazılması (bellek sınırı dışı yazma).
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/787.html
- **CWE-416** Use After Free (kaynak liste: CWE Top 25 2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Serbest bırakılmış belleğin yeniden kullanılması veya ona başvurulması (use after free).
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/416.html
- **CWE-125** Out-of-bounds Read (kaynak liste: CWE Top 25 2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Verinin tamponun sonunun ötesinden veya başının önünden okunması (bellek sınırı dışı okuma).
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/125.html
- **CWE-476** NULL Pointer Dereference (kaynak liste: CWE Top 25 2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Boş (NULL) işaretçinin başvurusunun çözülmesi.
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/476.html
- **CWE-121** Stack-based Buffer Overflow (kaynak liste: CWE Top 25 2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Yığın (stack) tabanlı tampon taşması.
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/121.html
- **CWE-122** Heap-based Buffer Overflow (kaynak liste: CWE Top 25 2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Öbek (heap) tabanlı tampon taşması.
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/122.html
- **CWE-863** Incorrect Authorization (kaynak liste: CWE Top 25 2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Yetki denetimi yapılıyor ama yanlış/eksik uygulandığı için yetkisiz erişime izin veriliyor.
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/863.html
- **CWE-284** Improper Access Control (kaynak liste: CWE Top 25 2025; durum: karşılık yok)
  - Ne kontrol edilir: Kaynaklara erişimin yetersiz veya hatalı kısıtlanması (genel erişim denetimi).
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/284.html
- **CWE-77** Improper Neutralization of Special Elements used in a Command ('Command Injection') (kaynak liste: CWE Top 25 2025; durum: doğrulanamadı)
  - Ne kontrol edilir: Dış etkenli girdiden komut oluşturulurken özel öğelerin etkisizleştirilmemesi (komut enjeksiyonu).
  - Resmî açıklama: https://cwe.mitre.org/data/definitions/77.html
