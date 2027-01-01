---
name: guvenlik-turu
description: "Projede güvenlik turu çalıştırır ve tek rapor yazar; kodu değiştirmez. Yalnız kullanıcı açıkça güvenlik turu istediğinde kullan (dal | commit | klasör | tam | devam, isteğe bağlı hafif | derin)."
disable-model-invocation: true
metadata:
  opencode/autoinvoke: false
---

# Güvenlik turu (OpenCode bağlantısı)

Asıl talimat tek yerdedir: `.claude/skills/guvenlik-turu/SKILL.md`. Bu dosya yalnız OpenCode farklarını anlatır.

## Sırayla
1. İlk komutun tam olarak bu olsun: `node .claude/hooks/guvenlik-diger-araclar.mjs basla`. Çıktı `KORUMA AÇIK` değilse DUR, çıktıyı kullanıcıya söyle, tura başlama.
2. `.claude/skills/guvenlik-turu/SKILL.md` dosyasının tamamını oku ve adımlarını sırayla uygula. Kullanıcının verdiği kapsam ve düzey oradaki argümandır; yazmadıysa 0. adımdaki seçenekleri sor.
3. Her adımda aşağıdaki araç karşılıklarını kullan. Başka her kural (izinli komutlar, onay, oy sayımı, rapor betiği) aynen geçerlidir.

## Araç karşılıkları
| Talimattaki | OpenCode |
|---|---|
| Agent aracıyla `guvenlik-…` ajanı çağır | `subagent` aracı, `agent: "guvenlik-…"` |
| Read | `read` |
| Grep / Glob | `grep` / `glob` ya da `git grep -l`, `git grep -n <kalıp> -- <dosya>`, `git ls-files` |
| Write / Edit | `write` / `edit` (veya `patch`) |
| Bash | `shell` |
| Kullanıcıya sor, onay iste | `question` aracıyla ya da düz yanıtla sor ve cevabı bekle |
| `/clear` | Yeni oturum aç (`/new`) |

- Ajana girdinin tamamını istemde ver: alt ajan bu konuşmayı görmez. OpenCode'da alt ajanlar arka planda çalışır; hepsinden `<background-result>` gelene kadar bekle, gelmeyen ajanın sonucunu uydurma.
- Ajanın yazdığı metni sen dosyaya yazarsın; ajanlar dosya yazmaz. Talimattaki `T/…` dosyalarını kısaltmadan, ajanın verdiği gibi kaydet.
- Komutları tek tek çalıştır (`&&`, `|`, `>` yok). Eklenti kancası bir komutu durdurursa başka yoldan deneme; nedenindeki izinli biçimi kullan.
- `npm audit` ağ izni istiyorsa kullanıcı onaylamadıkça "yapılamadı" yaz ve sürdür.
