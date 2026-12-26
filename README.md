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
| Claude Code | `/guvenlik-turu dal` | Tam tur denendi |
| Gemini (`agy`) | `/guvenlik-turu dal` | Bağlantı denendi, tam tur denenmedi |
| OpenCode (`opencode` v2) | `/guvenlik-turu dal` | Bağlantı denendi, tam tur denenmedi |
| Codex | önce `/hooks` ile kancaya güven ver, sonra `$guvenlik-turu dal` | Henüz denenmedi, resmî belgelere göre yazıldı |

İlk çağrı projeni tanır ve onayına bir profil sunar; onayladıktan sonra aynı komutu bir kez daha yaz. Turlar kendi aboneliğinin kullanım hakkından harcar: `dal` en ucuzu, `tam` çok pahalı olabilir.

Betik yalnız dosya kopyalar. Var olan ayar dosyalarını silmez, eksik kayıtları ekler. Yalnız bir araç için kurmak istersen sonuna adını yaz: `claude`, `gemini`, `codex` ya da `opencode`. Güncellemek için `git pull` yapıp betiği yeniden çalıştır. Windows'ta denenmedi.

**English:** A security review team for AI coding tools. It reads your code, verifies each finding and writes one report; it never changes your code. Install with the two commands above (they only copy files), then run `/guvenlik-turu dal` in Claude Code, Antigravity CLI, or OpenCode (v2), or `$guvenlik-turu dal` in Codex (trust the hook with `/hooks` first). Scopes: `dal` = current branch, `<folder>`, `tam` = whole repo. Instructions and reports are in Turkish. The Codex connection has not been tested yet.

## Nasıl çalışır

1. **Tanıcı** projeyi okur, profil taslağı çıkarır; sen onaylayınca `.claude/guvenlik/profil.md` yazılır.
2. **Harita** (yalnız `derin`) kodu en çok 6 parçaya böler, her parçaya tehdit notu yazar.
3. **İnceleyici** (`hafif`: tek inceleyici; `derin`: parça başına bir) claude-security'nin araştırmacısı gibi listesiz arar: girdiyi tehlikeli noktaya kadar izler (enjeksiyon, kimlik ve yetki, bellek, kripto ve sırlar, ve her tür açık).
4. **İkinci bakış** (yalnız `derin`, tek inceleyici) ilk aramanın yarım bıraktığı şüphelere, okunmayan dosyalara, bulunan açıkların çevresine ve parçaların sınırlarına bakar.
5. **Liste** (sonda, tek ajan) bizim farkımızdır: bulunan adayları görür, 9 ortak konuyu ve projeye uyan ek paketleri (API, LLM, ajan/MCP, mobil, C/C++, CI) tek tek kapatır, yalnız yeni adayları ekler. Ana akış listeye bağlı değildir; testlerde işe yaramazsa çıkarılır.
6. **Doğrulayıcı** her adayı yeniden izler; "doğru" demek için dört soruya kodda kanıtlı "evet" gerekir (kod bunu yapıyor mu, üründe mi, güvenilmeyen biri ulaşabiliyor mu, saldırgan yeni bir şey kazanıyor mu). Kritik ve önemli adaylara önce 2 doğrulayıcı bakar; ayrılırlarsa 3. çağrılır. Oyları bir betik (`oy-say.mjs`) sayar; en az 2 "doğru" alan rapora girer (küçük adaylarda tek doğrulayıcı). Karar verilemeyen aday elenmez, raporda "elle bakılmalı" başlığında durur. Aynı eksik denetime dayanan bulgular ayrı yazılır, ama Özet'te birlikte gösterilir.
7. Ayrıca: `npm audit` (paket açıkları), `gitleaks` (git geçmişinde sızmış sır, kuruluysa; test dosyasındaki anahtarın gerçek mi, uydurma mı olduğuna bir doğrulayıcı bakar).

