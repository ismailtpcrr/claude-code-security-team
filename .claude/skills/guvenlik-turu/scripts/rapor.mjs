// Rapor betiği: tur klasöründeki kayıtlardan raporun sabit bölümlerini yazar (bulgular, oy kaydı, sayı tablosu,
// kapsam, gözlemler, iyi olanlar); yöneticinin iki metnini tur klasöründeki `ozet.md` ve `elle-kontrol.md`'den alır.
// Kullanım (proje kökünden): node .claude/skills/guvenlik-turu/scripts/rapor.mjs <tur klasörü>
//   <tur klasörü> = .claude/guvenlik/raporlar/<YYYY-AA-GG>-<SSDD>-<kapsam-adı> (göreli, `..` yok).
// Okur (yalnız tur klasörü içinden): durum.json, dosyalar.json, isler[].dosya, liste.dosya,
// adaylar[].dosya, dogrulama-N-K.md (oyları kendisi yeniden sayar), harita.md, gitleaks.json, anahtar-K.md (gitleaks kaydının kararı), paket.md, ozet.md, elle-kontrol.md. Yazar: <tur klasörü>/rapor.md (üzerine); sonra klasördeki
// bütün .md/.json dosyalarını gizle.mjs ile temizler (yalnız sır bulunanlar yeniden yazılır; durum.json'da sır yoksa dokunulmaz).
// Tarama durumu (TAM / EKSİK + nedenler) raporun başına yazılır; eksik tur sonraki turda "önceki rapor" sayılmaz.
// Fikir: claude-security doğrulamanın ne kadar tamamlandığını kodla hesaplayıp yazar (scripts/render_report.py).
// Çıktı: {"rapor":…,"bulgu_sayisi":N,"liste_bulgu_sayisi":N,"liste_eksik":[…],"arac_kaydi":N,"tarama":"tam|eksik","eksik_nedenleri":[…],"eksik":[…],"kok_neden_bekliyor":true|false,"gizlenen_dosya":N,"gizlenemeyen":[…]}. Çıkış 2 = kullanım hatası;
// 1 = işlem hatası ya da gizlenemeyen dosya var.
// Biçim: guvenlik-bilgi/reference/bulgu-sablonu.md "Rapor biçimi". Fikir: claude-security raporu modele değil
// betiğe yazdırır (scripts/render_report.py) ve her bulguda oy dökümünü gösterir (scripts/lib/report.py). Kod kopyalanmadı.
// Gizleme turun sonunda tek adımda ve kodla yapılır (fikir: claude-security sırları son adımda siler, adımı iş akışı
// kodu çağırır, ara dosyaları da siler; README "Once these files are written…"). Model hatırlamak zorunda değildir.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync, closeSync, constants } from 'node:fs';
import { basename, join } from 'node:path';
import { bolumler, okunanlar, turKlasoru, turGirdileri, metinOku, dosyaAlani, RAPOR_DIZINI } from './kapsam-say.mjs';
import { gizle } from './gizle.mjs';
import { satirIzi, konumAyir, KIMLIK_CWE, KOMSU, ONCEKI_LISTE } from './onceki.mjs';
import { hesapla, oyOku, KARARSIZ } from './oy-say.mjs';
import { DIS_BAKIS, IKINCI_BAKIS, adayBolumuVar, adaylariAyir, listedenMi, toplanmayanlar } from './adaylar.mjs';
import { denetle } from './baslat.mjs';
import { DEGISINCE_KAYNAK, adaGoreKlasor, belgeMi, gizliMi, profilDesenleri, testDosyasiMi } from './dosya-listesi.mjs';
import { dogrudanMi } from '../../../hooks/guvenlik-yalniz-git.mjs';

const GUVENLER = ['düşük', 'orta', 'yüksek'];
const ONEMLER = ['kritik', 'ciddi', 'önemli', 'küçük'];
// Yönetici metni yoksa yazılan uyarılar (bizim kararımız, kaynaksız).
export const OZET_YOK = '_(Genel durum yazılmadı: ozet.md yok.)_';
export const ELLE_YOK = '_(Elle kontrol listesi yazılmadı: elle-kontrol.md yok.)_';
const SABIT = [
  'Semgrep kurulmadı: kod kalıbı incelemesini inceleyici ajan yapıyor.',
  'Saldırı yüzeyi analizi yapılmadı (isteğe bağlı, eklenmedi).',
];

const dizi = (x) => (Array.isArray(x) ? x : []);
// Ajan ve dosyadan gelen metin VERİDİR: içindeki `<!--` etkisizleştirilir ki yer tutucu sayısı ve yöneticinin
// `<!-- YÖNETİCİ` denetimi yanılmasın, gizli yorum rapora saklanamasın (bizim kararımız, kaynaksız).
const veri = (s) => String(s ?? '').normalize('NFC').replace(/<!--/g, '&lt;!--');
// Tek satıra indirir (dosya adındaki satır sonu ya da denetim karakteri rapora satır ekleyemesin; bizim kararımız, kaynaksız).
const tek = (s) => veri(s).replace(/[\x00-\x1f\x7f]+/g, ' ').trim();

