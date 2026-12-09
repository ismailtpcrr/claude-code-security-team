# Seçim rehberi: projede ne varsa hangi liste ve rehber

- Kaynak: OWASP Cheat Sheet Series ASVS dizini https://cheatsheetseries.owasp.org/IndexASVS.html (repo https://github.com/OWASP/CheatSheetSeries @ 83c625b11adf15bcd6e4f4957ddc1fe013e6eeac, IndexASVS.md); MASVS dizini https://cheatsheetseries.owasp.org/IndexMASVS.html; ASVS 5.0.0 metni https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/en/0x03-What-is-the-ASVS.md ; OWASP Secure Agent Playbook https://github.com/OWASP/secure-agent-playbook @ 65d4efd2cd0b081d52101e9708792b944e4ddebb (play "Trigger Conditions" bölümleri)
- Lisans: Cheat Sheet Series ve ASVS CC-BY-SA-4.0; Playbook CC-BY-4.0 (atıf: © OWASP Foundation). Bu dosya bunların uyarlamasıdır; aynı lisansla (CC-BY-SA-4.0) paylaşılır.
- Tarih: 2026-12-05. Bu dosyadaki her Cheat Sheet adresi aynı tarihte HTTP 200 döndürdü.
- Adres kalıbı: Cheat Sheet adı `X Y` ise adres `https://cheatsheetseries.owasp.org/cheatsheets/X_Y_Cheat_Sheet.html` (ör. `Secrets Management` → `.../Secrets_Management_Cheat_Sheet.html`).

## İçindekiler

- Hangi bölümde ne var (kaynağın niteliği)
- Tespit işaretinden standart ve rehbere
- ASVS bölümünden Cheat Sheet'lere (OWASP dizini)
- Elle kontrol listesi (kodda görünmeyenler)

## Hangi bölümde ne var (kaynağın niteliği)

- OWASP'ın ASVS dizini ASVS **5.0.x** esas alır (dizinin kendi "Objective" bölümü: "This index is based on the version 5.0.x of the ASVS"); bölüm kimlikleri (V1 Encoding and Sanitization … V17 WebRTC) `standartlar/asvs-5.md` ile aynıdır. Eski 4.x dizini ayrı dosyadır (IndexASVS4); kullanılmaz.
- OWASP'ın Top 10 dizini (IndexTopTen) 2021 sürümüne göredir; Top 10:2025 için OWASP'ın yayımlanmış bir Cheat Sheet eşlemesi bulunamadı: "doğrulanamadı". Top 10:2025 maddeleri yalnız etikettir (`standartlar/eslestirme.md`).
- Aşağıdaki "Tespit işareti" sütunu bu sistemin kararıdır (OWASP dosya adı eşlemesi yayımlamaz); "OWASP kaynağı" sütunu işaretin hangi OWASP belgesine dayandığını söyler.

## Tespit işaretinden standart ve rehbere

C+ notu (2026-12-09): kontrol listesi olarak ASVS kullanılmaz; her turda `konular.md`'deki 9 konu, ek paketler de `konular.md` tablosuyla seçilir. Bu tablo yalnız Cheat Sheet bulmak içindir; "Standart dosyası" sütunundaki `asvs-5` bölümleri OWASP dizininde Cheat Sheet'e giden başvurudur, okunacak madde değildir.

