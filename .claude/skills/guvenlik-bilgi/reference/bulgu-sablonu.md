# Bulgu ve rapor şablonu

- Atıf: Bulgu alanları OWASP Secure Agent Playbook'taki `plugins/code-security-skills/templates/finding.md` ve `templates/report.md` şablonlarının uyarlamasıdır. Kaynak: https://github.com/OWASP/secure-agent-playbook @ 65d4efd2cd0b081d52101e9708792b944e4ddebb . Lisans: CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). © OWASP Foundation. Değişiklikler: Türkçe, alan kümesi bu sisteme göre değiştirildi (konu + kimlik alanı esas; CRE/CVE/ID alanları çıkarıldı; önem ve güven ölçekleri değiştirildi; Kapsam, Gözlemler, Elle kontrol listesi eklendi).
- İndirme tarihi: 2026-12-05. Bu dosya CC-BY-SA-4.0 ile uyumlu biçimde atıfla paylaşılır.

## İçindekiler

- Sabit değerler
- Bulgu biçimi
- Rapor biçimi
- Örnek (uydurma, genel)

## Sabit değerler

- Önem (tam bu üç sözcük): `kritik` / `önemli` / `küçük`.
  - `kritik`: uzaktan kod çalıştırma, kimlik doğrulamayı atlatma, toplu veri sızıntısı, tüm sistemin ele geçirilmesi (Playbook CRITICAL/HIGH tanımlarından uyarlandı: "Remote code execution, full system compromise, mass data breach"; "Privilege escalation, significant data exposure, auth bypass"). Bu sistemde ayrıcalık yükseltme (yatay/dikey), kimlik doğrulama atlatma ve önemli veri ifşası `kritik` sayılır (Playbook HIGH -> `kritik`; bizim birleştirmemiz).
  - `önemli`: etkisi sınırlı gerçek açık ya da ağır etkili ama birden çok zor koşul isteyen açık (Playbook MEDIUM: "Limited data exposure, requires user interaction or specific conditions"). Saldırgana yarayan bilgi ifşası ve kullanıcı adı sayımı da buradadır (fikir: claude-security `agents/scan-verifier.md`; Playbook bunu LOW sayar, bilerek ayrıldık).
  - `küçük`: ulaşılabilen ama etkisi çok düşük açık ya da yanlış yapılandırma (Playbook LOW: "minor misconfigurations"). Saldırısı gösterilemeyen sertleştirme eksiği bulgu değildir (`inceleme-proseduru.md` "Bulgu olmayanlar").
  - Hizmeti durdurma: dışarıdan biri herkesin kullandığı hizmeti kolayca (az istekle, hesapsız ya da sıradan hesapla) durdurabiliyorsa `kritik`; yavaşlatma, çok istek ya da özel koşul gerektiren durdurma `önemli` (bizim kararımız, kaynaksız).
  - Playbook'un INFORMATIONAL sınıfı bu sistemde bulgu değil, "Gözlemler" satırıdır.