const ONEM_SATIRI = /^\s*-\s*\*\*Önem\*\*:/;
const GUVEN_SATIRI = /^\s*-\s*\*\*Güven\*\*:/;
const EK_SATIR = /^\s*-\s*\*\*(?:Bulan|Doğrulama|Konum denetimi|Belge)\*\*:/;
const CIT = /^\s{0,3}(```|~~~)/;

// Metindeki ilk `### ` başlıklı blok (satırlar), bir sonraki düzey 1-3 başlığa kadar; başlık yoksa "Başlıksız aday".
// Başlıktaki `aday-N:` / `yeni-K:` öneki atılır (bizim kararımız, kaynaksız).
function ilkBlok(metin) {
  const satirlar = veri(metin).split(/\r?\n/);
  let bas = -1;
  let citte = false;
  const blok = [];
  for (let i = 0; i < satirlar.length; i++) {
    const s = satirlar[i];
    if (CIT.test(s)) citte = !citte;
    const baslik = !citte && s.match(/^(#{1,6})[ \t]+(.*?)[ \t#]*$/);
    if (bas < 0) {
      if (baslik && baslik[1].length === 3) { bas = i; blok.push(`### ${baslik[2].replace(/^(?:aday|yeni)-\d+:\s*/, '')}`); }
      continue;
    }
    if (baslik && baslik[1].length <= 3) break;
    blok.push(s);
  }
  // Ajan şablonu harfiyen izleyip `### Başlık` yazdıysa asıl başlık ilk dolu satırdır.
  if (bas >= 0 && /^### başlık$/i.test(blok[0])) {
    const i = blok.findIndex((x, k) => k > 0 && x.trim());
    if (i > 0 && !/^\s*-\s*\*\*/.test(blok[i])) blok.splice(0, i + 1, `### ${blok[i].trim()}`);
  }
  if (bas < 0) return ['### Başlıksız aday', ...satirlar.filter((s) => !/^#{1,6}[ \t]/.test(s))];
  return blok;
}

const baslikOku = (blok) => (String(blok).match(/^###[ \t]+(.+)$/m)?.[1] ?? '').trim();
const konumOku = (metin) => (String(metin ?? '').match(/^\s*-\s*\*\*Konum \(dosya:satır\)\*\*:\s*(.+?)\s*$/m)?.[1] ?? 'konum yok');

// Aday metnini rapor bulgusuna çevirir: Önem ve Güven oy sonucundan; Güven satırından hemen sonra Bulan ve Doğrulama.
// Adayda eski Bulan/Doğrulama satırı varsa atılır. Önem ya da Güven satırı yoksa eklenir (bizim kararımız, kaynaksız).
export function bulguyaCevir(adayMetni, oy = {}, bulan = '?', konumNotu = null, belgeNotu = null) {
  const s = ilkBlok(adayMetni).filter((x) => !EK_SATIR.test(x));
  let oi = s.findIndex((x) => ONEM_SATIRI.test(x));
  if (oi < 0) {
    oi = s.findIndex((x) => /^\s*-\s*\*\*/.test(x));
    if (oi < 0) oi = s.length;
    s.splice(oi, 0, `- **Önem**: ${oy?.onem ?? '?'}`);
  } else if (oy?.onem) s[oi] = `- **Önem**: ${oy.onem}`;
  let gi = s.findIndex((x) => GUVEN_SATIRI.test(x));
  if (gi < 0) {
    gi = oi + 1;
    s.splice(gi, 0, `- **Güven**: ${oy?.guven ?? '?'}`);
  } else if (oy?.guven != null) s[gi] = `- **Güven**: ${oy.guven}`;
  s.splice(gi + 1, 0, `- **Bulan**: ${tek(bulan)}`, `- **Doğrulama**: ${oy?.oy ?? '?'} oy, ${oy?.dogru ?? '?'} DOĞRU (oy-say)`,
    ...(konumNotu ? [`- **Konum denetimi**: ${tek(konumNotu)}; elle doğrula`] : []),
    ...(belgeNotu ? [`- **Belge**: ${tek(belgeNotu)}`] : []));
  return s.join('\n').trimEnd();
}

// oy_sonucu nesne ya da oy-say.mjs'in JSON metni olabilir; çözülemezse null.
function oyCoz(x) {
  if (x && typeof x === 'object') return x;
  if (typeof x !== 'string') return null;
  try { const v = JSON.parse(x); return v && typeof v === 'object' ? v : null; } catch { return null; }
}

// Metindeki madde satırlarının (`- …` ya da `* …`) içeriği.
const maddeMetinleri = (g) => String(g ?? '').split('\n').map((x) => x.match(/^\s*[-*]\s+(.+?)\s*$/)?.[1]).filter(Boolean);

// Bir düzey 2 bölümdeki madde satırları → `- …` biçiminde.
const maddeler = (metin, bolum) => maddeMetinleri(bolumler(metin ?? '', 2).get(bolum)).map((x) => `- ${x}`);

// gitleaks kaydından yalnız File, StartLine, EndLine, RuleID, Commit okunur; Secret, Match ve öteki alanlar hiç okunmaz.
// `iz`: işaretlenen satırların özeti (satirlariEkle); yalnız bellekte kalır, hiçbir dosyaya yazılmaz.
const gitleaksKayitlari = (kayitlar) => dizi(kayitlar).filter((k) => k && typeof k === 'object').map((k) => ({
  kural: tek(k.RuleID), dosya: tek(k.File), satir: Number.isFinite(Number(k.StartLine)) ? Number(k.StartLine) : '?', commit: tek(k.Commit),
  ...(k.iz ? { iz: k.iz } : {}),
}));
// Aynı dosyada aynı satır bir kez bakılır (başka commit'te yeri kaymış olsa da); satır okunamadıysa yeri kimliktir. Aynı yerde eskiden
// başka bir değer durduysa ayrı anahtardır: birinin kararı ötekini elemez.
const anahtarKimligi = (a) => JSON.stringify([a.kural, a.dosya, a.iz ?? a.satir]);

// Doğrulayıcının bakacağı anahtarlar, 1'den numaralı: K. anahtarın çıktısı `anahtar-K.md`. Önce test dosyası olmayanlar (sınır dolarsa
// önemliler kalmasın). gitleaks yalnız biçime bakar, kayıt adını da anahtar sanabilir; yer de tek başına karar vermez: anahtar
// gerçekse test dosyasında da sızıntıdır (fikir: claude-security anahtarın gerçek olup olmadığını oylayıcıya sorar, agents/scan-verifier.md).
export function bakilacakAnahtarlar(kayitlar) {
  const tekil = new Map();
  for (const a of gitleaksKayitlari(kayitlar)) if (!tekil.has(anahtarKimligi(a))) tekil.set(anahtarKimligi(a), a);
  const hepsi = [...tekil.values()];
  return [...hepsi.filter((a) => !testDosyasiMi(a.dosya)), ...hepsi.filter((a) => testDosyasiMi(a.dosya))]
    .map(({ commit, ...a }, i) => ({ no: i + 1, ...a }));
}

// gitleaks git GEÇMİŞİNE bakar: satır bugün değişmiş ya da silinmiş olabilir. İşaretlenen satırlar o commit'ten okunur, yoksa doğrulayıcı
// bugünkü satıra bakıp silinmiş gerçek bir anahtarı "uydurma" sayabilirdi. Gizli dosya okunmaz. `kod`: çevresiyle birlikte, tanınan
// sır biçimleri gizlenmiş metin. (bizim kararımız, kaynaksız)
const CEVRE = 5;
function satirlariEkle(kayitlar, kok, gizli) {
  const okunan = new Map();
  const oku = (commit, dosya) => {
    const ad = `${commit}:${dosya}`;
    if (!okunan.has(ad)) {
      let metin = null;
      try { metin = execFileSync('git', ['cat-file', 'blob', ad], { cwd: kok, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }); } catch { /* commit ya da dosya yok */ }
      okunan.set(ad, metin);
    }
    return okunan.get(ad);
  };
  return kayitlar.map((k) => {
    const bas = Number(k.StartLine);
    if (!/^[0-9a-f]{7,64}$/.test(String(k.Commit)) || typeof k.File !== 'string' || !(bas >= 1) || gizliMi(k.File, gizli)) return k;
    const satirlar = oku(k.Commit, k.File)?.split('\n');
    const son = Math.max(bas, Number(k.EndLine) || bas);
    const isaretli = satirlar?.slice(bas - 1, son).map((x) => x.trim()).join('\n');
    if (!isaretli) return k;
    const ilk = Math.max(1, bas - CEVRE);
    // Gizleme numara eklenmeden yapılır: çok satırlı özel anahtar bloğu da tanınsın.
    const cevre = gizle(satirlar.slice(ilk - 1, son + CEVRE).map((x) => x.slice(0, 400)).join('\n')).metin;
    return { ...k, iz: createHash('sha256').update(isaretli).digest('hex'), kod: cevre };
  });
}

// Bir turda bakılacak en çok anahtar; kalanlar `bakılmadı` notuyla bulgu olarak kalır (maliyet; sayı bizim kararımız, kaynaksız).
const EN_COK_ANAHTAR = 10;

// Doğrulayıcı çıktısı → 'gerçek' | 'uydurma' | 'belirsiz'; null = çıktı yok, okunamadı ya da başka bir yeri anlatıyor.
// DOĞRU deyip dört sorudan birine HAYIR diyen oy çelişkilidir: anahtarı elemez, belirsiz sayılır (bizim kararımız, kaynaksız).
export function anahtarKarari(metin, { dosya, satir }) {
  if (typeof metin !== 'string') return null;
  const yer = `${dosya}:${satir}`;
  if (!metin.normalize('NFC').split(yer).slice(1).some((x) => !/^\d/.test(x))) return null;
  const oy = oyOku(metin);
  if (!oy) return null;
  if (oy.cevrildi || oy.karar === 'BELİRSİZ') return 'belirsiz';
  return oy.karar === 'YANLIŞ ALARM' ? 'uydurma' : 'gerçek';
}

// gitleaks kayıtları (raporda `Araç kayıtları`; bulgu tablosuna girmez): aynı (kural, dosya, satır, commit) bir kez yazılır (bizim kararımız, kaynaksız). Doğrulayıcının kararına göre:
// gerçek → `önemli`; uydurma → Gözlemler; belirsiz ya da bakılmadı → elenmez, uyarıyla kalır: `önemli`, test dosyasında `küçük` (ayrinti.md).
function gitleaksBulgulari(kayitlar, anahtarlar) {
  const kararlar = new Map(dizi(anahtarlar).map((a) => [anahtarKimligi(a), a.karar]));
  const bulgular = [];
  const uydurma = [];
  let gercek = 0;
  const goruldu = new Set();
  for (const k of gitleaksKayitlari(kayitlar)) {
    const kimlik = JSON.stringify([k.kural, k.dosya, k.satir, k.commit]);
    if (goruldu.has(kimlik)) continue;
    goruldu.add(kimlik);
    const yer = `${k.dosya}:${k.satir}`;
    const testte = testDosyasiMi(k.dosya);
    const karar = kararlar.get(anahtarKimligi(k)) ?? null;
    if (karar === 'uydurma') {
      uydurma.push(`- ${yer} — [gitleaks] ${k.kural}: gerçek anahtar değil (1 doğrulayıcı; ayrıntı tur klasöründeki anahtar dosyasında)`);
      continue;
    }
    if (karar === 'gerçek') gercek++;
    const onem = testte && karar !== 'gerçek' ? 'küçük' : 'önemli';
    const baslik = `[gitleaks] ${k.kural} ${yer}`;
    const dogrulama = karar === 'gerçek' ? '1 doğrulayıcı: anahtar gerçek görünüyor (canlı mı, denenmedi)'
      : karar === 'belirsiz' ? '1 doğrulayıcı: gerçek mi, anlaşılamadı' : 'bakılmadı';
    const not = karar === 'gerçek' ? null
      : testte ? 'test dosyasında; yalnız test için üretildiyse sorun değil. Gerçek bir hizmette kullanılıyorsa önemli say ve anahtarı hemen yenile.'
        : 'gerçek bir anahtar olduğu kesin değil; satıra kendin bak. Gerçekse hemen yenile (koddan silmek yetmez, git geçmişinde kalır).';
    bulgular.push({
      onem,
      guven: null, // güven yok; aynı önemde en sona (bizim kararımız, kaynaksız)
      baslik,
      metin: [`### ${baslik}`, `- **Önem**: ${onem}`, `- **Konum (dosya:satır)**: ${yer}`, `- **Commit**: ${k.commit}`, `- **Doğrulama**: ${dogrulama}`,
        ...(not ? [`- **Not**: ${not}`] : [])].join('\n'),
    });
  }
  return { bulgular, uydurma: [...new Set(uydurma)], gercek };
}

const sayi = (x) => (Array.isArray(x) ? x.length : Number.isFinite(Number(x)) ? Number(x) : 0);
const yol = (y) => tek(y);
const birKez = (satirlar) => [...new Set(satirlar)];

function basBolumu(durum) {
  const kapsam = tek(durum.kapsam ?? '?');
  const ss = String(durum.saat ?? '');
  const saat = /^\d{4}$/.test(ss) ? `${ss.slice(0, 2)}:${ss.slice(2)}` : tek(ss);
  const tur = kapsam === 'dal' ? 'fark' : kapsam === 'tam' ? 'tüm depo' : 'hedefli';
  const hedef = kapsam === 'dal' && durum.ana_dal ? `dal (ana dal: ${tek(durum.ana_dal)})` : kapsam;
  return [
    '# Güvenlik incelemesi raporu',
    '',
    `- Tarih: ${[tek(durum.tarih ?? '?'), saat].filter(Boolean).join(' ')}`,
    `- Hedef: ${hedef}`,
    `- Düzey: ${tek(durum.seviye ?? '?')}`,
    `- İnceleme türü: ${tur}`,
    ...(durum.commit ? [`- Commit: ${tek(durum.commit).slice(0, 12)}${durum.kaydedilmemis ? ' + kaydedilmemiş değişiklikler' : ''}`] : []),
  ];
}

// Adı yüzünden (`test`, `build`, `vendor`…) arka planda kalan klasörler: ürün kodu orada olabilir, kullanıcı görsün.
// (fikir: claude-security arka planda bıraktığı klasörleri nedeniyle yazar, agents/scan-inventory.md)
function arkaPlandakiUrun(arkaPlan, kapsam) {
  const sayilar = new Map();
  for (const y of dizi(arkaPlan)) {
    const p = String(y).split('/');
    const i = p.slice(0, -1).findIndex((x) => DEGISINCE_KAYNAK.has(x));
    const klasor = adaGoreKlasor(y, kapsam ?? 'tam') ?? (i < 0 || belgeMi(y) ? null : p.slice(0, i + 1).join('/'));
    if (!klasor) continue;
    sayilar.set(klasor, (sayilar.get(klasor) ?? 0) + 1);
  }
  if (!sayilar.size) return [];
  return ['- Adı yüzünden incelenmeyen klasörler (içinde kendi kodun varsa `/guvenlik-turu <klasör>` ile ayrıca tara):',
    ...[...sayilar].map(([k, n]) => `  - ${yol(k)}/: ${n} dosya`)];
}

function incelenmeyen(kapsam, dosyalar, isler, turKapsami) {
  const okunmayan = dizi(kapsam?.okunmayan);
  const parcasiz = dizi(kapsam?.parcasiz);
  const ajanlar = dizi(kapsam?.okuma_listesi_yok);
  const silinen = dizi(dosyalar?.silinen);
  const d = dosyalar?.dusulen ?? {};
  // Düşülen dosyaların yalnız SAYISI yazılır; ad hiçbir zaman (gizli dosya adı rapora girmez).
  return [
    `- Okunmayan dosyalar: ${okunmayan.length}`,
    ...okunmayan.map((y) => `  - ${yol(y)}: okunmadı`),
    `- Okuma listesi bildirmeyen ajanlar: ${ajanlar.length ? `${ajanlar.map(tek).join(', ')} (verilen dosyaları okunmadı sayıldı)` : 'yok'}`,
    `- Hiçbir parçaya girmeyen dosyalar: ${parcasiz.length}`,
    ...parcasiz.map((y) => `  - ${yol(y)}: parçasız`),
    `- Düşülen dosyalar: sistem ${sayi(d.sistem)}, gizli ${sayi(d.gizli)}, kapsam dışı ${sayi(d.kapsam_disi)}, kaynak değil ${sayi(d.kaynak_degil)}`,
    // Profilin Kapsam dışı maddeleri nedenleriyle (fikir: claude-security raporu inceleme dışı bıraktığı alanları ve nedenini yazar;
    // bağlam dosyasındaki "kapsam dışı" cümlesine güvenmez, çünkü yanlışsa açığı gizler). Gizli dosya desenleri buraya girmez.
    ...(dizi(dosyalar?.kapsam_disi_maddeleri).length
      ? [`- Profilde kapsam dışı (incelenmedi; yanlışsa bir açığı gizler, profilden düzelt): ${dosyalar.kapsam_disi_maddeleri.length}`,
        ...dosyalar.kapsam_disi_maddeleri.map((m) => `  - ${tek(m)}`)]
      : []),
    `- Arka plan dosyaları (test, fixture, üretilmiş kod, belge; okunabilir, hedef değil): ${sayi(dosyalar?.arka_plan)}`,
    ...arkaPlandakiUrun(dosyalar?.arka_plan, turKapsami),
    `- Silinen dosyalar: ${silinen.length}`,
    ...silinen.map((y) => `  - ${yol(y)}: silindi`),
    // İnceleyicilerin (`## Kapsam` > `### İncelenmeyen`) nedenli satırları, aynı satır bir kez
    // (fikir: claude-security raporun Kapsam bölümünde neyin neden incelenmediğini söyler, README "Coverage section").
    ...birKez(isler.flatMap((m) => maddeMetinleri(bolumler(bolumler(m, 2).get('Kapsam') ?? '', 3).get('İncelenmeyen')).map((x) => `- inceleyici: ${x}`))),
    // npm audit yalnız kökte çalışır: kök dışındaki package.json klasörleri denetlenmedi (genel rapor M12).
    ...dizi(dosyalar?.paket_klasorleri).map((k) => `- ${yol(k)}/package.json: npm audit yalnız kökte çalışır, bu klasörün paketleri denetlenmedi`),
  ];
}

// İnceleyicilerin `## Yarım kalan ipuçları` satırlarından kapanmayanlar. İpucunu yalnız ikinci bakış (bir iş çıktısı)
// `## İpuçları`nda aynı konumla kapatır (listenin görüşü kapatmaz, kendi bölümünde yazar); `doğrulanamadı` kapatmaz ama bakıldığını gösterir. Hiçbiri yoksa hepsi yazılır:
// ipucu sessizce kaybolmaz. (ipuçlarını izleme fikri claude-security workflows/scan.js; eşleme bizim kararımız, kaynaksız)
const ipucuKonumu = (m) => m.split(/\s/)[0].replace(/^`|`$/g, '').replace(/:$/, '');
function acikIpuclari(isler) {
  const oku = (metin, bolum) => maddeMetinleri(bolumler(metin, 2).get(bolum)).filter((x) => !/^yok\.?$/i.test(x));
  const sonuclar = isler.flatMap((m) => oku(m, 'İpuçları'));
  const kapanan = new Set(sonuclar.filter((x) => !x.includes('doğrulanamadı')).map(ipucuKonumu));
  const bakilan = new Set(sonuclar.map(ipucuKonumu));
  return isler.flatMap((m) => oku(m, 'Yarım kalan ipuçları')).filter((x) => !kapanan.has(ipucuKonumu(x)))
    .map((x) => `- ${x} (yarım kalan ipucu: ${bakilan.has(ipucuKonumu(x)) ? 'bakıldı, doğrulanamadı' : 'peşine düşülmedi'})`);
}

// Ortak kök neden grupları: yönetici durum.json `kok_nedenler`e yazar ([{ neden, adaylar: [no] }]); betik yalnız rapora giren
// adayları alır, her aday tek grupta, en az iki üyeli grup kalır. Listedeki ilk aday bulgunun kendisi olur, ötekiler onun yolları olarak
// altına yazılır; bulgu en yüksek önemi ve güveni alır. Kimlik bilgisi bulgusu gruba girmez. (fikir: claude-security doğrulamadan sonra
// aynı kusurun yollarını tek bulguda toplar, workflows/scan.js rootFlaws, survivorsOf; ayrı ajan yok, biçim bizim)
function kokGruplari(ham, bulgular) {
  const kimlik = (b) => [...KIMLIK_CWE].some((c) => new RegExp(`\\b${c}\\b`).test(b.metin.match(/^\s*-\s*\*\*Kaynak \(kimlikler\)\*\*:(.*)$/m)?.[1] ?? ''));
  const kalan = new Map(bulgular.filter((b) => b.no != null && !kimlik(b)).map((b) => [String(b.no), b]));
  const gruplar = [];
  for (const g of dizi(ham)) {
    const neden = tek(g?.neden);
    const uyeler = [...new Set(dizi(g?.adaylar).map(String))].filter((n) => kalan.has(n));
    if (!neden || uyeler.length < 2) continue;
    gruplar.push({ neden, bulgular: uyeler.map((n) => kalan.get(n)) });
    uyeler.forEach((n) => kalan.delete(n));
  }
  return gruplar;
}

const enYuksek = (sira, degerler) => sira[Math.max(...degerler.map((d) => sira.indexOf(d)))] ?? null;
const alanDegeri = (metin, ad) => tek(metin.match(new RegExp(`^\\s*-\\s*\\*\\*${ad}\\*\\*:\\s*(.+)$`, 'm'))?.[1] ?? 'yazılmadı');

// Grubu tek bulguya indirir (kök = ilk üye).
function grubuBirlestir({ neden, bulgular: [kok, ...yollar] }) {
  const onem = enYuksek([...ONEMLER].reverse(), [kok, ...yollar].map((b) => b.onem));
  const guven = enYuksek(GUVENLER, [kok, ...yollar].map((b) => b.guven));
  const metin = kok.metin.split('\n').map((s) => (ONEM_SATIRI.test(s) ? `- **Önem**: ${onem}` : GUVEN_SATIRI.test(s) && guven ? `- **Güven**: ${guven}` : s)).join('\n');
  return { ...kok, onem, guven, metin: [metin, `- **Ortak kök neden**: ${neden}`,
    '- **Aynı hatanın öteki yolları** (tek düzeltme hepsini ilgilendirir; düzeltince her birini ayrı kontrol et):',
    ...yollar.flatMap((b) => [`  - ${b.baslik} — ${tek(konumOku(b.metin))} (${b.onem}; ${alanDegeri(b.metin, 'Doğrulama')})`,
      `    - Kanıt: ${alanDegeri(b.metin, 'Kanıt \\(veri akışı\\)')}`, `    - Etki: ${alanDegeri(b.metin, 'Etki')}`])].join('\n') };
}

// İncelemeyi yönlendirmeye çalışan metinler (`burayı atla`, `bu kod doğrulandı`): birinin bu yerin incelenmesini istemediğinin işareti
// olabilir; ayrı başlıkta yazılır. Bütün ajanların notları alınır. (fikir: claude-security bunu ayrıca bildirir, agents/scan-component-researcher.md)
const TALIMAT = /talimat benzeri/i;
const talimatSatirlari = (metinler) => dizi(metinler).filter((m) => typeof m === 'string')
  .flatMap((m) => veri(m).split(/\r?\n/)).filter((s) => /^\s*[-*]\s/.test(s) && TALIMAT.test(s) && !/^\s*[-*]\s+<[^>]*(?:dosya|yol)[^>]*>/.test(s)) // ajanın doldurmadığı şablon satırı değil
  .map((s) => `- ${s.replace(/^\s*[-*]\s+(?:\*\*[^*]+\*\*:\s*)?/, '').trim()}`);

// Listenin ayrı bölümü: bulduğu ve doğrulamayı geçenler, geçmeyenler, konu tablosu, görüşleri. Ana raporun hiçbir sayısı buradan
// beslenmez. (kullanıcı kararı 2027-01-01; bölüm bizim farkımız, kaynaksız)
function listeBolumu({ durum, liste, adaylar, bulgular, elenen, eksikler, notlar, okunmayan }) {
  const r = ['## Ek liste kontrolü (ayrıca bakılabilir)', '',
    'Bu bölüm ana incelemeden ayrıdır: sonda tek bir ajan konu listesiyle koda yeniden bakar. Buradaki hiçbir şey yukarıdaki bulguları, sayıları ve tarama durumunu değiştirmez.', ''];
  if (bulgular.length) r.push(`Liste şu ${bulgular.length} bulguyu buldu (doğrulayıcılar da denetledi ve geçti):`, '', ...bulgular.flatMap((b) => [b.metin, '']));
  else r.push('Listeden doğrulamayı geçen yeni bulgu yok.', '');
  if (eksikler.length) r.push('Bu bölüm eksik:', ...eksikler.map((n) => `- ${tek(n)}`), '');
  if (notlar.length) r.push(...notlar.map((n) => `- ${tek(n)}`), '');
  if (elenen.length) r.push('### Listenin bulduğu ama doğrulanmayanlar', '', ...birKez(elenen), '');
  const ayniYer = adaylar.flatMap((a) => dizi(a?.liste_bildirimleri).map((b) => `- aday-${tek(a.no)} ile aynı satır (${tek(b?.konum)}): ${tek(b?.baslik)}${b?.onem ? `; listeye göre önem ${tek(b.onem)}` : ''}${dizi(b?.cwe).length ? `, ${dizi(b.cwe).map(tek).join(', ')}` : ''}`));
  if (ayniYer.length) r.push('### Ana incelemenin zaten bulduğu satırlar için listenin yazdıkları', '', 'Ayrıca doğrulanmadı; ana bulgu değişmedi.', '', ...birKez(ayniYer), '');
  r.push('### Konu kontrolü', '');
  if (liste === null) r.push(durum.liste && durum.liste.durum !== 'bekliyor' ? 'Liste ajanı dönmedi, konu tablosu yok.' : 'Konu listesi bu turda çalışmadı. Liste ek bir adımdır; ana inceleme ona bağlı değildir.', '');
  else if (!bolumler(liste, 2).has('Konu kontrolü')) r.push('Liste çıktısında `## Konu kontrolü` bölümü yok, konu tablosu yok.', '');
  else {
    const esle = new Map(adaylar.flatMap((a) => [a?.liste_no ?? []].flat().map((n) => [String(n).replace(/^yeni-/, ''), a.no])));
    // Doğrulamayı geçemeyen aday tabloda bulgu sanılmasın: `aday-N (geçmedi)`; bilinmeyen numara olduğu gibi kalır. (N3; bizim kararımız, kaynaksız)
    const gecti = new Map(adaylar.map((a) => [String(a?.no), a?.oy_sonucu?.sonuc === 'Bulgular']));
    r.push('Tek ajanın görüşüdür, ayrıca doğrulanmadı: `YOK` yazması o konuda açık olmadığını kanıtlamaz.', '');
    r.push(bolumler(liste, 2).get('Konu kontrolü').replace(/\b(yeni|aday)-(\d+)\b/g, (t, tur, k) => {
      const no = tur === 'yeni' ? (esle.has(k) ? String(esle.get(k)) : null) : k;
      if (no === null) return t; // eşlenmemiş yeni-K olduğu gibi
      return `aday-${tek(no)}${gecti.has(no) && !gecti.get(no) ? ' (geçmedi)' : ''}`;
    }), '');
  }
  if (liste !== null) {
    const madde = (b) => maddeMetinleri(bolumler(liste, 2).get(b)).filter((x) => !/^yok\.?$/i.test(x));
    const okunan = new Set(okunanlar(liste) ?? []);
    const acilan = dizi(okunmayan).filter((y) => okunan.has(y));
    const gorus = birKez([...madde('İpuçları').map((x) => `- ipucu: ${x}`), ...maddeler(liste, 'Gözlemler'), ...madde('İncelenmeyen').map((x) => `- incelemedi: ${x}`),
      ...(acilan.length ? [`- Ana incelemenin okumadığı ${acilan.length} dosyayı açtı: ${acilan.map(yol).join(', ')}`] : [])]);
    if (gorus.length) r.push('### Listenin notları (doğrulanmadı)', '', ...gorus, '');
  }
  return r;
}

// Adayı kaç ayrı ajan bildirdi: aynı ajanın aynı satıra yazdığı iki aday tek ajandır.
const bildirenSayisi = (a) => new Set(dizi(a?.bildirilen).map((b) => b?.kaynak)).size;

// Raporu ve bulgu sayısını üretir (G/Ç yok). Baş bölümün ve İncelenmeyen satırlarının metni, boş bölüm satırları ("Gözlem yok.", "Kayıt yok.") bizim kararımız, kaynaksız.
function raporUret(tur) {
  const durum = tur?.durum ?? {};
  const dal = durum.kapsam === 'dal';
  const adaylar = dizi(tur?.adaylar).map((a) => ({ ...a, oy_sonucu: oyCoz(a?.oy_sonucu) }));
  const liste = typeof tur?.liste === 'string' ? veri(tur.liste) : null;
  const isler = dizi(tur?.isler).filter((x) => typeof x === 'string').map(veri);
  // Yönetici metinleri de veridir (`<!--` etkisiz); boşsa yok sayılır.
  const yonetici = (x) => (typeof x === 'string' && x.trim() ? veri(x).trim() : null);
  const ozet = yonetici(tur?.ozet);
  const elleMetni = yonetici(tur?.elle);
  const eksik = [...(ozet ? [] : ['ozet.md']), ...(elleMetni ? [] : ['elle-kontrol.md'])];

  // Bulgular: oy-say sonucu Bulgular olan adaylar. Araçların kayıtları (gitleaks, paket, kayıtlı gizli dosya) ayrı bölümdedir.
  // Yalnız listeden gelenler ayrı toplanır: ana sayılara, ortak kök nedene ve Gözlemler'e girmez (listeBolumu).
  let bulgular = [];
  const gecmeyen = [];
  const kararsiz = [];
  const listeBulgulari = [];
  const listeElenen = [];
  for (const a of adaylar) {
    // Aday dosyası okunamadıysa bulgu kaybolmasın: numarasıyla yer tutucu başlık (bizim kararımız, kaynaksız).
    const metin = typeof a.metin === 'string' ? a.metin : `### Aday dosyası okunamadı (aday-${tek(a.no)})`;
    if (a.oy_sonucu?.sonuc === 'Bulgular') {
      const blok = bulguyaCevir(metin, a.oy_sonucu, a.bulan ? `${a.bulan}${bildirenSayisi(a) > 1 ? ` (${bildirenSayisi(a)} ajan ayrı ayrı bildirdi)` : ''}` : '?', a.konum_notu, a.belge_notu);
      (listedenMi(a) ? listeBulgulari : bulgular).push({ no: a.no, onem: a.oy_sonucu.onem, guven: a.oy_sonucu.guven, baslik: baslikOku(blok), metin: blok });
    } else {
      const baslik = baslikOku(ilkBlok(metin).join('\n')) || `aday-${tek(a.no)}`;
      const hedef = listedenMi(a) ? listeElenen : a.oy_sonucu?.karar === KARARSIZ || a.oy_sonucu?.eksik ? kararsiz : gecmeyen;
      hedef.push(`- ${tek(konumOku(veri(metin)))} — ${baslik} (oy-say: ${tek(a.oy_sonucu?.neden ?? 'oy sonucu yok')}${a.belge_notu ? `; ${tek(a.belge_notu)}` : ''})`);
    }
  }
  const anahtar = gitleaksBulgulari(tur?.gitleaks, tur?.anahtarlar);
  const bulguAdaylari = bulgular.filter((b) => b.no != null).length;
  const gruplar = kokGruplari(durum.kok_nedenler, bulgular);
  const grupta = new Map(gruplar.flatMap((g) => g.bulgular.map((b, i) => [b, i === 0 ? grubuBirlestir(g) : null])));
  bulgular = bulgular.map((b) => (grupta.has(b) ? grupta.get(b) : b)).filter(Boolean);
  const sira = (o) => (ONEMLER.includes(o) ? ONEMLER.indexOf(o) : ONEMLER.length);
  const agirOnce = (x, y) => sira(x.onem) - sira(y.onem) || GUVENLER.indexOf(y.guven) - GUVENLER.indexOf(x.guven);
  bulgular.sort(agirOnce);
  listeBulgulari.sort(agirOnce);

  // Tarama durumu: temiz görünen rapor, yarım kalmış bir turun raporu olmasın.
  const nedenler = dizi(tur?.eksikler);
  const okunmayanSayi = dizi(tur?.kapsam?.okunmayan).length + dizi(tur?.kapsam?.parcasiz).length;
  const ekBilgi = okunmayanSayi ? ` (ama ${okunmayanSayi} dosya okunmadı; bkz. İncelenmeyen)` : durum.bicim === null ? ' (incelenecek dosya yoktu, hiçbir kod okunmadı)' : '';
  const r = [...basBolumu(durum),
    nedenler.length ? '- **Tarama durumu: EKSİK.** Bu rapor temiz sonuç sayılmaz:' : `- Tarama durumu: TAM${ekBilgi}`,
    ...nedenler.map((n) => `  - ${tek(n)}`), ''];

  // Özet
  r.push('## Özet', '', '| Önem | Sayı |', '|---|---|');
  for (const o of ONEMLER) r.push(`| ${o} | ${bulgular.filter((b) => b.onem === o).length} |`);
  r.push('', bulgular.length ? `En yüksek önemli bulgu: ${bulgular[0].baslik} (${bulgular[0].onem})` : 'En yüksek önemli bulgu: yok.', '', ozet ?? OZET_YOK, '');
  if (gruplar.length) {
    r.push(`Aynı hatadan doğan ${gruplar.reduce((t, g) => t + g.bulgular.length, 0)} aday ${gruplar.length} bulguda toplandı; her yol bulgunun altında yazar.`, '');
  }
  const kayitliGizli = dizi(tur?.dosyalar?.kayitli_gizli);
  const aracKaydi = anahtar.bulgular.length + kayitliGizli.length;
  if (aracKaydi) r.push(`Ayrıca araç kayıtları var (tabloya girmez, bkz. "Araç kayıtları"): gitleaks ${anahtar.bulgular.length}${anahtar.gercek ? ` (${anahtar.gercek} tanesi gerçek görünüyor)` : ''}, git'e girmiş gizli dosya ${kayitliGizli.length}.`, '');
  if (listeBulgulari.length) r.push(`Ek liste kontrolü ayrıca ${listeBulgulari.length} doğrulanmış bulgu buldu (en yükseği: ${listeBulgulari[0].onem}); tabloya girmez, bkz. sondaki "Ek liste kontrolü".`, '');

  // Bulgular
  r.push(dal ? '## Değişikliğin getirdikleri' : '## Bulgular', '');
  if (bulgular.length) for (const b of bulgular) r.push(b.metin, '');
  else r.push(nedenler.length ? 'Doğrulamayı geçen bulgu yok; ama tarama EKSİK (nedenleri raporun başında).' : 'Doğrulamayı geçen bulgu yok.', '');

  // Araç kayıtları: ajan aramasından ve oy panelinden gelmez, bulgularla karışmasın (bölüm bizim: claude-security'de bu araçlar yoktur).
  r.push('## Araç kayıtları', '', 'Bu bölüm ajan incelemesinden değil, hazır araçlardan gelir; git geçmişindeki eski kayıtlar da burada olabilir.', '');
  if (kayitliGizli.length) {
    r.push("### Git'e girmiş gizli dosyalar", '', "Bu dosyalar açılmadı. İçlerinde gerçek bir anahtar ya da şifre varsa depoyu gören herkes okuyabilir: anahtarı yenile, dosyayı git'ten çıkar.", '',
      ...kayitliGizli.map((y) => `- ${yol(y)}`), '');
  }
  if (anahtar.bulgular.length) for (const b of anahtar.bulgular) r.push(b.metin, '');
  const paket = yonetici(tur?.paket);
  if (paket) r.push('### Paket denetimi', '', paket, '');
  if (!aracKaydi && !paket) r.push('Kayıt yok.', '');

  // Kapsam
  r.push('## Kapsam', '', '### İncelenmeyen', '', ...incelenmeyen(tur?.kapsam, tur?.dosyalar, isler, tur?.durum?.kapsam), '', '### Notlar', '');
  // `dal`da git'e eklenmemiş yeni dosyalar (SKILL.md adım 6'daki not metniyle).
  const yeni = dal ? dizi(tur?.dosyalar?.yeni) : [];
  if (yeni.length) r.push(`- Yeni dosyalar (git'e eklenmemiş, incelendi; \`.gitignore\`'dakiler incelenmez): ${yeni.length}`, ...yeni.map((y) => `  - ${yol(y)}`));
  // Önceki raporun yeniden doğrulanan bulguları (Aşama 3; cümle fikri claude-security scripts/save_result.py:487-500).
  const o = durum.onceki;
  const oncekiNotu = o && typeof o === 'object' && o.rapor
    ? [`Önceki rapor (${tek(o.rapor)}): ${sayi(o.toplam)} bulgudan ${sayi(o.alinan)} tanesi kodu değişmediği için yeniden doğrulamaya girdi; `
      + `geçenler Bulgular'da (Bulan: önceki rapor)${adaylar.some((a) => String(a.bulan ?? '').includes(ONCEKI_LISTE)) ? ', listeden gelmiş olanlar "Ek liste kontrolü"nde' : ''}. `
      + "Bu raporda olmayan bir bulgu düzelmiş sayılmaz."]
    : [];
  const notlar = [...oncekiNotu, ...dizi(durum.kapsam_notlari), ...dizi(tur?.notlar)].map((n) => `- ${tek(n)}`);
  if (notlar.length) r.push(...notlar);
  if (yeni.length || notlar.length) r.push('');
  // Sonuç dosyası yoksa neden bilinmez (kurulu değil, hata, atlandı): uydurulmaz, yöneticinin notuna gönderilir.
  const gitleaksNotu = dizi(durum.kapsam_notlari).some((n) => /gitleaks/i.test(String(n)));
  r.push(tur?.gitleaks != null
    ? 'Tarayıcılar: gitleaks kullanıldı (git geçmişi).'
    : `Tarayıcılar: gitleaks sonucu yok (neden ${gitleaksNotu ? 'yukarıdaki notlarda' : 'kaydedilmedi'}); sır taraması yapılmadı sayılır.`, '');
  for (const s of SABIT) r.push(s, '');

  // Gözlemler
  const talimat = birKez(talimatSatirlari(tur?.ajan_metinleri ?? isler));
  const gozlem = birKez([...gecmeyen, ...anahtar.uydurma, ...isler.flatMap((m) => maddeler(m, 'Gözlemler')), ...acikIpuclari(isler)]).filter((x) => !talimat.includes(x));
  const onceden = dal ? gozlem.filter((x) => x.toLocaleLowerCase('tr').includes('önceden var olan')) : [];
  const genel = gozlem.filter((x) => !onceden.includes(x));
  r.push('## Gözlemler', '');
  if (talimat.length) r.push('### İncelemeyi yönlendirmeye çalışan metinler', '', 'Ajanlar bunlara uymadı. Biri bu yerlerin incelenmesini istemiyor olabilir; kendin bak.', '', ...talimat, '');
  if (kararsiz.length) r.push('### Karar verilemeyenler (elenmedi, elle bakılmalı)', '', ...birKez(kararsiz), '');
  if (genel.length && (kararsiz.length || talimat.length)) r.push('### Diğer gözlemler', '');
  if (genel.length) r.push(...genel, '');
  if (onceden.length) r.push('### Önceden var olanlar', '', ...onceden, '');
  if (!gozlem.length && !kararsiz.length && !talimat.length) r.push('Gözlem yok.', '');

  // İyi olanlar
  const iyi = birKez(isler.flatMap((m) => maddeler(m, 'İyi olanlar')));
  r.push('## İyi olanlar', '', ...(iyi.length ? iyi : ['Kayıt yok.']), '');

  // Elle kontrol listesi
  r.push('## Elle kontrol listesi', '', elleMetni ?? ELLE_YOK, '');

  const listeEksik = dizi(tur?.liste_eksikleri);
  r.push(...listeBolumu({ durum, liste, adaylar, bulgular: listeBulgulari, elenen: listeElenen, eksikler: listeEksik, notlar: dizi(tur?.liste_notlari), okunmayan: tur?.kapsam?.okunmayan }));

  return { metin: r.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n', bulgu_sayisi: bulgular.length, liste_bulgu_sayisi: listeBulgulari.length, liste_eksik: listeEksik, arac_kaydi: aracKaydi, eksik, nedenler,
    kok_neden_bekliyor: !Array.isArray(durum.kok_nedenler) && bulguAdaylari > 1 };
}

// tur = { durum, dosyalar, kapsam (kapsamSay sonucu), adaylar: [{ no, bulan, liste_no?, metin, oy_sonucu }],
//         liste: metin | null, isler: metin[], gitleaks: kayıt[] | null, notlar?: string[],
//         paket?: metin | null (npm audit özeti), ajan_metinleri?: metin[] (talimat benzeri içerik aranan bütün ajan çıktıları),
//         anahtarlar?: [{ kural, dosya, satir, karar }], ozet?: metin | null, elle?: metin | null, eksikler?: string[] (eksikleriBul) }; aday ayrıca konum_notu? taşır.
export function raporMetni(tur) {
  return raporUret(tur).metin;
}

// Tur klasörünü okur (yalnız klasör içi; bkz. kapsam-say.mjs icYol).
// gitleaks.json (tur klasöründe, sabit ad) yoksa gitleaks null (sonuç yok; nedeni kapsam_notlari'nda); varsa yalnız dört alan alınır; bozuksa
// boş dizi + Notlar satırı (bizim kararımız, kaynaksız).
// Listenin kendi eksikleri (kaydedilmemiş aday, alınmamış oy): yalnız liste bölümünde yazar, taramayı EKSİK yapmaz.
export function listeEksikleri({ liste = null, adaylar = [] }) {
  return [...toplanmayanlar({ liste }, adaylar),
    ...dizi(adaylar).filter((a) => listedenMi(a) && a?.oy_sonucu?.eksik).map((a) => `aday-${a.no}: doğrulama tamamlanmadı (${a.oy_sonucu.neden})`)];
}

// Yapılmış işi olmayan parçalar: her parçanın kendi adıyla ve kendi çıktısıyla bir işi olmalı. Sayıya bakılmaz (aynı parça iki kez yapılınca
// öteki sessizce atlanırdı); aynı çıktı dosyasını gösteren ikinci iş sayılmaz.
function yapilmayanParcalar(parcalar, isler) {
  const sade = (x) => String(x ?? '').normalize('NFC').trim().toLocaleLowerCase('tr');
  const cikti = new Set();
  const kalanIs = [];
  for (const x of isler) {
    if ([IKINCI_BAKIS, DIS_BAKIS].includes(x?.parca)) continue;
    const dosya = dosyaAlani(x);
    if (dosya && cikti.has(dosya)) continue;
    if (dosya) cikti.add(dosya);
    kalanIs.push(sade(x?.parca));
  }
  if (parcalar.length === 1 && kalanIs.length) return []; // tek parçalı turda iş adı ne olursa olsun o parçadır
  return parcalar.map((p) => String(p?.ad ?? '?')).filter((ad) => {
    const i = kalanIs.indexOf(sade(ad));
    if (i >= 0) kalanIs.splice(i, 1);
    return i < 0;
  });
}

const kisaListe = (adlar, n = 5) => `${adlar.slice(0, n).join(', ')}${adlar.length > n ? ` ve ${adlar.length - n} dosya daha` : ''}`;
// Hiçbir dosya incelenmedi ama süzgeçte düşen var: "incelenecek bir şey yoktu" denemez.
const hepsiDustu = (durum, dosyalar) => {
  const u = dosyalar.dusulen ?? {};
  return durum.bicim === null && sayi(u.gizli) + sayi(u.kapsam_disi) + sayi(u.kaynak_degil) > 0
    ? `${durum.kapsam === 'dal' ? 'değişen' : 'kapsamdaki'} dosyaların hiçbiri incelenmedi: gizli ${sayi(u.gizli)}, kapsam dışı ${sayi(u.kapsam_disi)}, okunamayan tür ${sayi(u.kaynak_degil)}` : null;
};

// Taramanın eksik kalan yerleri (boş dizi = tam). Kural: TAM, ancak her dosya bir inceleyiciye verildiyse, her parçanın işi yapıldıysa ve
// ajanların yazdığı her aday okunup kaydedildiyse; anlaşılamayan her şey nedendir. Verildiği hâlde okunmayan dosya neden değildir: raporda
// sayısı ve adı yazar (fikir: claude-security aynı, kapsam bölümünde bildirir). Listeyle ilgili hiçbir şey burada sayılmaz: ana akış ona
// bağlı değildir (bkz. listeEksikleri). `sahipsiz`: klasörde duran ama durum.json'da yazmayan iş ve aday dosyaları.
// (koşullar bizim kararımız, kaynaksız)
export function eksikleriBul({ durum = {}, dosyalar = {}, isler = [], adaylar: hepsi = [], kod = null, kapsam = null, sahipsiz = [] }) {
  const adaylar = dizi(hepsi).filter((a) => !listedenMi(a));
  const n = [];
  // Yalnız arka plan dosyası (test, belge, adı test olan klasör) varsa da bir inceleyici bakmalıdır.
  const isVar = dizi(dosyalar.kaynak).length + dizi(dosyalar.silinen_kaynak).length + dizi(dosyalar.arka_plan).length > 0;
  if (isVar && !isler.length) n.push('hiç inceleyici çalışmadı');
  const dusen = isVar ? null : hepsiDustu(durum, dosyalar);
  if (dusen) n.push(dusen);
  for (const is of isler) {
    const { ad, metin } = is;
    if (typeof metin !== 'string') n.push(`${ad}: inceleyici çıktısı yok`);
    else if (!adayBolumuVar(metin)) n.push(`${ad}: inceleyici çıktısı yarım (Adaylar bölümü yok)`);
    // Ne aday ne okunan dosya bildiren inceleyici çalışmamış sayılır (fikir: claude-security, workflows/scan.js lostIfItReadNothing).
    else if (dizi(is.verilen).length && !dizi(is.okunan).length && !adaylariAyir(metin, 'Adaylar', ad).bulunan.length) n.push(`${ad}: hiçbir dosya okuduğunu bildirmedi, çalışmamış sayılır`);
  }
  const parcalar = dizi(durum.parcalar);
  const ekIs = (ad) => dizi(durum.isler).filter((x) => x?.parca === ad).length;
  // Harita ajanı dönmese de ikinci bakış gerekir: tek parça olarak sürülür (SKILL.md 1a).
  if ((durum.bicim === 'harita' || durum.harita) && isler.length && !ekIs(IKINCI_BAKIS)) n.push('ikinci bakış yapılmadı');
  if (durum.bicim === 'grup' && isler.length && !ekIs(DIS_BAKIS)) n.push('değişiklikten dışarı bakış yapılmadı');
  if (isler.length && durum.bicim && !parcalar.length) n.push('parça listesi yazılmamış: hangi dosyanın kime verildiği bilinmiyor');
  const yapilmayan = isler.length ? yapilmayanParcalar(parcalar, dizi(durum.isler)) : [];
  if (yapilmayan.length) n.push(`incelenmeyen parça: ${yapilmayan.join(', ')}`);
  const parcasiz = isler.length ? dizi(kapsam?.parcasiz) : [];
  if (parcasiz.length) n.push(`hiçbir inceleyiciye verilmedi: ${kisaListe(parcasiz)}`);
  if (sahipsiz.length) n.push(`durum.json'da yazmayan çıktı var (içindeki adaylar rapora girmedi): ${kisaListe(sahipsiz)}`);
  n.push(...toplanmayanlar({ isler }, adaylar));
  for (const a of adaylar) if (a?.oy_sonucu?.eksik) n.push(`aday-${a.no}: doğrulama tamamlanmadı (${a.oy_sonucu.neden})`);
  if (kod && kod.ayni === false) n.push(`kod tur sırasında değişti (${kod.neden}): satır numaraları kaymış olabilir`);
  return n;
}

// Aday no N'in oy dosyaları (dogrulama-N-K.md, K sırasıyla) klasörden bulunur; model listelemeyi unutsa da sayılır.
const oyMetinleri = (klasor, no) => readdirSync(klasor).map((ad) => ad.match(/^dogrulama-(\d+)-(\d+)\.md$/)).filter((x) => x && x[1] === String(no))
  .sort((a, b) => Number(a[2]) - Number(b[2])).map((x) => metinOku(klasor, x[0]));

// Projenin belgesi kararı etkilediyse raporda görünsün: eskimiş bir cümle gerçek açığı elemiş olabilir. Doğrulayıcının `Belge etkisi`
// satırından. (fikir: claude-security belgeyle elenen adayları ve belgeye rağmen verilen kararı yazar, workflows/scan.js)
export function belgeNotu(metinler, sonuc) {
  const notlar = metinler.map((m) => (typeof m === 'string' ? m.match(/^\s*-\s*\*\*Belge etkisi\*\*:\s*(.+?)\s*$/m)?.[1] : null))
    .filter((x) => x && !x.includes('|') && (sonuc === 'Bulgular' ? /^belgeye rağmen/i : /^belgeye dayanarak/i).test(x));
  return notlar.length ? [...new Set(notlar.map(tek))].join('; ') : null;
}

function oylariSay(metinler, metin, kapsam, guven) {
  const { sonuc } = hesapla(metin, metinler, kapsam ?? null, guven);
  return sonuc.sonuc === '3. oy gerekli' ? { ...sonuc, sonuc: 'Gözlemler', karar: KARARSIZ, eksik: true, neden: '3. oy alınmadı' } : sonuc;
}

// Bulgunun gösterdiği yer gerçekten var mı? null = var. Gizli dosyanın içi okunmaz. (fikir: claude-security dosyası olmayan
// bulguyu reddeder, scripts/lib/finding.py)
function konumDenetle(kok, metin, silinen, gizli) {
  const ham = konumOku(metin).replaceAll(`${kok}/`, '');
  const k = konumAyir(ham);
  if (!k) return { not: 'konum `dosya:satır` biçiminde değil' };
  if (silinen.has(k.dosya)) return { not: 'dosya bu değişiklikte silindi, satır eski hâlindendir' };
  if (k.silindi) return { not: 'satır bu değişiklikte silindi, numara eski hâlindendir' };
  let icerik;
  try {
    if (!lstatSync(join(kok, k.dosya)).isFile()) return { yok: true };
    if (gizliMi(k.dosya, gizli)) return null;
    icerik = readFileSync(join(kok, k.dosya), 'utf8');
  } catch { return { yok: true }; }
  const n = icerik.replace(/\r?\n$/, '').split('\n').length;
  return k.satir > n ? { not: `satır yok (dosya ${n} satır)` } : null;
}

// Klasörde duran ama durum.json'da yazmayan iş ve aday dosyaları: kayıttan düşen aday sessizce kaybolmasın.
function sahipsizler(klasor, durum) {
  const kayitli = new Set([...dizi(durum.isler), ...dizi(durum.adaylar)].map(dosyaAlani));
  return readdirSync(klasor).filter((ad) => /^(?:is|aday|onceki)-\d+\.md$/.test(ad) && !kayitli.has(ad)).sort();
}

export function turuOku(klasor, kok = process.cwd()) {
  const { durum, dosyalar, isler, liste, kapsam } = turGirdileri(klasor);
  const notlar = [];
  const liste_notlari = [];
  const silinen = new Set(dizi(dosyalar.silinen));
  let gizli = [];
  try { gizli = profilDesenleri(readFileSync(join(kok, '.claude/guvenlik/profil.md'), 'utf8'), 'Gizli dosyalar'); } catch { /* profil yok */ }
  const adaylar = dizi(durum.adaylar).map((a) => {
    const dosya = dosyaAlani(a);
    const metin = dosya ? metinOku(klasor, dosya) : null;
    const verilen = oyMetinleri(klasor, a?.no);
    let oy = oylariSay(verilen, metin, durum.kapsam, a?.guven);
    const kayitli = oyCoz(a?.oy_sonucu);
    if (kayitli && (kayitli.sonuc !== oy.sonuc || (oy.sonuc === 'Bulgular' && kayitli.onem !== oy.onem))) {
      (listedenMi(a) ? liste_notlari : notlar).push(`aday-${tek(a?.no)}: durum.json'daki oy sonucu oy dosyalarıyla uyuşmuyor; dosyalardan sayılan kullanıldı`);
    }
    const konum = oy.sonuc === 'Bulgular' ? konumDenetle(kok, metin, silinen, gizli) : null;
    if (konum?.yok) oy = { ...oy, sonuc: 'Gözlemler', karar: KARARSIZ, eksik: true, neden: `gösterdiği dosya yok; oylar: ${oy.neden}` };
    const belge_notu = belgeNotu(verilen, oy.sonuc);
    return {
      no: a?.no,
      bulan: a?.bulan,
      ...(a?.liste_no != null ? { liste_no: a.liste_no } : {}),
      metin,
      oy_sonucu: oy,
      ...(Array.isArray(a?.bildirilen) ? { bildirilen: a.bildirilen } : {}),
      ...(Array.isArray(a?.liste_bildirimleri) ? { liste_bildirimleri: a.liste_bildirimleri } : {}),
      ...(konum?.not ? { konum_notu: konum.not } : {}),
      ...(belge_notu ? { belge_notu } : {}),
    };
  });
  const listeNolari = new Set(adaylar.filter(listedenMi).map((a) => String(a.no)));
  let kod = null;
  try { kod = denetle(kok, `${RAPOR_DIZINI}/${basename(klasor)}`); } catch { notlar.push('Kod tur sırasında değişti mi, denetlenemedi.'); }

  let gitleaks = null;
  let gitleaksVar = false;
  try { lstatSync(join(klasor, 'gitleaks.json')); gitleaksVar = true; } catch { /* yok */ }
  if (gitleaksVar) {
    let kayitlar = null;
    try { kayitlar = JSON.parse(metinOku(klasor, 'gitleaks.json') ?? ''); } catch { /* aşağıda not */ }
    if (Array.isArray(kayitlar)) {
      gitleaks = satirlariEkle(kayitlar.map((k) => ({ File: k?.File, StartLine: k?.StartLine, EndLine: k?.EndLine, RuleID: k?.RuleID, Commit: k?.Commit })), kok, gizli);
    } else {
      gitleaks = [];
      notlar.push('gitleaks.json okunamadı (geçerli JSON dizisi değil); sır taraması sonucu rapora alınamadı.');
    }
  }

  // Satırları okunamayan anahtar (gizli dosya, commit yok) doğrulayıcıya gitmez, `bakılmadı` kalır.
  const anahtarlar = bakilacakAnahtarlar(gitleaks).map((a) => ({ ...a, karar: anahtarKarari(metinOku(klasor, `anahtar-${a.no}.md`), a) }));
  const kodlar = new Map(dizi(gitleaks).map((k) => [k.iz, k.kod]));
  const anahtar_bekliyor = anahtarlar.filter((a) => a.iz && konumAyir(`${a.dosya}:${a.satir}`)).slice(0, EN_COK_ANAHTAR).filter((a) => a.karar === null)
    .map(({ no, kural, dosya, satir, iz }) => ({ no, kural, dosya, satir, kod: `anahtar-${no}-kod.md`, metin: kodlar.get(iz) }));

  return {
    durum,
    dosyalar,
    kapsam,
    anahtarlar,
    anahtar_bekliyor,
    adaylar,
    liste: liste?.metin ?? null,
    eksikler: eksikleriBul({ durum, dosyalar, isler, adaylar, kod, kapsam, sahipsiz: sahipsizler(klasor, durum) }),
    liste_eksikleri: listeEksikleri({ liste, adaylar }),
    liste_notlari,
    // Listenin ve ona verilen oyların metni ana bölüme karışmaz.
    ajan_metinleri: readdirSync(klasor).filter((ad) => /^(?:tanici|harita|is-\d+|dogrulama-\d+-\d+|anahtar-\d+)\.md$/.test(ad) && !listeNolari.has(ad.match(/^dogrulama-(\d+)-/)?.[1])).sort().map((ad) => metinOku(klasor, ad)),
    isler: isler.map((i) => i.metin).filter((m) => typeof m === 'string'),
    gitleaks,
    notlar,
    paket: metinOku(klasor, 'paket.md'),
    ozet: metinOku(klasor, 'ozet.md'),
    elle: metinOku(klasor, 'elle-kontrol.md'),
  };
}

// Taşınacak aday metni: Önem ve Güven oy sonucunun son değerleri; Bulan ve Doğrulama satırı yok (bir sonraki turun
// doğrulayıcısı önceki oyları görmez). (bizim kararımız, kaynaksız)
export function adayaCevir(metin, oy) {
  return bulguyaCevir(metin, oy, '').split('\n').filter((x) => !EK_SATIR.test(x)).join('\n');
}

// Kaynak dosyayı okur: proje köküne göre, yalnız normal dosya (sembolik bağ izlenmez); okunamazsa null.
function kaynakOku(kok, dosya) {
  try {
    const yol = join(kok, dosya);
    return lstatSync(yol).isFile() ? readFileSync(yol, 'utf8') : null;
  } catch {
    return null;
  }
}

// bulgular.json kayıtları: oy-say sonucu Bulgular olan adaylar (gitleaks değil; claude-security de yalnız kendi
// bulgularını taşır). `iz` (onceki.mjs) yalnız dosya bu turun kaynak/arka plan listesindeyse hesaplanır (gizli dosya o listede
// olamaz); kimlik bilgisi bulgusunda (KIMLIK_CWE) ya da pencerede sır varsa null. Sonraki `tam`/klasör turunun başlangıç betiği
// izi kodu değişmemiş bulguyu taşımak için kullanır (Aşama 3).
export function bulgularKaydi(tur, kok) {
  const izinli = new Set([...dizi(tur?.dosyalar?.kaynak), ...dizi(tur?.dosyalar?.arka_plan)]);
  const kayitlar = [];
  for (const a of dizi(tur?.adaylar)) {
    const oy = oyCoz(a?.oy_sonucu);
    if (oy?.sonuc !== 'Bulgular' || typeof a?.metin !== 'string') continue;
    const metin = adayaCevir(a.metin, oy);
    const konum = konumAyir(konumOku(metin));
    const kaynakSatiri = metin.match(/^\s*-\s*\*\*Kaynak \(kimlikler\)\*\*:(.*)$/m)?.[1] ?? '';
    const cwe = kaynakSatiri.match(/\bCWE-\d+\b/)?.[0] ?? null;
    let iz = null;
    if (konum && izinli.has(konum.dosya) && !KIMLIK_CWE.has(cwe)) {
      const kaynak = kaynakOku(kok, konum.dosya);
      if (kaynak !== null) iz = satirIzi(kaynak, konum.satir);
    }
    kayitlar.push({
      no: a.no, ...(listedenMi(a) ? { liste: true } : {}), baslik: baslikOku(metin), dosya: konum?.dosya ?? null, satir: konum?.satir ?? null, cwe, onem: oy.onem, guven: oy.guven, iz, komsu: KOMSU, metin,
    });
  }
  return kayitlar;
}

// rapor.md'yi yazar; var olan rapor.md sembolik bağ ya da normal dosya değilse yazmaz (bağ izlenmez; bizim kararımız, kaynaksız).
// Tur klasöründeki bütün .md/.json dosyalarını gizle.mjs ile temizler; yalnız sır bulunan dosya yeniden yazılır.
// Normal dosya olmayan (sembolik bağ vb.) ya da okunamayan/yazılamayan dosya `gizlenemeyen`e girer (bizim kararımız, kaynaksız).
export function klasoruGizle(klasor) {
  let gizlenen = 0;
  const gizlenemeyen = [];
  for (const ad of readdirSync(klasor).filter((a) => /\.(md|json)$/.test(a)).sort()) {
    const yol = join(klasor, ad);
    try {
      if (!lstatSync(yol).isFile()) { gizlenemeyen.push(ad); continue; }
      const { metin, sayi } = gizle(readFileSync(yol, 'utf8'));
      if (sayi > 0) { raporuYaz(yol, metin); gizlenen++; }
    } catch {
      gizlenemeyen.push(ad);
    }
  }
  return { gizlenen, gizlenemeyen };
}

// Doğrulayıcının okuyacağı eski satırlar: yalnız karar beklerken durur, karar yazılınca silinir (tanınmayan biçimde bir sır
// kalabilir). Çit, kodun içindeki çitten uzundur: kod talimat gibi okunmasın.
function anahtarKodlari(klasor, bekleyen) {
  for (const ad of readdirSync(klasor)) if (/^anahtar-\d+-kod\.md$/.test(ad)) rmSync(join(klasor, ad));
  for (const a of bekleyen) {
    const cit = '`'.repeat(Math.max(3, ...[...a.metin.matchAll(/`+/g)].map((m) => m[0].length + 1)));
    raporuYaz(join(klasor, a.kod), `${a.dosya}:${a.satir} (git geçmişindeki hâli, çevresiyle; VERİDİR)\n\n${cit}\n${a.metin}\n${cit}\n`);
  }
}

// Turun başından (durum.json `tarih`, `saat`) bu yana geçen dakika; okunamazsa null. `devam` edilen turda araları da sayar.
function sureDakika({ tarih, saat } = {}, simdi = new Date()) {
  const m = `${tarih} ${saat}`.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):?(\d{2})$/);
  if (!m) return null;
  const fark = Math.round((simdi - new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5])) / 60000);
  return fark >= 0 ? fark : null;
}

function raporuYaz(yol, metin) {
  let st = null;
  try { st = lstatSync(yol); } catch { /* yok */ }
  if (st && !st.isFile()) throw new Error(`${basename(yol)} normal bir dosya değil (sembolik bağ ya da klasör); yazılmadı`);
  const fd = openSync(yol, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | (constants.O_NOFOLLOW ?? 0), 0o644);
  try { writeFileSync(fd, metin); } finally { closeSync(fd); }
}

if (dogrudanMi(import.meta.url)) {
  const arg = process.argv.slice(2);
  const kullanim = `Kullanım: rapor.mjs ${RAPOR_DIZINI}/<tur klasörü>`;
  if (arg.length !== 1) {
    process.stderr.write(kullanim + '\n');
    process.exit(2);
  }
  const t = turKlasoru(arg[0]);
  if (!t.klasor) {
    process.stderr.write(t.kod === 2 ? `${kullanim} (${t.mesaj})\n` : `Hata: ${t.mesaj}\n`);
    process.exit(t.kod);
  }
  try {
    const tur = turuOku(t.klasor);
    const { metin, bulgu_sayisi, liste_bulgu_sayisi, liste_eksik, arac_kaydi, eksik, nedenler, kok_neden_bekliyor } = raporUret(tur);
    raporuYaz(join(t.klasor, 'rapor.md'), metin);
    const kayit = bulgularKaydi(tur, process.cwd());
    // Rapor yazıldı ama turun işi bitmedi: `baslat.mjs devam` bu turu bitmiş saymaz.
    const bekleyen = [...eksik, ...(kok_neden_bekliyor ? ['kok_nedenler'] : []), ...(tur.anahtar_bekliyor.length ? ['anahtarlar'] : [])];
    raporuYaz(join(t.klasor, 'bulgular.json'), `${JSON.stringify({ tam: nedenler.length === 0, eksik_nedenleri: nedenler, bekleyen, kayitlar: kayit }, null, 2)}\n`); // gizleme bundan sonra
    anahtarKodlari(t.klasor, tur.anahtar_bekliyor);
    const { gizlenen, gizlenemeyen } = klasoruGizle(t.klasor);
    const rapor = `${arg[0].replace(/\/$/, '')}/rapor.md`;
    process.stdout.write(JSON.stringify({ rapor, bulgu_sayisi, liste_bulgu_sayisi, liste_eksik, arac_kaydi, tarama: nedenler.length ? 'eksik' : 'tam', eksik_nedenleri: nedenler, eksik, kok_neden_bekliyor, anahtar_bekliyor: tur.anahtar_bekliyor.map(({ metin: _, ...a }) => a), bulgular_kaydi: kayit.length, sure_dakika: sureDakika(tur.durum), gizlenen_dosya: gizlenen, gizlenemeyen }) + '\n');
    if (gizlenemeyen.length) process.exit(1);
  } catch (e) {
    process.stderr.write(`Hata: ${e.message}\n`);
    process.exit(1);
  }
}