Aynı kapsamda (`tam` ya da aynı klasör) yeniden tur yaptığında önceki raporun bulgularından kodu değişmemiş olanlar yeniden doğrulanır (claude-security'deki gibi). Raporda olmayan bir bulgu düzelmiş sayılmaz; düzelttiğini kontrol etmek için o kodu yeniden incelet.

Kayıt işlerini model değil betikler yapar (claude-security'deki gibi): dosya listesi ve başlangıç kaydı (`baslat.mjs`), okunmayan dosyaların hesabı (`kapsam-say.mjs`), oyların sayımı (`oy-say.mjs`), raporun bulgular, sayılar ve sabit satırlar kısmı ve turun sonunda sırların temizlenmesi (`rapor.mjs`). Raporun başında tarama durumu yazar: `TAM` ya da `EKSİK` ve nedeni (yarım kalan inceleme, alınmamış oy, tur sırasında değişen kod); EKSİK rapor temiz sonuç sayılmaz. Rapor `.claude/guvenlik/raporlar/<tarih>-<saat>-<kapsam>/rapor.md` dosyasındadır; her tur ayrı klasördür.

## Kurulum

Gereken: bilgisayarda Node.js (kancalar ve betikler `node` ile çalışır; `node --version` ile bak). Node yoksa kancalar çalışamaz ve tur komutları engellenir.

Gereken: Claude Code 2.1.271 ya da üstü (`claude --version` ile bak). Ajanlardaki `omitClaudeMd` alanı (ajan projenin CLAUDE.md dosyalarını yüklemeden başlar) bu sürümde belgelenmiştir.

Proje klasörüne güven vermiş olmalısın (Claude Code klasörü ilk açışta sorar): Anthropic belgesine göre proje ajanlarının kancaları ancak güvenilen çalışma alanında çalışır.

Kurulumu `kur.mjs` yapar (bkz. Hızlı başlangıç). Elle kurmak istersen bu klasördeki `.claude/` içeriğini projenin `.claude/` klasörüne kopyala; `settings.local.json` ve `guvenlik/` klasörü varsa onları kopyalama (kişisel izinler ve bu deponun kendi raporları).

`.claude/settings.json` gizli dosyaları korur: Claude'un `.env`, anahtar ve kimlik bilgisi dosyalarını okumasını yasaklayan bir liste (`permissions.deny`). Liste ana oturumda da güvenlik ajanlarında da geçerlidir. Tur sırasında aynı dosyalar git ile de okunamaz: kancalar `git show HEAD:.env` gibi gizli dosya yolu geçen git komutlarını ve dosya adı verilmeden içerik basan komutları (ör. düz `git diff`) reddeder. Projede zaten bir `.claude/settings.json` varsa `kur.mjs` eksik satırları ekler; elle kuruyorsan üzerine yazma, buradaki `deny` satırlarını kendi dosyandaki `permissions.deny` listesine ekle:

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

Asıl sistem yine `.claude/` içindedir; `.agents/`, `.codex/` ve `.opencode/` klasörlerindeki küçük dosyalar bu araçları oraya yönlendirir. Claude Code'un kurulu olması gerekmez.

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
| `dal` | Ana daldan bu yana değişen kod (commit edilmemiş değişiklikler, yeni ve silinen dosyalar dahil) + onu kullanan kod (en çok 30 dosya) | `hafif` |
| `<klasör>` | O klasör + onu kullanan kod | `hafif` |
| `tam` | Bütün proje | `derin` |
| `devam` | Yarım kalan turu sürdürür | — |

Düzeyi elle seçebilirsin: `dal derin`, `tam hafif`. Bilgisayarındaki o anki kod incelenir: commit ya da `git add` gerekmez; `.gitignore`'daki dosyalar (ör. `.env`) incelenmez. Tur bitince `/clear` yaz (tur kapısı normal işleri engeller).

Projeye özel her şey projenin `.claude/guvenlik/` klasörüne yazılır (profil, raporlar); bu klasördeki sistem genel kalır. Tur her rapor klasörüne kendiliğinden (`baslat.mjs`) bir `.gitignore` koyar; raporlar açıkların ayrıntısını taşıdığı için commit'e girmez. Bir raporu depoda tutmak istersen o klasördeki `.gitignore`'u sil.

## Kaynaklar ve lisanslar

Bu proje Anthropic'in resmî ürünü değildir; Claude Code için yazılmış bağımsız bir topluluk projesidir. Google ve OpenAI ile de bağlantısı yoktur.

- **Kod** (`kur.mjs`, `kur.testi.mjs`, `.claude/hooks/*.mjs`, `.agents/hooks.json`, `.codex/hooks.json`, `.opencode/plugins/*.js`, `.claude/skills/guvenlik-turu/scripts/*.mjs`, `.claude/settings.json`): MIT, bkz. `LICENSE`.
- **Metinler** (ajanlar, beceriler, konu listesi, standart özetleri, README): CC BY-SA 4.0, bkz. `LICENSE-CC-BY-SA-4.0.txt`. Bunları değiştirip paylaşırsan aynı lisansla paylaşmalı ve kaynağı belirtmelisin.

Dayanılan kaynaklar: OWASP Top 10, API Security Top 10, LLM ve Agentic Top 10, MASVS, CI/CD Top 10, Cheat Sheet Series (CC BY-SA 4.0); OWASP Secure Agent Playbook (CC BY 4.0); MITRE CWE Top 25 (CWE kullanım koşulları, © The MITRE Corporation). Çalışma biçiminin fikri Anthropic'in claude-security eklentisinden gelir; metni ya da kodu kopyalanmadı. Sürümler, adresler ve ayrıntı: `.claude/skills/guvenlik-bilgi/reference/kaynaklar.md`.
