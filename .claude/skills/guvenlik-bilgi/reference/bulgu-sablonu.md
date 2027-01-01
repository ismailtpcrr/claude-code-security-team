# Bulgu ve rapor şablonu

- Atıf: Bulgu alanları OWASP Secure Agent Playbook'taki `plugins/code-security-skills/templates/finding.md` ve `templates/report.md` şablonlarının uyarlamasıdır. Kaynak: https://github.com/OWASP/secure-agent-playbook @ 65d4efd2cd0b081d52101e9708792b944e4ddebb . Lisans: CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). © OWASP Foundation. Değişiklikler: Türkçe, alan kümesi bu sisteme göre değiştirildi (konu + kimlik alanı esas; CRE/CVE/ID alanları çıkarıldı; önem ve güven ölçekleri değiştirildi; Kapsam, Gözlemler, Elle kontrol listesi eklendi).
- İndirme tarihi: 2026-12-05. Bu dosya CC-BY-SA-4.0 ile uyumlu biçimde atıfla paylaşılır.

## İçindekiler

- Sabit değerler
- Bulgu biçimi
- Rapor biçimi
- Örnek (uydurma, genel)

## Sabit değerler

- Önem (tam bu dört sözcük): `kritik` / `ciddi` / `önemli` / `küçük`. Playbook'un CRITICAL / HIGH / MEDIUM / LOW basamaklarının karşılığıdır (claude-security de aynı dördü kullanır, `workflows/scan.js`).
  - `kritik`: etkisi ağır ve önünde engel yok: ağdan, hesapsız, kurban gerekmeden. Ör. hesapsız uzaktan kod çalıştırma, kimlik doğrulamayı tümden atlatma, toplu veri sızıntısı (Playbook CRITICAL: "Remote code execution, full system compromise, mass data breach").
  - `ciddi`: etkisi ağır, yolu gerçekçi, ama önünde BİR gerçek engel var (oturum açmak, kurbanın bir tıklaması, belgelenmiş ama varsayılan olmayan bir ayar, aşılacak bir koruma). Ör. sıradan hesapla yetki yükseltme ya da başkasının verisine ulaşma (Playbook HIGH: "Privilege escalation, significant data exposure, auth bypass").
  - `önemli`: etkisi sınırlı gerçek açık ya da ağır etkili ama birden çok zor koşul isteyen açık (Playbook MEDIUM: "Limited data exposure, requires user interaction or specific conditions"). Saldırgana yarayan bilgi ifşası ve kullanıcı adı sayımı da buradadır (fikir: claude-security `agents/scan-verifier.md`; Playbook bunu LOW sayar, bilerek ayrıldık).
  - `küçük`: ulaşılabilen ama etkisi çok düşük ya da çok zor kullanılan açık, yanlış yapılandırma (Playbook LOW: "minor misconfigurations"). Saldırısı gösterilemeyen sertleştirme eksiği bulgu değildir (`inceleme-proseduru.md` "Bulgu olmayanlar").
  - Hizmeti durdurma: hesapsız biri herkesin kullandığı hizmeti az istekle durdurabiliyorsa `kritik`, sıradan hesapla durdurabiliyorsa `ciddi`; yavaşlatma, çok istek ya da özel koşul gerektiren durdurma `önemli` (bizim kararımız, kaynaksız).
  - Yalnız okuyabilen SQL enjeksiyonu: saldırgan, uygulamanın veritabanı bağlantısının gördüğü her tabloyu okur; yalnız okuması ne engeldir ne de etkiyi küçültür. Depodaki şemada az veri görünse de en az `ciddi`dir (depo canlı veriyi göstermez); kod parola, belirteç ya da kişisel veri tutulduğunu gösteriyorsa ve engel yoksa `kritik`. Dışarıdan alınamayan bir hesap istiyorsa ve tek kazancı başkalarının oturum ya da belirteçleriyse de `ciddi`. Daha aşağısı için kodda en az iki engel gösterilmelidir (fikir: claude-security `agents/scan-verifier.md`; metin bizim).
  - Playbook'un INFORMATIONAL sınıfı bu sistemde bulgu değil, "Gözlemler" satırıdır.