| Projede şu varsa (tespit işareti) | Standart dosyası | Cheat Sheet(ler) | OWASP kaynağı |
| --- | --- | --- | --- |
| Web arayüzü (HTML/JS, çerez, tarayıcıda çalışan kod) | `asvs-5` V3, V1 | Content Security Policy, Cross Site Scripting Prevention, DOM based XSS Prevention, Cross-Site Request Forgery Prevention, HTML5 Security | IndexASVS V1, V3; Playbook play `owasp-top10-web-review` (web uygulaması denetimi; play Top 10 2021 temellidir) |
| HTTP/REST uç noktaları, OpenAPI/Swagger, API ağ geçidi | `asvs-5` V4; `api-top10-2023` | REST Security, REST Assessment, Web Service Security | IndexASVS V4; Playbook play `api-security-review` (OpenAPI belgesi, REST/GraphQL/gRPC/SOAP kodu, API ağ geçidi yapılandırması) |
| GraphQL / WebSocket | `asvs-5` V4 (ilgili alt bölümler) | GraphQL, WebSocket Security | IndexASVS V4.3, V4.4; ASVS "kullanılmıyorsa GraphQL, WebSocket, SOAP gibi bölümleri çıkar" (0x03, "Forking the ASVS") |
| `react-native`, `expo`, Android (Java/Kotlin/Gradle) veya iOS (Swift/Obj-C/Xcode) kaynağı | `masvs-2` (ASVS'e ek) | Mobile Application Security; MASVS dizinindeki Cheat Sheet'ler (bkz. aşağıdaki "Mobil" alt tablo) | IndexMASVS; Playbook play `mobile-code-review` (yalnız kaynak; yalnız APK/IPA varsa çalıştırılmaz, uyarılır) |
| Giriş, parola, şifre sıfırlama, MFA | `asvs-5` V6 | Authentication, Password Storage, Forgot Password, Multifactor Authentication, Credential Stuffing Prevention | IndexASVS V6 |
| Oturum / belirteç (çerez, JWT, oturum yenileme) | `asvs-5` V7, V9 | Session Management, JSON Web Token | IndexASVS V7, V9 |
| OAuth / OIDC / SAML | `asvs-5` V10, V9 | OAuth2, SAML Security | IndexASVS V10, V9 |
| Yetkilendirme, çok kiracılı veri, satır düzeyi erişim (RLS), nesne kimlikleri | `asvs-5` V8 | Authorization, Insecure Direct Object Reference Prevention, Multi Tenant Security, Authorization Testing Automation | IndexASVS V8 |
| Dosya yükleme / indirme | `asvs-5` V5 | File Upload, Server Side Request Forgery Prevention, Input Validation | IndexASVS V5 |
| Sunucu tarafı istek (kullanıcı adresine istek atan kod) | `asvs-5` V1, V5 | Server Side Request Forgery Prevention | IndexASVS V1.3, V5 |
| Veritabanı sorguları, kabuk komutu, şablon, serileştirme | `asvs-5` V1 | Injection Prevention, SQL Injection Prevention, Query Parameterization, OS Command Injection Defense, Deserialization | IndexASVS V1 |
| Şifreleme, anahtar, rastgele sayı, hash | `asvs-5` V11 | Cryptographic Storage, Key Management, Password Storage | IndexASVS V11 |
| API anahtarı, sır, ortam değişkeni, sır deposu | `asvs-5` V13 (13.3 Secret Management), V11 | Secrets Management | IndexASVS V11, V13; Playbook play `secrets-scan` ("Secrets Management" Cheat Sheet'ini kaynak gösterir) |
| TLS, dış servis bağlantıları | `asvs-5` V12 | Transport Layer Security, HTTP Strict Transport Security | IndexASVS V12, V3 |
| Kişisel veri, çocuk verisi, analitik, yerel depolama | `asvs-5` V14 | User Privacy Protection, Cryptographic Storage, HTML5 Security | IndexASVS V14 |
| Günlük kaydı, hata iletileri | `asvs-5` V16 | Logging, Logging Vocabulary, Error Handling | IndexASVS V16 |
| Bağımlılık dosyası (`package.json`, kilit dosyası vb.) | `asvs-5` V15 (15.2); `cwe-top25-2025` etiket | Vulnerable Dependency Management, Software Supply Chain Security, Dependency Graph SBOM, NPM Security | IndexASVS V13, V15; Playbook play `sca-audit` ("Vulnerable Dependency Management" Cheat Sheet'ini kaynak gösterir) |
| `.github/workflows/` (veya başka CI/CD tanımı) | `cicd-top10` (paket); `asvs-5` V15, V13 | CI/CD Security | OWASP Cheat Sheet Series'te `CI_CD_Security_Cheat_Sheet` vardır (HTTP 200); ASVS dizini onu bir bölüme eşlemez, tespit işareti bu sistemin kararıdır |
| `Dockerfile`, `docker-compose` | `asvs-5` V13 | Docker Security | IndexASVS V13 (Docker Security burada listelidir) |
| Altyapı kodu: `.tf`/`.tofu` (Terraform), Kubernetes YAML veya Helm, CloudFormation | `asvs-5` V13 | Infrastructure as Code Security, Kubernetes Security (K8s varsa), Secure Cloud Architecture | Playbook play `iac-security-review` (tetik koşulları: `.tf`/`.tofu`, Kubernetes YAML/Helm, CloudFormation); Cheat Sheet adları Cheat Sheet Series'te vardır, ASVS dizini onları eşlemez; Kubernetes Security ve Secure Cloud Architecture seçimi sistemin kararıdır (Playbook play'i bu adları vermez) |
| LLM SDK içe aktarımı veya LLM API çağrısı (istem şablonu, RAG, araç çağırma) | `llm-top10-2025` (paket) | LLM Prompt Injection Prevention, AI Agent Security | Playbook plays `ai-security-verification` (AISVS), `llm-risk-assess` (LLM API'lerini kullanan uygulamalar) |
| Ajan, MCP sunucusu, araç tanımları, CLAUDE.md benzeri ajan yapılandırması | `agentic-top10` (paket) | AI Agent Security, MCP Security | Playbook plays `agent-security-audit`, `mcp-server-review` (`agent-security-audit` AI Agent Security Cheat Sheet'ini kaynak gösterir); MCP Security seçimi sistemin kararıdır (Cheat Sheet'ler Cheat Sheet Series'te vardır, HTTP 200) |
| Mikro hizmet / hizmetler arası çağrı | `asvs-5` V2 | Microservices Security | IndexASVS V2.2, V11 (V11 satırında da listelidir) |
| Yeni özellik tasarımı, tehdit modelleme | `asvs-5` V15 | Threat Modeling, Abuse Case, Attack Surface Analysis, Secure Code Review | IndexASVS V15, V2, V14 |

### Mobil (MASVS grubuna göre Cheat Sheet'ler; IndexMASVS)

| MASVS grubu | Cheat Sheet(ler) |
| --- | --- |
| MASVS-STORAGE | Password Storage, Logging, Cryptographic Storage, Secrets Management |
| MASVS-CRYPTO | Cryptographic Storage, Key Management |
| MASVS-AUTH | Authentication, Authorization, Session Management, Transaction Authorization, Access Control, JSON Web Token, Credential Stuffing Prevention |
| MASVS-NETWORK | Transport Layer Security, HTTP Strict Transport Security, REST Security, Web Service Security, Pinning |
| MASVS-PLATFORM | Attack Surface Analysis |
| MASVS-CODE | Vulnerable Dependency Management, Error Handling, Deserialization, Logging, Insecure Direct Object Reference Prevention, Input Validation, Injection Prevention, SQL Injection Prevention, Query Parameterization, OS Command Injection Defense, XML Security, XML External Entity Prevention |
| MASVS-RESILIENCE | Threat Modeling, Abuse Case, Attack Surface Analysis, Mobile Application Security |
| MASVS-PRIVACY | User Privacy Protection |

## ASVS bölümünden Cheat Sheet'lere (OWASP dizini)

Kaynak: IndexASVS.md (ASVS 5.0.x); bölüm içi alt bölüm ayrıntısı için dizinin kendisine bakılır. Dile/çatıya özgü olanlar (Java, Django, Laravel, Symfony, FastAPI) yalnız o dil/çatı kullanılıyorsa anlamlıdır.

| ASVS bölümü | Cheat Sheet'ler |
| --- | --- |
| V1 Encoding and Sanitization | Security Terminology, Cross Site Scripting Prevention, Bean Validation, DOM based XSS Prevention, File Upload, Injection Prevention, Input Validation, Java Security, LDAP Injection Prevention, OS Command Injection Defense, Query Parameterization, SQL Injection Prevention, XML Security, XSS Filter Evasion, XML External Entity Prevention, Cross-Site Request Forgery Prevention, Injection Prevention in Java, Server Side Request Forgery Prevention, Deserialization |
| V2 Validation and Business Logic | Abuse Case, Input Validation, Microservices Security, Web Service Security, Denial of Service |
| V3 Web Frontend Security | Content Security Policy, Cross-Site Request Forgery Prevention, HTTP Strict Transport Security, DOM Clobbering Prevention, HTML5 Security, Third Party Javascript Management, Session Management, Transport Layer Security, Micro Frontend Security, Unvalidated Redirects and Forwards |
| V4 API and Web Service | Cross-Site Request Forgery Prevention, FastAPI Security, REST Assessment, REST Security, Transport Layer Security, Web Service Security, GraphQL, WebSocket Security |
| V5 File Handling | Input Validation, File Upload, Server Side Request Forgery Prevention |
| V6 Authentication | Security Terminology, Credential Stuffing Prevention, Authentication, Forgot Password, Choosing and Using Security Questions, Multifactor Authentication, Password Storage, Transaction Authorization |
| V7 Session Management | Session Management |
| V8 Authorization | Security Terminology, Authorization, Authorization Testing Automation, Insecure Direct Object Reference Prevention, Session Management, Transaction Authorization, Multi Tenant Security |
| V9 Self-contained Tokens | JSON Web Token, SAML Security, REST Security |
| V10 OAuth and OIDC | OAuth2, Transport Layer Security, Unvalidated Redirects and Forwards, Browser Extension Vulnerabilities, Logging |
| V11 Cryptography | Security Terminology, Cryptographic Storage, Key Management, Password Storage, Transport Layer Security, Microservices Security, Secrets Management |
| V12 Secure Communication | Transport Layer Security |
| V13 Configuration | Server Side Request Forgery Prevention, Docker Security, Cryptographic Storage, Key Management, Django Security, GraphQL, Laravel, NPM Security, Symfony |
| V14 Data Protection | Abuse Case, Cryptographic Storage, User Privacy Protection, HTML5 Security |
| V15 Secure Coding and Architecture | Security Terminology, Abuse Case, Attack Surface Analysis, Dependency Graph SBOM, Software Supply Chain Security, Third Party Javascript Management, Threat Modeling, Virtual Patching, Vulnerable Dependency Management, Mass Assignment, Prototype Pollution Prevention, Unvalidated Redirects and Forwards, Secure Code Review, Transaction Authorization |
| V16 Security Logging and Error Handling | Logging, Logging Vocabulary, Session Management, Authorization, Error Handling |
| V17 WebRTC | Transport Layer Security |

## Elle kontrol listesi (kodda görünmeyenler)

Kod incelemesi bunları göremez; rapordaki "Elle kontrol listesi" bölümüne aşağıdakilerden projeye uyanlar kullanıcıya sorulacak soru olarak yazılır (cevap uydurulmaz).

| Konu | Neye bakılır | Kaynak |
| --- | --- | --- |
| Depo erişimi ve dal koruması | Korumalı dallar, birleştirmeden önce zorunlu inceleme, otomatik birleştirme kapalı, hesaplarda MFA, varsayılan izinlerin kısıtlı olması | OWASP CI/CD Security Cheat Sheet, "Secure SCM Configuration" |
| Commit imzalama | SCM imzasız commit'i reddediyor mu | CI/CD Security Cheat Sheet (aynı bölüm: "Require commits to be signed") |
| CI/CD sırları ve izinleri | Sırların platformda tutulması, en az yetki, uzun ömürlü sır yerine geçici kimlik bilgisi | CI/CD Security Cheat Sheet; Secrets Management Cheat Sheet |
| Platform panel ayarları (barındırma, veritabanı, kimlik doğrulama sağlayıcısı) | E-posta onayı, parola ilkesi, oturum süresi, erişim kuralları, yönetici hesapların MFA'sı, herkese açık erişim anahtarlarının kapsamı | Authentication / Session Management / Secrets Management Cheat Sheet'leri; ayar adları sağlayıcıya özgüdür, OWASP eşlemesi yok: sağlayıcı belgesine bakılır |
| Uygulama imzalama ve dağıtım (mobil) | Uygulama imzalanıyor mu, anahtar nerede saklanıyor, güncelleme/yayın kontrolleri | OWASP Mobile Application Security Cheat Sheet ("Ensure app signing", "Establish security controls for app updates, patches, and releases"); MASVS-CODE/RESILIENCE |
| Sır ve anahtar yönetimi (depo dışı) | Sızmış sırların yenilenmesi, düzenli döndürme, yedeklerin şifreli saklanması | Secrets Management Cheat Sheet |
| Zafiyet bildirim kanalı | Güvenlik açığı bildirmek isteyenin güvenli bir yolu var mı, makul sürede yanıt veriliyor mu | OWASP Vulnerability Disclosure Cheat Sheet ("Provide a clear method for researchers to securely report vulnerabilities") |
| Olay müdahalesi | Sızıntı/ihlal olursa kimin ne yapacağı yazılı mı; günlük izleme olay müdahalesine bağlı mı | Logging Cheat Sheet ("Ensure the outputs of the monitoring ... are integrated with incident response processes") |
| Bağımlılıkların güncellik takibi | Otomatik uyarı (ör. bağımlılık botu) açık mı | Vulnerable Dependency Management Cheat Sheet |