- Önem iki soruyla seçilir:
  1. Sömürülebilirlik: kim saldırabilir (oturumsuz ziyaretçi mi, yetkili kullanıcı mı), nereden (ağdan mı, yerel/fiziksel erişimle mi) ve hangi engeli aşması gerekir (ön koşul, kurbanın bir şey yapması, varsayılan olmayan ayar, aşılacak koruma)?
  2. Etki: saldırgan ne kazanır (veriyi okumak, değiştirmek, hizmeti durdurmak; tek kayıt mı, toplu mu)?
  - Engel arttıkça önem düşer. Etki ağırsa TEK engel (oturum açmak, kurbanın bir tıklaması, bir ayar) `kritik`i düşürmez: sıradan hesapla başkasının verisine ulaşma ve yetki yükseltme `kritik` kalır. Birden çok engel ya da yalnız yüksek yetkili birinin yapabildiği saldırı `önemli`ye iner. (Dayanak: claude-security'de tek engelli ağır açık HIGH'dır; bizim `kritik` onun CRITICAL ve HIGH basamaklarını birleştirir.) Test, örnek ya da hata ayıklama yolundaki kod nadiren `önemli`nin üstündedir. İki basamak arasında kalınca DÜŞÜK olan seçilir: yanlış bir `kritik` okuru, temkinli bir derecelendirmeden daha çok yanıltır.
  - Kaynak: sömürülebilirlik (saldırı vektörü, karmaşıklık, saldırı koşulları, gereken yetki, kullanıcı etkileşimi) ile etkinin ayrı ölçülmesi FIRST CVSS v4.0 belirtiminden (https://www.first.org/cvss/v4.0/specification-document); "arada kalınca düşüğü seç" kuralı claude-security `agents/scan-verifier.md`'den fikir. Metin bizim.
- Güven (tam bu üç sözcük): `düşük` / `orta` / `yüksek` (tanımları: `inceleme-proseduru.md` "Güven"). Rapora girmeyi güven değil doğrulayıcı oyları belirler (`oy-say.mjs`).
- Konu kontrolü sonucu (yalnız liste ajanı yazar; her konu ve paket maddesi için, Kapsam bölümünde): `aday-N`, `yeni-K` ya da `YOK — <tek satır neden>`. Kodda görünmeyen (panel ayarı, çalışma zamanı) için `YOK` yerine `doğrulanamadı — <neden>`; tahminle `YOK` yazılmaz.
- Sır değerleri hiçbir yere yazılmaz: yalnız `dosya:satır` ve sır türü (ör. "API anahtarı", "veritabanı parolası").
- Bir bulgunun kaynağı: koddaki zayıflığın en belirgin TEK CWE'si (fikir: claude-security `agents/scan-researcher.md`) + varsa diğer kimlikler (Top 10:2025, paket kimliği: API, LLM, ASI, MASVS, CICD-SEC). Konu numarasını yalnız liste ajanı yazar (`konular.md`).

## Bulgu biçimi

Her bulgu bu alanlarla, sırayla yazılır. Alan adları aynen kullanılır.

```markdown
### <başlık: kısa, somut; ne, nerede>

- **Önem**: kritik | önemli | küçük
- **Güven**: düşük | orta | yüksek
- **Konum (dosya:satır)**: <göreli yol:satır> (birden çok ise virgülle)
- **Kaynak (kimlikler)**: <CWE-nnn> · <Top10 A0x:2025, varsa> · <paket kimliği ve Konu n, yalnız liste ajanının adayında; ör. API1:2023, Konu 1>
- **Kanıt (veri akışı)**: kaynak (girdi nereden gelir) -> geçtiği yerler (dosya:satır) -> tehlikeli işlem (dosya:satır). Sır ise yalnız konum ve tür.
- **Kötüye kullanım adımları**: 1) … 2) … 3) … (saldırganın somut adımları; yalnız okuyarak çıkarılan, çalıştırılmamış)
- **Ön koşullar**: <saldırının gerektirdiği hesap, ayar, kurban eylemi; yoksa "yok">
- **Etki**: saldırgan ne elde eder (1-2 cümle)
- **Öneri (uygulanmaz; yalnız öneri)**: <ne değişmeli; kod örneği kısa; hiçbir şey uygulanmaz>
```

Playbook alanlarından değişenler: `Remediation` -> `Öneri (uygulanmaz; yalnız öneri)`; `Evidence` -> `Kanıt (veri akışı)`; `Location` -> `Konum (dosya:satır)`; `OWASP Ref` -> `Kaynak (kimlikler)`; `Impact` -> `Etki`; `Confidence: HIGH/MEDIUM/LOW` -> `Güven`; `ID`, `CVE`, `OpenCRE`, `CWE` ayrı alanları çıkarıldı (CWE ve diğer listeler `Kaynak (kimlikler)` içinde); `Kötüye kullanım adımları` eklendi (Playbook "Explain the attack scenario concretely"); `Ön koşullar` eklendi (önemi belirleyen engeller görünsün; bizim eklememiz).

## Rapor biçimi

Rapor şu bölümlerle, bu sırayla yazılır. Başta tarih, hedef (depo/PR/modül), düzey (`hafif` | `derin`) ve inceleme türü (tüm depo | fark | hedefli), incelenen commit (kaydedilmemiş değişiklik varsa belirtilir) ve tarama durumu bulunur: `TAM` ya da `EKSİK` + nedenler (çalışmayan inceleyici, alınmamış oy, tur sırasında değişen kod). EKSİK rapor temiz sonuç sayılmaz.

1. **Özet**: kaç bulgu (önem sınıfına göre sayı tablosu), en yüksek önemli bulgu, 2-3 cümle genel durum; varsa ortak kök neden grupları (aynı eksik denetime dayanan bulgular).
2. **Bulgular**: yukarıdaki biçimde; önemden azalan sırayla (kritik, önemli, küçük). Hiç yoksa: "Doğrulamayı geçen bulgu yok." Raporda her bulgunun `Güven` satırından sonra tur yöneticisi şu iki satırı ekler (ajanlar yazmaz): `- **Bulan**: inceleyici | ikinci bakış | liste | önceki rapor` ve `- **Doğrulama**: <oy sayısı> oy, <DOĞRU sayısı> DOĞRU (oy-say)`; doğrulayıcıya gitmeyen bulguda (`[gitleaks]`) `- **Doğrulama**: doğrulayıcıya gitmez` (test dosyasındaki anahtarda tek doğrulayıcının sonucu ya da `bakılmadı`). Ortak nedenli bulguda ayrıca `- **Ortak kök neden**: <neden> (bkz. Özet)`. Fikir: claude-security raporu her bulguda oy dökümünü gösterir (`scripts/lib/report.py`); metin bizim.
3. **Kapsam** (TEK bölüm; iki alt başlık):
   - Konu kontrolü: incelenen dosyalar/parçalar ve liste ajanının tablosu `| Konu / paket maddesi | Sonuç (aday-N / YOK / doğrulanamadı) | Not/kanıt |` (9 konu + seçilen ek paket maddeleri; son satır `Liste dışı`: hiçbir konuya uymayan adaylar). Liste ajanı dönmediyse "konu tablosu yok".
   - İncelenmeyen: neden (erişim yok, kapsam dışı, gizli dosya, uygulanmayan adım: "uygulanmaz, çünkü …"). Gerekçesiz atlama yoktur.
4. **Gözlemler**: en başta karar verilemeyen adaylar (elenmedi, elle bakılmalı); sonra doğrulamayı geçmeyen adaylar, bulgu sayılmayanlar (`inceleme-proseduru.md`) ve bilgilendirme niteliğindekiler; her biri tek satır, konumuyla. Sır değeri yok.
5. **İyi olanlar**: yerinde olan güvenlik kontrolleri (Playbook "Positive Observations"); konumuyla.
6. **Elle kontrol listesi**: kodda görünmeyen ve kullanıcının kontrol edeceği maddeler (`secim-rehberi.md` "Elle kontrol listesi" bölümünden projeye uyanlar); her biri soru biçiminde, kaynağıyla.

Kullanıcıya Kapsam'daki durumlar özetlenir; rapor dışında ek açıklama yapılmaz.

## Örnek (uydurma, genel)

```markdown
### Yönetici uç noktası çağıranın rolünü denetlemiyor
- **Önem**: kritik
- **Güven**: yüksek
- **Konum (dosya:satır)**: src/api/admin.ts:42
- **Kaynak (kimlikler)**: CWE-862 · A01:2025
- **Kanıt (veri akışı)**: istek -> src/api/router.ts:10 (yetki ara katmanı bu yola bağlı değil) -> src/api/admin.ts:42 (kullanıcı silme)
- **Kötüye kullanım adımları**: 1) Sıradan hesapla oturum aç. 2) Yönetici yoluna istek at. 3) Başka kullanıcıyı sil.
- **Ön koşullar**: sıradan bir hesap
- **Etki**: Herhangi bir oturumlu kullanıcı yönetici işlemi yapar.
- **Öneri (uygulanmaz; yalnız öneri)**: Yola rol denetimi ara katmanını bağla.
```

Not: örnek biçimi gösterir (kimlikler gerçektir, kod uydurmadır); gerçek raporda kimlikler `konular.md` ve `standartlar/` dosyalarından alınır.