- Önem iki soruyla seçilir:
  1. Sömürülebilirlik: kim saldırabilir (oturumsuz ziyaretçi mi, yetkili kullanıcı mı), nereden (ağdan mı, yerel/fiziksel erişimle mi) ve hangi engeli aşması gerekir (ön koşul, kurbanın bir şey yapması, varsayılan olmayan ayar, aşılacak koruma)?
  2. Etki: saldırgan ne kazanır (veriyi okumak, değiştirmek, hizmeti durdurmak; tek kayıt mı, toplu mu)?
  - Engel arttıkça önem düşer: hiç engel yoksa `kritik`, tek engel `ciddi`, birden çok engel ya da yalnız yüksek yetkili birinin yapabildiği saldırı `önemli`. Etki her yönüyle sınırlıysa `ciddi` olamaz. Test, örnek ya da hata ayıklama yolundaki kod nadiren `önemli`nin üstündedir. İki basamak arasında kalınca DÜŞÜK olan seçilir: yanlış bir `kritik` okuru, temkinli bir derecelendirmeden daha çok yanıltır.
  - Kaynak: sömürülebilirlik (saldırı vektörü, karmaşıklık, saldırı koşulları, gereken yetki, kullanıcı etkileşimi) ile etkinin ayrı ölçülmesi FIRST CVSS v4.0 belirtiminden (https://www.first.org/cvss/v4.0/specification-document); "arada kalınca düşüğü seç" kuralı claude-security `agents/scan-verifier.md`'den fikir. Metin bizim.
- Güven (tam bu üç sözcük): `düşük` / `orta` / `yüksek` (tanımları: `inceleme-proseduru.md` "Güven"). Rapora girmeyi güven değil doğrulayıcı oyları belirler (`oy-say.mjs`).
- Konu kontrolü sonucu (yalnız liste ajanı yazar; her konu ve paket maddesi için, raporun "Ek liste kontrolü" bölümünde): `aday-N`, `yeni-K` ya da `YOK — <tek satır neden>`. Kodda görünmeyen (panel ayarı, çalışma zamanı) için `YOK` yerine `doğrulanamadı — <neden>`; tahminle `YOK` yazılmaz.
- Sır değerleri hiçbir yere yazılmaz: yalnız `dosya:satır` ve sır türü (ör. "API anahtarı", "veritabanı parolası").
- Bir bulgunun kaynağı: koddaki zayıflığın en belirgin TEK CWE'si (fikir: claude-security `agents/scan-researcher.md`) + varsa diğer kimlikler (Top 10:2025, paket kimliği: API, LLM, ASI, MASVS, CICD-SEC). Konu numarasını ve paket kimliklerini yalnız liste ajanı yazar (`konular.md`, paket dosyaları); inceleyici CWE'yi kendi bilgisinden, Top 10 kimliğini gerekirse `standartlar/top10-2025.md`'den alır.

## Bulgu biçimi

Her bulgu bu alanlarla, sırayla yazılır. Alan adları aynen kullanılır.

```markdown
### <başlık: kısa, somut; ne, nerede>

- **Önem**: kritik | ciddi | önemli | küçük
- **Güven**: düşük | orta | yüksek
- **Konum (dosya:satır)**: <göreli yol:satır> (birden çok ise virgülle)
- **Alıntı**: `<Konum'daki ilk satırın aynısı, tek satır; sır içeriyorsa "yok (sır)">`
- **Kaynak (kimlikler)**: <CWE-nnn> · <Top10 A0x:2025, varsa> · <paket kimliği ve Konu n, yalnız liste ajanının adayında; ör. API1:2023, Konu 1>
- **Kanıt (veri akışı)**: kaynak (girdi nereden gelir) -> geçtiği yerler (dosya:satır) -> tehlikeli işlem (dosya:satır). Sır ise yalnız konum ve tür.
- **Kötüye kullanım adımları**: 1) … 2) … 3) … (saldırganın somut adımları; yalnız okuyarak çıkarılan, çalıştırılmamış)
- **Ön koşullar**: <saldırının gerektirdiği hesap, ayar, kurban eylemi; yoksa "yok">
- **Etki**: saldırgan ne elde eder (1-2 cümle)
- **Öneri (uygulanmaz; yalnız öneri)**: <ne değişmeli; kod örneği kısa; hiçbir şey uygulanmaz>
```

`Konum`: tehlikeli işlemin satırı. Kimlik ya da yetki denetimi hiç yoksa, denetimi olmayan yönlendirme ya da işleyici satırı (iki ajan aynı eksiği iki ayrı satırda yazmasın). Silinen satır için `dosya:satır (silindi)`. `Alıntı`: `adaylar.mjs` satır numarasını bu metnin dosyadaki en yakın yerine göre düzeltir. Aynı satırı gösteren iki aday betikte tek aday olur ve `- **Ayrıca bildirilen**` satırı eklenir; bunu ajanlar yazmaz. (fikir: claude-security `agents/scan-researcher.md`, `scripts/lib/source.py`, `workflows/scan.js`; metin bizim)

Playbook alanlarından değişenler: `Remediation` -> `Öneri (uygulanmaz; yalnız öneri)`; `Evidence` -> `Kanıt (veri akışı)`; `Location` -> `Konum (dosya:satır)`; `OWASP Ref` -> `Kaynak (kimlikler)`; `Impact` -> `Etki`; `Confidence: HIGH/MEDIUM/LOW` -> `Güven`; `ID`, `CVE`, `OpenCRE`, `CWE` ayrı alanları çıkarıldı (CWE ve diğer listeler `Kaynak (kimlikler)` içinde); `Kötüye kullanım adımları` eklendi (Playbook "Explain the attack scenario concretely"); `Alıntı` eklendi; `Ön koşullar` eklendi (önemi belirleyen engeller görünsün; bizim eklememiz).

## Rapor biçimi

Rapor şu bölümlerle, bu sırayla yazılır. Başta tarih, hedef (depo/PR/modül), düzey (`hafif` | `derin`) ve inceleme türü (tüm depo | fark | hedefli), incelenen commit (kaydedilmemiş değişiklik varsa belirtilir) ve tarama durumu bulunur: `TAM` ya da `EKSİK` + nedenler (çalışmayan inceleyici, yapılmamış parça, kimseye verilmeyen dosya, okunamayan ya da kaydedilmemiş aday, alınmamış oy, tur sırasında değişen kod). EKSİK rapor temiz sonuç sayılmaz.

1. **Özet**: kaç bulgu (önem sınıfına göre sayı tablosu), en yüksek önemli bulgu, 2-3 cümle genel durum; varsa kaç adayın ortak nedenle tek bulguda toplandığı, araç kayıtlarının sayısı ve listenin doğrulanmış bulgu sayısı (tek satır, tabloya girmez).
2. **Bulgular**: yukarıdaki biçimde; önemden azalan sırayla (kritik, ciddi, önemli, küçük). Hiç yoksa: "Doğrulamayı geçen bulgu yok." Raporda her bulgunun `Güven` satırından sonra rapor betiği şu iki satırı ekler (ajanlar yazmaz): `- **Bulan**: inceleyici | ikinci bakış | dışarı bakış | önceki rapor` (liste bölümünde `liste` ya da `önceki rapor (liste)`) (birden çok ajan bildirdiyse sayısıyla) ve `- **Doğrulama**: <oy sayısı> oy, <DOĞRU sayısı> DOĞRU (oy-say)`. Karar bir proje belgesine rağmen verildiyse `- **Belge**` satırı. Aynı hatadan doğan adaylar TEK bulgudur: en yüksek önemi alır, `- **Ortak kök neden**` ve altında öteki yollar (yer, önem, oy, kanıt, etki) yazılır (fikir: claude-security `workflows/scan.js`). Fikir: claude-security raporu her bulguda oy dökümünü gösterir (`scripts/lib/report.py`); metin bizim.
3. **Araç kayıtları**: ajanların değil hazır araçların bulduğu, sayı tablosuna girmeyen kayıtlar: git'e girmiş gizli dosyaların adları (açılmaz), `[gitleaks]` kayıtları (`- **Doğrulama**` tek doğrulayıcının sonucu ya da `bakılmadı`), paket denetimi özeti (bizim eklememiz, kaynaksız).
4. **Kapsam** (TEK bölüm; iki alt başlık: İncelenmeyen, Notlar):
   - İncelenmeyen: neden (erişim yok, kapsam dışı, gizli dosya, uygulanmayan adım: "uygulanmaz, çünkü …"). Gerekçesiz atlama yoktur.
5. **Gözlemler**: en başta incelemeyi yönlendirmeye çalışan metinler ("burayı atla" gibi) ve karar verilemeyen adaylar (elenmedi, elle bakılmalı); sonra doğrulamayı geçmeyen adaylar (yalnız bir belgeye dayanarak elendiyse yazılır), bulgu sayılmayanlar (`inceleme-proseduru.md`) ve bilgilendirme niteliğindekiler; her biri tek satır, konumuyla. Sır değeri yok.
6. **İyi olanlar**: yerinde olan güvenlik kontrolleri (Playbook "Positive Observations"); konumuyla.
7. **Elle kontrol listesi**: kodda görünmeyen ve kullanıcının kontrol edeceği maddeler (`secim-rehberi.md` "Elle kontrol listesi" bölümünden projeye uyanlar); her biri soru biçiminde, kaynağıyla.
8. **Ek liste kontrolü (ayrıca bakılabilir)**: yalnız liste ajanından gelenler. Ana bulguları, sayıları ve tarama durumunu değiştirmez (kullanıcı kararı 2027-01-01; bizim farkımız, kaynaksız). Sırayla: doğrulamayı geçen bulgular (2. maddedeki biçimde), doğrulanmayanlar, ana adaylarla aynı satır için yazdıkları, Konu kontrolü tablosu `| Konu / paket maddesi | Sonuç (aday-N / YOK / doğrulanamadı) | Not/kanıt |` (9 konu + seçilen ek paket maddeleri; son satır `Liste dışı`: hiçbir konuya uymayan adaylar), notları (ipuçları için görüşü, gözlemleri, incelemedikleri). Liste ajanı dönmediyse ya da hiç çalışmadıysa bunu yazan tek satır.

Kullanıcıya Kapsam'daki durumlar özetlenir; rapor dışında ek açıklama yapılmaz.

## Örnek (uydurma, genel)

```markdown
### Yönetici uç noktası çağıranın rolünü denetlemiyor
- **Önem**: ciddi
- **Güven**: yüksek
- **Konum (dosya:satır)**: src/api/admin.ts:42
- **Alıntı**: `router.delete('/users/:id', silKullanici);`
- **Kaynak (kimlikler)**: CWE-862 · A01:2025
- **Kanıt (veri akışı)**: istek -> src/api/router.ts:10 (yetki ara katmanı bu yola bağlı değil) -> src/api/admin.ts:42 (denetimsiz yol, kullanıcı siler)
- **Kötüye kullanım adımları**: 1) Sıradan hesapla oturum aç. 2) Yönetici yoluna istek at. 3) Başka kullanıcıyı sil.
- **Ön koşullar**: sıradan bir hesap
- **Etki**: Herhangi bir oturumlu kullanıcı yönetici işlemi yapar.
- **Öneri (uygulanmaz; yalnız öneri)**: Yola rol denetimi ara katmanını bağla.
```

Not: örnek biçimi gösterir (kimlikler gerçektir, kod uydurmadır); CWE ve Top 10 kimliği her adayda, konu ve paket kimliği yalnız liste ajanının adayında bulunur.
