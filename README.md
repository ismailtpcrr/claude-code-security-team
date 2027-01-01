# Güvenlik turu

Claude Code için güvenlik inceleme ekibi; Gemini (Antigravity CLI), Codex ve OpenCode için bağlantı dosyaları da vardır. Projeyi okur, yalnız o projeye uyan konuları denetler, tek rapor yazar. Kodu değiştirmez, düzeltme yapmaz.

## Hızlı başlangıç

Gereken: Node.js, git ve bu araçlardan biri: Claude Code, Gemini (Antigravity CLI, `agy`), Codex ya da OpenCode (`opencode`).

```bash
git clone https://github.com/ismailtpcrr/claude-code-security-team.git
node claude-code-security-team/kur.mjs /projenin/klasoru
```

Sonra kendi projende yapay zekâ aracını aç ve yaz:

| Araç | Komut | Durum |
| --- | --- | --- |
| Claude Code | `/guvenlik-turu dal` | Önceki sürümde tam tur denendi; 2027-01-01 sürümünde henüz denenmedi |
| Gemini (`agy`) | `/guvenlik-turu dal` | Bağlantı denendi, tam tur denenmedi |
| OpenCode (`opencode` v2) | `/guvenlik-turu dal` | Bağlantı denendi, tam tur denenmedi |
| Codex | önce `/hooks` ile kancaya güven ver, sonra `$guvenlik-turu dal` | Henüz denenmedi, resmî belgelere göre yazıldı |

Tek komut yeter: başta bir kez onayını ister, sonra rapora kadar durmaz. Projeni de kendisi tanır ve profilini `.claude/guvenlik/profil.md` dosyasına yazar; yanlış bir şey görürsen o dosyayı düzelt ve satırın sonuna `(kullanıcı kararı)` ekle (sonraki turlarda korunur). Turlar kendi aboneliğinin kullanım hakkından harcar: `dal hafif` en ucuzu, `tam` çok pahalı olabilir.

Betik yalnız dosya kopyalar. Var olan ayar dosyalarını silmez, eksik kayıtları ekler. Yalnız bir araç için kurmak istersen sonuna adını yaz: `claude`, `gemini`, `codex` ya da `opencode`. Güncellemek için `git pull` yapıp betiği yeniden çalıştır. Windows'ta denenmedi.

**English:** A security review team for AI coding tools. It reads your code, verifies each finding and writes one report; it never changes your code. Install with the two commands above (they only copy files), then run `/guvenlik-turu dal` in Claude Code, Antigravity CLI, or OpenCode (v2), or `$guvenlik-turu dal` in Codex (trust the hook with `/hooks` first). Scopes: `dal` = current branch, `commit` = last commit, `<folder>`, `tam` = whole repo. Levels: `derin` = deep (default), `hafif` = light and cheap. Instructions and reports are in Turkish. The Codex connection has not been tested yet.

## Nasıl çalışır

