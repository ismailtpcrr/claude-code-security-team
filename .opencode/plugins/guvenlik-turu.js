// OpenCode (v2) güvenlik turu kancası: `tool.execute.before` olayını `.claude/hooks/guvenlik-diger-araclar.mjs`'e
// yönlendirir. Kural burada yeniden yazılmaz; yalnız OpenCode oturum hiyerarşisini (alt ajan `parentID` → kök oturum)
// çözer ve engeli hata fırlatarak uygular. Harici paket bağımlılığı yok (saf ESM; resmî belge: opencode.ai/docs/build/plugins/server).
import { readdirSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const BASLA = 'node .claude/hooks/guvenlik-diger-araclar.mjs basla';

function aktifTurVarMi(kok) {
  try {
    return readdirSync(join(kok, '.claude/guvenlik/etkin')).some((ad) => ad !== '.gitignore');
  } catch {
    return false;
  }
}

function kokIcindeMi(yol, kok) {
  if (!yol || typeof yol !== 'string') return true;
  try {
    const rel = relative(realpathSync(kok), realpathSync(yol));
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  } catch {
    return false;
  }
}

// Alt ajanlar OpenCode v2'de ayrı çocuk oturum (`parentID`) olarak çalışır; tur izi kök oturumdadır.
export async function kokOturumBul(ctx, sessionID, onbellek = new Map()) {
  if (!sessionID) return { rootSessionID: '', sessionDir: '' };
  if (onbellek.has(sessionID)) return onbellek.get(sessionID);
  let cur = sessionID;
  let sessionDir = '';
  const gorulen = new Set();
  for (let i = 0; i < 8 && cur && !gorulen.has(cur); i++) {
    gorulen.add(cur);
    const s = await ctx.session.get({ sessionID: cur });
    if (i === 0) sessionDir = s?.location?.directory ?? '';
    if (!s?.parentID) {
      const sonuc = { rootSessionID: cur, sessionDir };
      onbellek.set(sessionID, sonuc);
      return sonuc;
    }
    cur = s.parentID;
  }
  throw new Error('Oturum zinciri çözülemedi');
}

export function olustur(kok = KOK) {
  const onbellek = new Map();
  let kararFn = null;
  const yukle = async () => {
    if (!kararFn) {
      const m = await import(new URL('../../.claude/hooks/guvenlik-diger-araclar.mjs', import.meta.url).href);
      kararFn = m.karar;
    }
    return kararFn;
  };
  return {
    id: 'guvenlik-turu',
    async setup(ctx) {
      await ctx.tool.hook('execute.before', async (event) => {
        const ad = typeof event?.tool === 'string' ? event.tool : '';
        const a = event?.input ?? {};
        const komut = typeof a?.command === 'string' ? a.command.trim() : '';
        const kabuk = ad === 'shell' || ad === 'bash';
        const turKomutu = kabuk && (komut === BASLA || /guvenlik-turu\/scripts\//.test(komut));
        if (!turKomutu && !aktifTurVarMi(kok)) return;

        let rootSessionID = '';
        let sessionDir = ctx?.location?.directory ?? '';
        try {
          if (event?.sessionID) {
            const bilgi = await kokOturumBul(ctx, event.sessionID, onbellek);
            rootSessionID = bilgi.rootSessionID;
            if (bilgi.sessionDir) sessionDir = bilgi.sessionDir;
          }
        } catch (e) {
          throw new Error(`Güvenlik turu kancası oturumu doğrulayamadı, güvenlik için engellendi (${e.message}).`);
        }

        // Başka projede çalışan oturum bu projenin tur dosyalarına karışmasın.
        if (turKomutu && sessionDir && !kokIcindeMi(sessionDir, kok)) return;

        const cwd = typeof a?.workdir === 'string' && a.workdir.trim()
          ? resolve(sessionDir || kok, a.workdir)
          : sessionDir;

        let sebep;
        try {
          const karar = await yukle();
          sebep = await karar('opencode', {
            tool: ad,
            input: a,
            sessionID: event?.sessionID ?? '',
            rootSessionID,
            cwd,
          }, kok);
        } catch (e) {
          sebep = `Güvenlik turu kancası hata verdi, güvenlik için engellendi (${e.message}).`;
        }
        if (sebep !== null) throw new Error(sebep);
      });
    },
  };
}

export default olustur();
