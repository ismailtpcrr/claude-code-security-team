# Konu listesi (inceleyicinin son kontrolü) ve ek paketler

- Kaynaklar: OWASP Top 10:2025 (`standartlar/top10-2025.md`), CWE Top 25:2025 (`standartlar/cwe-top25-2025.md`), Anthropic claude-code-security-review istem kategorileri (MIT; https://github.com/anthropics/claude-code-security-review). Dokuz başlıkta gruplama bizim kararımız (kaynaksız); araştırma raporunun önerdiği taban listeyle örtüşür (`.claude/guvenlik/kaynak/2026-12-09/`).
- Neden sonda: baştan verilen çerçeve modelin dikkatini daraltabiliyor (ölçüm: arXiv 2603.18740, ön baskı); kısa liste atlanan konuyu görünür kılıyor (arXiv 2401.16310, ön baskı; uygulayıcı deneyimi). Listenin sonda kullanımının etkisi ölçülmedi.

## Kullanım

1. Önce serbest izle: parçadaki her giriş noktasından girdiyi tehlikeli noktaya kadar izle. Bu aşamada liste aramayı sınırlamaz.
2. Sonra kontrol: aşağıdaki 9 konu ve sana verilen ek paketlerin her biri için ya aday yaz ya da `YOK — <tek satır neden>` de. Atlama yok.
3. Listede olmayan bir açık gördüysen `Liste dışı` başlığına yaz.
4. Aday alanı `Kaynak (konu + kimlikler)`: konu numarası + ilgili kimlikler (ör. `Konu 1 · A01 · CWE-639 · API1:2023`).

## Ortak konular

1. Yetki ve erişim — İşlemi yapan bu veriye/işleve dokunabilir mi? Sahiplik ve rol sunucu tarafında (ya da veritabanı kuralında) denetleniyor mu? (A01; CWE-862, CWE-863, CWE-284, CWE-639, CWE-352)
2. Kimlik doğrulama ve oturum/belirteç — Giriş atlatılabilir mi? Belirteç imzası, süresi, algoritması doğrulanıyor mu? Kritik işlev kimlik istiyor mu? (A07; CWE-306)
3. Enjeksiyon ve kod çalıştırma — Girdi SQL'e, kabuk komutuna, şablona, `eval`'e ya da güvenilmez seri durumdan çıkarmaya ulaşıyor mu? (A05, A08; CWE-89, CWE-78, CWE-77, CWE-94, CWE-502)
4. Tarayıcıya çıktı (XSS) — Kullanıcı ya da dış içerik HTML/DOM'a kaçışsız basılıyor mu? (A05; CWE-79)
5. Dosya, yol ve dış istekler — Kullanıcı dosya yolunu, yüklenen dosya türünü ya da sunucunun istek attığı adresi belirleyebiliyor mu? (A01; CWE-22, CWE-434, CWE-918)
6. Şifreleme ve sırlar — Kodda anahtar/parola var mı? Zayıf algoritma, zayıf rastgelelik, kapatılmış sertifika doğrulaması? (A04)
7. Hassas veri sızıntısı — Günlükte, hata mesajında, API yanıtında ya da yönlendirmede gereğinden fazla veri/başlık/sır gidiyor mu? (CWE-200; A09)
8. Güvensiz ayar ve varsayılanlar — Güvenlik ayarı kapalı, hata ayıklama açık, varsayılan tehlikeli mi? (A02)
9. Mantık hataları ve beklenmeyen durumlar — Denetim yanlış sırada mı? Önbellek ya da yeniden kullanım denetimi atlatıyor mu? Hata ya da beklenmeyen girdi durumunda kod açık kalıyor (fail-open) mu? (A06, A10; CWE-20)

## Ek paketler

Tanıcı profilin `Ek paketler` alanına, harita her parçaya, tespit işaretine göre seçer. Paket maddeleri de konu kontrolünde aynı kuralla (aday ya da `YOK — neden`) kapatılır.

| Tespit işareti | Paket dosyası |
| --- | --- |
| API sunucusu / uç noktalar | `standartlar/api-top10-2023.md` |
| Dil modeli (LLM) çağrısı | `standartlar/llm-top10-2025.md` |
| Yapay zekâ ajanı, araç çağrısı, MCP | `standartlar/agentic-top10.md` |
| Mobil uygulama | `standartlar/masvs-2.md` |
| C/C++ ya da yerel (bellek güvensiz) kod | `standartlar/cwe-top25-2025.md` (yalnız bellek maddeleri: CWE-787, 416, 125, 476, 120, 121, 122) |
| CI tanımı (`.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile` vb.) | `standartlar/cicd-top10.md` |

Bağımlılık açıkları (A03) konu değildir: `npm audit` ile ayrıca denetlenir. Sızmış sırlar ayrıca `gitleaks` ile git geçmişinde aranır.