1. **Tanıcı** projeyi okur, profili `.claude/guvenlik/profil.md` dosyasına yazılır (her turun başında yenilenir; Claude Code'da ucuz modelle). Neyi dışarıda bıraktığı raporda nedeniyle yazar.
2. **Harita** (yalnız `tam` ya da klasörde `derin`) kodu en çok 6 parçaya böler, her parçaya tehdit notu yazar. `dal` ve `commit`te harita yoktur: `derin`de değişen dosyalar 25'erlik gruplara bölünür (en çok 6). Adı `test` ya da `build` gibi olan klasörlerin gerçek uygulama kodu olup olmadığına da bakar (harita yoksa buna inceleyici bakar).
3. **İnceleyici** (`hafif`: tek inceleyici; `derin`: parça ya da grup başına bir) claude-security'nin araştırmacısı gibi listesiz arar: girdiyi tehlikeli noktaya kadar izler (enjeksiyon, kimlik ve yetki, bellek, kripto ve sırlar, ve her tür açık).
4. **Son inceleyici** (yalnız `derin`, bir tane). `tam` ve klasörde *ikinci bakış*: yarım kalan şüphelere, okunmayan dosyalara, bulunan açıkların çevresine, parçaların sınırlarına ve test dosyalarında unutulmuş sırlara bakar. `dal` ve `commit`te *dışarı bakış*: değişikliğin, onu çağıran ve yazdığı veriyi okuyan öteki kodda neyi bozduğuna bakar.
5. **Liste** (sonda, tek ajan) bizim farkımızdır: bulunan adayları görür, 9 ortak konuyu ve projeye uyan ek paketleri (API, LLM, ajan/MCP, mobil, C/C++, CI) tek tek kapatır, yalnız yeni adayları yazar. Bulduklarını doğrulayıcılar da denetler, ama raporun sonundaki ayrı "Ek liste kontrolü" bölümünde durur: ana bulguları, sayıları ve tarama durumunu değiştiremez, bulunmuş bir adaya "yanlış" diyemez. Çıkarılırsa yalnız bu adım düşer.
6. **Doğrulayıcı** her adayı yeniden izler; "doğru" demek için dört soruya kodda kanıtlı "evet" gerekir (kod bunu yapıyor mu, üründe mi, güvenilmeyen biri ulaşabiliyor mu, saldırgan yeni bir şey kazanıyor mu). Küçük dışındaki adaylara önce 2 doğrulayıcı bakar; üçüncü bir oy sonucu değiştirebilecekse 3. çağrılır. Oyları bir betik (`oy-say.mjs`) sayar; en az 2 "doğru" alan rapora girer (küçük adaylarda tek doğrulayıcı). Kararı okunamayan bir dosya engellediyse aday elenmez, raporda "elle bakılmalı" başlığında durur ve tarama EKSİK sayılır. Aynı hatadan doğan adaylar tek bulguda toplanır, yolları altında yazar.
7. Ayrıca: `npm audit` (paket açıkları), `gitleaks` (git geçmişinde sızmış sır, kuruluysa; bulunanın gerçek bir anahtar olup olmadığına bir doğrulayıcı bakar, emin olunamayan silinmez) ve git'e girmiş `.env`/anahtar dosyaları ve profilde gizli yazılan dosyalar için uyarı (dosya açılmaz). Bunlar raporda "Araç kayıtları" bölümündedir, bulgu sayısına girmez.

Önem dört basamaktır: `kritik` (ağır, önünde engel yok), `ciddi` (ağır, tek engel var), `önemli`, `küçük`. Claude Code'da ajanlar senin oturumunun modeliyle, `medium` düşünme düzeyinde çalışır; yalnız tanıcı daha ucuz bir model kullanır. Öteki araçlarda tanıcıya ayrı model ayarlanmamıştır; `medium` ayarı Codex'te de vardır, Gemini ve OpenCode'da yoktur.

Aynı kapsamda (`tam` ya da aynı klasör) yeniden tur yaptığında önceki raporun bulgularından kodu değişmemiş olanlar yeniden doğrulanır (claude-security'deki gibi). Raporda olmayan bir bulgu düzelmiş sayılmaz; düzelttiğini kontrol etmek için o kodu yeniden incelet.

Kayıt işlerini model değil betikler yapar (claude-security'deki gibi): dosya listesi ve başlangıç kaydı (`baslat.mjs`), adayların toplanması ve birleştirilmesi (`adaylar.mjs`), okunmayan dosyaların hesabı (`kapsam-say.mjs`), oyların sayımı (`oy-say.mjs`), raporun bulgular, sayılar ve sabit satırlar kısmı ve turun sonunda sırların temizlenmesi (`rapor.mjs`). Raporun başında tarama durumu yazar: `TAM` ya da `EKSİK` ve nedeni (yapılmamış parça, kimseye verilmeyen dosya, okunamayan ya da kaybolan aday, alınmamış oy, tur sırasında değişen kod); okunmayan dosyaların adları da raporda yazar. EKSİK rapor temiz sonuç sayılmaz. Tur sürerken kodu ve dalı değiştirme. Sırlar kalıpla gizlenir, garanti değildir: raporu paylaşmadan önce oku. Yapay zekâ her turda biraz farklı sonuç verebilir. Rapor `.claude/guvenlik/raporlar/<tarih>-<saat>-<kapsam>/rapor.md` dosyasındadır; her tur ayrı klasördür.

## Kurulum

Gereken: bilgisayarda Node.js (kancalar ve betikler `node` ile çalışır; `node --version` ile bak). Node yoksa kancalar çalışamaz ve tur komutları engellenir.

Gereken: Claude Code 2.1.271 ya da üstü (`claude --version` ile bak). Ajanlardaki `omitClaudeMd` alanı (ajan projenin CLAUDE.md dosyalarını yüklemeden başlar) bu sürümde belgelenmiştir.

Proje klasörüne güven vermiş olmalısın (Claude Code klasörü ilk açışta sorar): Anthropic belgesine göre proje ajanlarının kancaları ancak güvenilen çalışma alanında çalışır.

Kurulumu `kur.mjs` yapar (bkz. Hızlı başlangıç). Elle kurmak istersen bu klasördeki `.claude/` içeriğini projenin `.claude/` klasörüne kopyala; `settings.local.json` ve `guvenlik/` klasörü varsa onları kopyalama (kişisel izinler ve bu deponun kendi raporları).

`.claude/settings.json` gizli dosyaları korur: Claude'un `.env`, anahtar ve kimlik bilgisi dosyalarını okumasını yasaklayan bir liste (`permissions.deny`). Liste ana oturumda da güvenlik ajanlarında da geçerlidir. Tur sırasında aynı dosyalar git ile de okunamaz: kancalar `git show HEAD:.env` gibi gizli dosya yolu geçen git komutlarını ve dosya adı verilmeden içerik basan komutları (ör. düz `git diff`) reddeder. Yalnız profilinde (`.claude/guvenlik/profil.md`, `Gizli dosyalar`) gizli yazan dosya (ör. `sirlar/prod.txt`) da git ile okunamaz; ama Claude'un onu doğrudan açmasını bir kural değil, ajanlara verilen talimat önler: kesin yasak istiyorsan `permissions.deny` listesine `Read(sirlar/**)` gibi bir satır ekle. Projede zaten bir `.claude/settings.json` varsa `kur.mjs` eksik satırları ekler; elle kuruyorsan üzerine yazma, buradaki `deny` satırlarını kendi dosyandaki `permissions.deny` listesine ekle:

```json
{
  "permissions": {
    "allow": ["(senin var olan kuralların aynen kalır)"],
    "deny": ["Read(**/.env)", "Read(**/.env.*)", "Read(**/*.pem)", "... (buradaki settings.json'daki satırların hepsi)"]
  }
}
```

Bu liste yalnız Claude'un dosya okuma araçlarını durdurur; bazı kabuk komutları yine okuyabilir. En sağlamı sırları depoda ve git geçmişinde tutmamaktır (claude-security README'si de aynısını önerir). `.env.example` gibi örnek dosyalar da bu listeye takılır; ajanlar ayar adlarını koddan öğrenir.

### Gemini (Antigravity CLI), Codex ve OpenCode

Asıl sistem yine `.claude/` içindedir; `.agents/`, `.codex/` ve `.opencode/` klasörlerindeki küçük dosyalar bu araçları oraya yönlendirir. Claude Code'un kurulu olması gerekmez. Klasör adlarını araçlar belirler:

| Araç | Beceri | Ajanlar | Kanca |
| --- | --- | --- | --- |
| Gemini (`agy`) | `.agents/skills/` | `.agents/agents/` | `.agents/hooks.json` |
| Codex | `.agents/skills/` (Gemini ile ortak) | `.codex/agents/` | `.codex/hooks.json` |
| OpenCode | `.opencode/skills/` | `.opencode/agents/` | `.opencode/plugins/` |

Kaynak: [Antigravity](https://antigravity.google/docs/skills) ve [Codex](https://learn.chatgpt.com/docs/build-skills) belgeleri.

1. `kur.mjs` kullanmıyorsan: `.claude/` ile birlikte, Gemini için `.agents/`, Codex için hem `.agents/` hem `.codex/`, OpenCode için `.opencode/` klasörünü projene kopyala. Projede zaten `hooks.json` varsa üzerine yazma, içindeki kaydı ekle (OpenCode `opencode.json` gerektirmez; `.opencode/plugins/guvenlik-turu.js` kendiliğinden yüklenir).
2. Aracı proje kökünde aç; klasöre ve kancalara güven ver (Codex kancayı sen onaylamadan çalıştırmaz: `/hooks`).
3. Turu başlat: `agy` ve `opencode`da `/guvenlik-turu dal`, Codex'te `$guvenlik-turu dal`. Bitince yeni konuşma aç (OpenCode'da `/new`).

Farklar:
- Tur, kancanın çalıştığını ilk komutta sınar; `KORUMA KAPALI` yazarsa başlamaz. `agy` ve Codex'te kanca çökerse araç komutu geçirir (Claude Code'da durur), yani koruma Claude Code'dakinden zayıftır. OpenCode v2'de eklenti (`tool.execute.before`) hata fırlatarak aracı durdurur ve alt ajan oturumlarını (`parentID`) kök oturuma bağlar; ancak eklenti hiç yüklenmezse yine `basla` uyarısına güvenilir.
- `settings.json`'daki gizli dosya listesi yalnız Claude Code'da her zaman geçerlidir; bu araçlarda aynı dosyalar tur sırasında kanca üzerinden (OpenCode'da ek olarak alt ajan izinleriyle) korunur.
- Antigravity CLI 1.6.3'te bağlantı denendi (2026-12-24), OpenCode 2.6.7'de bağlantı denendi (2026-12-26): beceri/komut, ajan çağırma ve koruma çalışıyor; tam bir tur henüz yapılmadı. OpenCode bağlantısı v2 eklenti API'sini kullanır (v1'de çalışmaz). Codex bağlantısı yalnız resmî belgelere göre yazıldı, Codex'te hiç denenmedi. Modeller farklı olduğu için sonuçlar da farklı olabilir.

Testler: `node --test kur.testi.mjs .claude/hooks/*.testi.mjs .claude/skills/guvenlik-turu/scripts/*.testi.mjs`

## Kullanım

`/guvenlik-turu` ve ardından kapsam:

| Komut | Ne inceler | Varsayılan düzey |
| --- | --- | --- |
| `dal` | Ana daldan bu yana değişen kod (commit edilmemiş değişiklikler, yeni ve silinen dosyalar dahil) + onu kullanan kod (en çok 30 dosya) | `derin` |
| `commit` | Yalnız son commit (ve commit edilmemiş değişiklikler) + onu kullanan kod (en çok 30 dosya) | `derin` |
| `<klasör>` | O klasör + onu kullanan kod | `derin` |
| `tam` | Bütün proje | `derin` |
| `devam` | Yarım kalan turu sürdürür (raporu yazılmış ama EKSİK kalmış olan dahil) | — |

Kapsam *nereye* bakılacağını, düzey *ne kadar ayrıntılı* bakılacağını seçer:

| Düzey | Nasıl çalışır | Ne zaman |
| --- | --- | --- |
| `derin` | İş parçalara ya da gruplara bölünür, her birine bir inceleyici bakar, sonda bir inceleyici daha bakar | Varsayılan; birleştirmeden ya da yayından önce |
| `hafif` | Tek inceleyici bakar; daha ucuzdur, daha çok şey kaçırabilir | Küçük değişiklikte hızlı kontrol |

Tanıcı, liste ve doğrulayıcı iki düzeyde de çalışır. ("Ne zaman" sütunu bizim önerimizdir, kaynaksız.) Düzeyi kapsamdan sonra yaz: `dal hafif`, `src/api hafif`. Değişikliğin yalnız bir klasörü için: `dal --klasor src/api`. Kapsam yazmazsan seçenekleri boyutlarıyla gösterip birini önerir. Onay sorusunda istersen projenle ilgili bir not ya da en çok 10 dosya yolu verebilirsin. En çok 5 dosyalık klasörde `derin` istesen de tek inceleyici çalışır. Bilgisayarındaki o anki kod incelenir: commit ya da `git add` gerekmez; `.gitignore`'daki dosyalar (ör. `.env`) incelenmez. Tur bitince `/clear` yaz (tur kapısı normal işleri engeller).

Projeye özel her şey projenin `.claude/guvenlik/` klasörüne yazılır (profil, raporlar); bu klasördeki sistem genel kalır. Tur her rapor klasörüne kendiliğinden (`baslat.mjs`) bir `.gitignore` koyar; raporlar açıkların ayrıntısını taşıdığı için commit'e girmez. Bir raporu depoda tutmak istersen o klasördeki `.gitignore`'u sil.

## Kaynaklar ve lisanslar

Bu proje Anthropic'in resmî ürünü değildir; Claude Code için yazılmış bağımsız bir topluluk projesidir. Google ve OpenAI ile de bağlantısı yoktur.

- **Kod** (`kur.mjs`, `kur.testi.mjs`, `.claude/hooks/*.mjs`, `.agents/hooks.json`, `.codex/hooks.json`, `.opencode/plugins/*.js`, `.claude/skills/guvenlik-turu/scripts/*.mjs`, `.claude/settings.json`): MIT, bkz. `LICENSE`.
- **Metinler** (ajanlar, beceriler, konu listesi, standart özetleri, README): CC BY-SA 4.0, bkz. `LICENSE-CC-BY-SA-4.0.txt`. Bunları değiştirip paylaşırsan aynı lisansla paylaşmalı ve kaynağı belirtmelisin.

Dayanılan kaynaklar: OWASP Top 10, API Security Top 10, LLM ve Agentic Top 10, MASVS, CI/CD Top 10, Cheat Sheet Series (CC BY-SA 4.0); OWASP Secure Agent Playbook (CC BY 4.0); MITRE CWE Top 25 (CWE kullanım koşulları, © The MITRE Corporation). Çalışma biçiminin fikri Anthropic'in claude-security eklentisinden gelir; metni ya da kodu kopyalanmadı. Sürümler, adresler ve ayrıntı: `.claude/skills/guvenlik-bilgi/reference/kaynaklar.md`.
