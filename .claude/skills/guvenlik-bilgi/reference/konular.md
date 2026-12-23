# Son liste (yalnız liste ajanı): 9 konu, aranacaklar ve ek paketler

- Kaynaklar: OWASP Top 10:2025 (`standartlar/top10-2025.md`), CWE Top 25:2025 (`standartlar/cwe-top25-2025.md`). Dokuz başlıkta gruplama bizim kararımız (kaynaksız).
- Neden ayrı ve sonda: ana inceleme claude-security gibi bu listeye bakmadan arar (`inceleme-proseduru.md` "Arama"). Bu liste bizim farkımızdır ve turun sonunda tek bir ajanda (`guvenlik-liste`) çalışır: bulunan adayları görür, yalnız yenileri ekler. Ek bakışı ayrı ajana verme fikri claude-security'den (`workflows/scan.js`: ikinci araştırmacıya ilkinin bulguları verilir, tekrar yazmaz). Liste testlerde yeni aday bulmazsa çıkarılır (bizim kararımız, kaynaksız). Baştan verilen çerçeve dikkati daraltabilir (arXiv 2603.18740, ön baskı); kısa liste atlanan konuyu görünür kılar (arXiv 2401.16310, ön baskı). Etkisi ölçülmedi.

## Kullanım (liste ajanı)

1. Her konu ve verilen her ek paket maddesi için tek sonuç: mevcut aday kapsıyorsa `aday-N`; yeni açık bulduysan `yeni-K`; yoksa `YOK — <tek satır neden>`; kodda göremiyorsan `doğrulanamadı — <neden>`. Atlama yok.
2. Hiçbir konuya uymayan mevcut adaylar `Liste dışı` satırına yazılır.
3. Yeni adayın `Kaynak (kimlikler)` alanı: en belirgin tek CWE + konu numarası + ilgili kimlikler (ör. `CWE-639 · Konu 1 · A01:2025 · API1:2023`).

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

## Aranacaklar (konuları kapatırken okuma rehberi)

- Atıf: Sınıf tablosu ve çatıya özgü kontroller OWASP Secure Agent Playbook "Security Code Review" play'inin (`plugins/code-security-skills/plays/code-review-security.md`) uyarlamasıdır. Kaynak: https://github.com/OWASP/secure-agent-playbook @ 65d4efd2cd0b081d52101e9708792b944e4ddebb . Lisans: CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). © OWASP Foundation. Değişiklik: Türkçeye çevrildi, `inceleme-proseduru.md`'den buraya taşındı.

| Sınıf (Playbook) | Aranacaklar (Playbook) |
| --- | --- |
| Enjeksiyon | SQL birleştirme/parametresiz sorgu, kabuk komutunda girdi, çıktı kodlamasız HTML, değerlendirilen şablon, yol gezinme (`../`), HTTP başlığında CRLF, günlüğe temizlenmemiş girdi |
| Kimlik doğrulama ve oturum | Koda gömülü kimlik bilgisi, kimliksiz uç nokta, zayıf parola ilkesi, URL/günlükte oturum belirteci, çıkış/parola değişiminde oturum geçersiz kılmama, JWT sorunları (none algoritması, süre yok, zayıf anahtar), hassas işlemde MFA yok |
| Yetkilendirme | Eksik yetki denetimi, nesne başvurusunda sahiplik doğrulamama (IDOR), yatay ve dikey yetki yükseltme, RBAC/ABAC eksikliği, kullanıcı/kiracıya göre süzmeyen sorgular |
| Kriptografi | Zayıf algoritma (parola için MD5/SHA1, DES, RC4), ECB, gömülü anahtar/IV, hassas veri için bekleme halinde şifreleme yok, TLS zorunlu değil, kendi yazılmış kripto, kısa anahtar |
| Veri ifşası | Hata iletisi/yığın izinde hassas veri, istek-yanıtta kişisel veri günlüğü, kaynak/yapılandırma/URL'de kimlik bilgisi, gereğinden fazla alan dönen API, üretimde hata ayıklama kipi |
| Güvensiz yapılandırma | Varsayılan kimlik bilgisi, gereksiz özellik (hata ayıklama uç noktası, yönetim paneli), eksik güvenlik başlığı, aşırı serbest CORS, dizin listeleme |
| Serileştirme ve veri bütünlüğü | Güvenilmeyen veriyi serileştirmeden çıkarma, güvenilmeyen kaynaktan gelen veride bütünlük denetimi yok, imzasız çerez/belirteç, durum değiştiren işlemde CSRF koruması yok |

Çatıya özgü kontroller (Playbook "Framework-Specific Checks", örnekler): React/Next.js (güvensiz HTML oluşturma kaynaklı XSS, sunucu tarafı veri çekmede SSRF, açık API rotaları), Express/Node (helmet yok, prototip kirliliği), Django (ham SQL, CSRF muafiyeti, `DEBUG=True`), Flask (Jinja2 autoescape kapalı), Spring (SpEL enjeksiyonu, actuator ifşası, toplu atama), Rails (toplu atama), Go net/http (zaman aşımı yok, dosya işlemlerinde TOCTOU). Projenin çatısı listede yoksa profildeki çatıya özgü riskleri ilgili Cheat Sheet'ten (`secim-rehberi.md`) oku.

## Ek paketler

Tanıcı profilin `Ek paketler` alanına tespit işaretine göre seçer; profilde alan yoksa liste ajanı bu tabloyla kendisi seçer. Paket maddeleri de konu kontrolünde aynı kuralla kapatılır.

| Tespit işareti | Paket dosyası |
| --- | --- |
| API sunucusu / uç noktalar | `standartlar/api-top10-2023.md` |
| Dil modeli (LLM) çağrısı | `standartlar/llm-top10-2025.md` |
| Yapay zekâ ajanı, araç çağrısı, MCP | `standartlar/agentic-top10.md` |
| Mobil uygulama | `standartlar/masvs-2.md` |
| C/C++ ya da yerel (bellek güvensiz) kod | `standartlar/cwe-top25-2025.md` (yalnız bellek maddeleri: CWE-787, 416, 125, 476, 120, 121, 122) |
| CI tanımı (`.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile` vb.) | `standartlar/cicd-top10.md` |

Bağımlılık açıkları (A03) konu değildir: `npm audit` ile ayrıca denetlenir. Sızmış sırlar ayrıca `gitleaks` ile git geçmişinde aranır.
