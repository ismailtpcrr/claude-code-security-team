# Güvenlik turu (C+)

Claude Code için güvenlik inceleme ekibi. Projeyi okur, yalnız o projeye uyan konuları denetler, tek rapor yazar. Kodu değiştirmez, düzeltme yapmaz.

## Nasıl çalışır

1. **Tanıcı** projeyi okur, profil taslağı çıkarır; sen onaylayınca `.claude/guvenlik/profil.md` yazılır.
2. **Harita** (yalnız `derin`) kodu en çok 6 parçaya böler, her parçaya tehdit notu yazar.
3. **İnceleyici** (parça başına bir) önce girdiyi tehlikeli noktaya kadar serbestçe izler, sonra 9 ortak konuyu ve projeye uyan ek paketleri (API, LLM, ajan/MCP, mobil, C/C++, CI) tek tek kapatır.
4. **Doğrulayıcı** her adayı yeniden izler; kritik ve önemli adaylara 3 doğrulayıcı farklı açılardan bakar, en az 2'si "doğru" derse rapora girer.
5. **Uyum** (yalnız `tam`, profilde uyum varsa) KVKK, GDPR, çocuk verisi, mağaza kurallarını yoklar. Hukuki görüş değildir.
6. Ayrıca: `npm audit` (paket açıkları), `gitleaks` (git geçmişinde sızmış sır, kuruluysa).

## Kurulum

Bu klasördeki `.claude/` içeriğini projenin `.claude/` klasörüne kopyala. Projede zaten `.claude/settings.json` varsa buradaki `hooks` bölümünü elle birleştir (koruma kancası gizli dosyaları ve canlı sistemleri korur).

Testler: `node --test .claude/hooks/*.testi.mjs .claude/skills/guvenlik-turu/scripts/gizle.testi.mjs`

## Kullanım

`/guvenlik-turu` ve ardından kapsam:

| Komut | Ne inceler | Varsayılan düzey |
| --- | --- | --- |
| `dal` | Ana daldan bu yana değişen kod + onu kullanan kod (en çok 30 dosya) | `hafif` |
| `<klasör>` | O klasör + onu kullanan kod | `hafif` |
| `tam` | Bütün proje | `derin` |
| `devam` | Yarım kalan turu sürdürür | — |

Düzeyi elle seçebilirsin: `dal derin`, `tam hafif`. Tur bitince `/clear` yaz (tur kapısı normal işleri engeller).

Projeye özel her şey projenin `.claude/guvenlik/` klasörüne yazılır (profil, istisnalar, raporlar); bu klasördeki sistem genel kalır.

## Kaynaklar ve lisanslar

Bu proje Anthropic'in resmî ürünü değildir; Claude Code için yazılmış bağımsız bir topluluk projesidir. Yalnız Claude Code'da çalışır (ajanlar, beceriler ve kancalar onun dosya biçimlerini kullanır).

- **Kod** (`.claude/hooks/*.mjs`, `.claude/skills/guvenlik-turu/scripts/*.mjs`, `.claude/settings.json`): MIT, bkz. `LICENSE`.
- **Metinler** (ajanlar, beceriler, konu listesi, standart özetleri, README): CC BY-SA 4.0, bkz. `LICENSE-CC-BY-SA-4.0.txt`. Bunları değiştirip paylaşırsan aynı lisansla paylaşmalı ve kaynağı belirtmelisin.

Dayanılan kaynaklar: OWASP Top 10, API Security Top 10, LLM ve Agentic Top 10, MASVS, CI/CD Top 10, Cheat Sheet Series (CC BY-SA 4.0); OWASP Secure Agent Playbook (CC BY 4.0); MITRE CWE Top 25 (CWE kullanım koşulları, © The MITRE Corporation); Anthropic claude-code-security-review (MIT, telif notu `inceleme-proseduru.md` sonunda). Sürümler, adresler ve ayrıntı: `.claude/skills/guvenlik-bilgi/reference/kaynaklar.md`.
