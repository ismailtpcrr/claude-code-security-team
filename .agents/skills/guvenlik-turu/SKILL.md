---
name: guvenlik-turu
description: "Projede güvenlik turu çalıştırır ve tek rapor yazar; kodu değiştirmez. Yalnız kullanıcı açıkça güvenlik turu istediğinde kullan (dal | commit | klasör | tam | devam, isteğe bağlı hafif | derin)."
---

# Güvenlik turu (Gemini/Antigravity ve Codex bağlantısı)

Asıl talimat tek yerdedir: `.claude/skills/guvenlik-turu/SKILL.md`. Bu dosya yalnız araç farklarını anlatır.

## Sırayla
1. İlk komutun tam olarak bu olsun: `node .claude/hooks/guvenlik-diger-araclar.mjs basla`. Çıktı `KORUMA AÇIK` değilse DUR, çıktıyı kullanıcıya söyle, tura başlama.
2. `.claude/skills/guvenlik-turu/SKILL.md` dosyasının tamamını oku ve adımlarını sırayla uygula. Kullanıcının verdiği kapsam ve düzey oradaki argümandır; yazmadıysa 0. adımdaki seçenekleri sor.
3. Her adımda aşağıdaki karşılıkları kullan. Başka her kural (izinli komutlar, onay, oy sayımı, rapor betiği) aynen geçerlidir.

## Araç karşılıkları
| Talimattaki | Antigravity (`agy`) | Codex |
|---|---|---|
| Agent aracıyla `guvenlik-…` ajanı çağır | `invoke_subagent`, `TypeName: "guvenlik-…"`, `Workspace: "inherit"` | `spawn_agent`, `agent_type: "guvenlik-…"`, `fork_turns: "none"` |
| Read | `read_file` | `cat`, `nl -ba`, `sed -n '1,200p'` |
| Grep / Glob | `git grep -l`, sonra `git grep -n <kalıp> -- <dosya>` / `git ls-files` | aynısı |
| Write / Edit | `write_file` / `edit_file` | `apply_patch` |
| Kullanıcıya sor, onay iste | Sorunu yaz ve cevabı bekle | aynısı |
| `/clear` | Yeni konuşma aç | Yeni oturum aç |

- Ajana girdinin tamamını istemde ver: ajan bu konuşmayı görmez. Hepsinin cevabını bekle; gelmeyen ajanın sonucunu uydurma.
- Ajanın yazdığı metni sen dosyaya yazarsın; ajanlar dosya yazmaz. Talimattaki `T/…` dosyalarını kısaltmadan, ajanın verdiği gibi kaydet.
- Komutları tek tek çalıştır (`&&`, `|`, `>` yok). Kanca bir komutu durdurursa başka yoldan deneme; nedenindeki izinli biçimi kullan.
- `npm audit` ağ izni istiyorsa kullanıcı onaylamadıkça "yapılamadı" yaz ve sürdür.
