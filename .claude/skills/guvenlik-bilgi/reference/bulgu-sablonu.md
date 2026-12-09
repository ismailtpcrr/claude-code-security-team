# Bulgu ve rapor şablonu

- Atıf: Bulgu alanları OWASP Secure Agent Playbook'taki `plugins/code-security-skills/templates/finding.md` ve `templates/report.md` şablonlarının uyarlamasıdır. Kaynak: https://github.com/OWASP/secure-agent-playbook @ 65d4efd2cd0b081d52101e9708792b944e4ddebb . Lisans: CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). © OWASP Foundation. Değişiklikler: Türkçe, alan kümesi bu sisteme göre değiştirildi (konu + kimlik alanı esas; CRE/CVE/ID alanları çıkarıldı; önem ve güven ölçekleri değiştirildi; Kapsam, Gözlemler, Elle kontrol listesi eklendi).
- Güven puanı ve 8 eşiği Anthropic `claude-code-security-review` (MIT, © 2025 Anthropic; https://github.com/anthropics/claude-code-security-review @ 0c6a49f1fa56a1d472575da86a94dbc1edb78eda) ölçeğinden uyarlanmıştır (bkz. `inceleme-proseduru.md`).
- İndirme tarihi: 2026-12-05. Bu dosya CC-BY-SA-4.0 ile uyumlu biçimde atıfla paylaşılır.

## İçindekiler

- Sabit değerler
- Bulgu biçimi
- Rapor biçimi
- Örnek (uydurma, genel)

## Sabit değerler

- Önem (tam bu üç sözcük): `kritik` / `önemli` / `küçük`.
  - `kritik`: uzaktan kod çalıştırma, kimlik doğrulamayı atlatma, toplu veri sızıntısı, tüm sistemin ele geçirilmesi (Playbook CRITICAL/HIGH tanımlarından uyarlandı: "Remote code execution, full system compromise, mass data breach"; "Privilege escalation, significant data exposure, auth bypass"). Bu sistemde ayrıcalık yükseltme (yatay/dikey), kimlik doğrulama atlatma ve önemli veri ifşası `kritik` sayılır (Playbook HIGH -> `kritik`; bizim birleştirmemiz).
  - `önemli`: belirli koşul gerektiren ama anlamlı etkili zafiyet; sınırlı veri ifşası, kullanıcı etkileşimi gerektiren (Playbook MEDIUM: "Limited data exposure, requires user interaction or specific conditions").
  - `küçük`: derinlemesine savunma eksiği, düşük etkili yanlış yapılandırma (Playbook LOW: "Information disclosure, minor misconfigurations").
  - Playbook'un INFORMATIONAL sınıfı bu sistemde bulgu değil, "Gözlemler" satırıdır.
- Güven (1-10): 1-3 düşük (büyük olasılıkla yanlış pozitif), 4-6 orta (araştırma gerekir), 7-10 yüksek (büyük olasılıkla gerçek). Raporlama eşiği: **güven ≥ 8**; altı bulgu olmaz (en çok Gözlemler'de tek satır).
- Konu kontrolü sonucu (her konu ve paket maddesi için, Kapsam bölümünde): `aday` ya da `YOK — <tek satır neden>`. Kodda görünmeyen (panel ayarı, çalışma zamanı) için `YOK` yerine `doğrulanamadı — <neden>`; tahminle `YOK` yazılmaz.
- Sır değerleri hiçbir yere yazılmaz: yalnız `dosya:satır` ve sır türü (ör. "API anahtarı", "veritabanı parolası").
- Bir bulgunun kaynağı: `konular.md`'deki konu numarası + ilgili kimlikler (Top 10:2025, CWE, paket kimliği: API, LLM, ASI, MASVS, CICD-SEC). Listede olmayan açık için `Liste dışı` + varsa kimlik.

## Bulgu biçimi

Her bulgu bu alanlarla, sırayla yazılır. Alan adları aynen kullanılır.

```markdown
### Başlık
<kısa, somut: ne, nerede>

- **Önem**: kritik | önemli | küçük
- **Güven (1-10)**: <8-10>
- **Konum (dosya:satır)**: <göreli yol:satır> (birden çok ise virgülle)
- **Kaynak (konu + kimlikler)**: Konu <1-9 | Liste dışı> · <Top10 A0x:2025> · <CWE-nnn> · <paket kimliği, varsa; ör. API1:2023, LLM01:2025, CICD-SEC-4>
- **Kanıt (veri akışı)**: kaynak (girdi nereden gelir) -> geçtiği yerler (dosya:satır) -> tehlikeli işlem (dosya:satır). Sır ise yalnız konum ve tür.
- **Kötüye kullanım adımları**: 1) … 2) … 3) … (saldırganın somut adımları; yalnız okuyarak çıkarılan, çalıştırılmamış)
- **Etki**: saldırgan ne elde eder (1-2 cümle)
- **Öneri (uygulanmaz; yalnız öneri)**: <ne değişmeli; kod örneği kısa; hiçbir şey uygulanmaz>
```

Playbook alanlarından değişenler: `Remediation` -> `Öneri (uygulanmaz; yalnız öneri)`; `Evidence` -> `Kanıt (veri akışı)`; `Location` -> `Konum (dosya:satır)`; `OWASP Ref` -> `Kaynak (konu + kimlikler)`; `Impact` -> `Etki`; `Confidence: HIGH/MEDIUM/LOW` -> `Güven (1-10)`; `ID`, `CVE`, `OpenCRE`, `CWE` ayrı alanları çıkarıldı (CWE ve diğer listeler `Kaynak (konu + kimlikler)` içinde); `Kötüye kullanım adımları` eklendi (Playbook "Explain the attack scenario concretely").

## Rapor biçimi

Rapor şu bölümlerle, bu sırayla yazılır. Başta tarih, hedef (depo/PR/modül), düzey (`hafif` | `derin`) ve inceleme türü (tüm depo | fark | hedefli) bulunur.

1. **Özet**: kaç bulgu (önem sınıfına göre sayı tablosu), en yüksek önemli bulgu, 2-3 cümle genel durum.
2. **Bulgular**: yukarıdaki biçimde; önemden azalan sırayla (kritik, önemli, küçük). Hiç yoksa: "Güven ≥ 8 bulgu yok."
3. **Kapsam** (TEK bölüm; üç alt başlık):
   - Konu kontrolü: incelenen dosyalar/parçalar ve tek tablo `| Konu | Sonuç (aday / YOK / doğrulanamadı) | Not/kanıt |` (9 konu + seçilen ek paket maddeleri; parçalar birleşince aynı konuda aday > doğrulanamadı > YOK).
   - Liste dışı: konu listesinde olmayan açıklar (bulgu olduysa başlığıyla).
   - İncelenmeyen: neden (erişim yok, kapsam dışı, gizli dosya, uygulanmayan adım: "uygulanmaz, çünkü …"). Gerekçesiz atlama yoktur.
4. **Gözlemler**: bulgu eşiğinin altında kalan (güven < 8), dışlama listesine girenler ve bilgilendirme niteliğindekiler; her biri tek satır, konumuyla. Sır değeri yok.
5. **İyi olanlar**: yerinde olan güvenlik kontrolleri (Playbook "Positive Observations"); konumuyla.
6. **Elle kontrol listesi**: kodda görünmeyen ve kullanıcının kontrol edeceği maddeler (`secim-rehberi.md` "Elle kontrol listesi" bölümünden projeye uyanlar); her biri soru biçiminde, kaynağıyla.

Kullanıcıya Kapsam'daki durumlar özetlenir; rapor dışında ek açıklama yapılmaz.

## Örnek (uydurma, genel)

```markdown
### Yönetici uç noktası çağıranın rolünü denetlemiyor
- **Önem**: kritik
- **Güven (1-10)**: 9
- **Konum (dosya:satır)**: src/api/admin.ts:42
- **Kaynak (konu + kimlikler)**: Konu 1 · A01:2025 · CWE-862 · API5:2023
- **Kanıt (veri akışı)**: istek -> src/api/router.ts:10 (yetki ara katmanı bu yola bağlı değil) -> src/api/admin.ts:42 (kullanıcı silme)
- **Kötüye kullanım adımları**: 1) Sıradan hesapla oturum aç. 2) Yönetici yoluna istek at. 3) Başka kullanıcıyı sil.
- **Etki**: Herhangi bir oturumlu kullanıcı yönetici işlemi yapar.
- **Öneri (uygulanmaz; yalnız öneri)**: Yola rol denetimi ara katmanını bağla.
```

Not: örnek biçimi gösterir (kimlikler gerçektir, kod uydurmadır); gerçek raporda kimlikler `konular.md` ve `standartlar/` dosyalarından alınır.
