// Rapor betiği: tur klasöründeki kayıtlardan raporun sabit bölümlerini yazar (bulgular, oy kaydı, sayı tablosu,
// kapsam, gözlemler, iyi olanlar); yöneticinin iki metnini tur klasöründeki `ozet.md` ve `elle-kontrol.md`'den alır.
// Kullanım (proje kökünden): node .claude/skills/guvenlik-turu/scripts/rapor.mjs <tur klasörü>
//   <tur klasörü> = .claude/guvenlik/raporlar/<YYYY-AA-GG>-<SSDD>-<kapsam-adı> (göreli, `..` yok).
// Okur (yalnız tur klasörü içinden): durum.json, dosyalar.json, isler[].dosya, liste.dosya,
// adaylar[].dosya, dogrulama-N-K.md (oyları kendisi yeniden sayar), gitleaks.json, anahtar-K.md (test dosyasındaki anahtarın kararı), ozet.md, elle-kontrol.md. Yazar: <tur klasörü>/rapor.md (üzerine); sonra klasördeki
// bütün .md/.json dosyalarını gizle.mjs ile temizler (yalnız sır bulunanlar yeniden yazılır; durum.json'da sır yoksa dokunulmaz).
// Tarama durumu (TAM / EKSİK + nedenler) raporun başına yazılır; eksik tur sonraki turda "önceki rapor" sayılmaz.
// Fikir: claude-security doğrulamanın ne kadar tamamlandığını kodla hesaplayıp yazar (scripts/render_report.py).
// Çıktı: {"rapor":…,"bulgu_sayisi":N,"tarama":"tam|eksik","eksik_nedenleri":[…],"eksik":[…],"kok_neden_bekliyor":true|false,"gizlenen_dosya":N,"gizlenemeyen":[…]}. Çıkış 2 = kullanım hatası;
// 1 = işlem hatası ya da gizlenemeyen dosya var.
// Biçim: guvenlik-bilgi/reference/bulgu-sablonu.md "Rapor biçimi". Fikir: claude-security raporu modele değil
// betiğe yazdırır (scripts/render_report.py) ve her bulguda oy dökümünü gösterir (scripts/lib/report.py). Kod kopyalanmadı.
// Gizleme turun sonunda tek adımda ve kodla yapılır (fikir: claude-security sırları son adımda siler, adımı iş akışı
// kodu çağırır, ara dosyaları da siler; README "Once these files are written…"). Model hatırlamak zorunda değildir.
import { lstatSync, openSync, readFileSync, readdirSync, writeFileSync, closeSync, constants } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bolumler, turKlasoru, turGirdileri, metinOku, dosyaAlani, RAPOR_DIZINI } from './kapsam-say.mjs';
import { gizle } from './gizle.mjs';
import { satirIzi, konumAyir, KIMLIK_CWE } from './onceki.mjs';
import { hesapla, oyOku, KARARSIZ } from './oy-say.mjs';
import { denetle } from './baslat.mjs';
import { DEGISINCE_KAYNAK, belgeMi, gizliMi, profilDesenleri, testDosyasiMi } from './dosya-listesi.mjs';

// İkinci bakış işinin durum.json `isler[].parca` adı (SKILL.md 3b2; yalnız haritalı tur).
export const IKINCI_BAKIS = 'ikinci bakış';
const GUVENLER = ['düşük', 'orta', 'yüksek'];
const ONEMLER = ['kritik', 'önemli', 'küçük'];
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
const EK_SATIR = /^\s*-\s*\*\*(?:Bulan|Doğrulama|Konum denetimi)\*\*:/;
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
export function bulguyaCevir(adayMetni, oy = {}, bulan = '?', konumNotu = null) {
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
    ...(konumNotu ? [`- **Konum denetimi**: ${tek(konumNotu)}; elle doğrula`] : []));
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

// gitleaks kaydından yalnız File, StartLine, RuleID, Commit okunur; Secret, Match ve öteki alanlar hiç okunmaz.
const gitleaksKayitlari = (kayitlar) => dizi(kayitlar).filter((k) => k && typeof k === 'object').map((k) => ({
  kural: tek(k.RuleID), dosya: tek(k.File), satir: Number.isFinite(Number(k.StartLine)) ? Number(k.StartLine) : '?', commit: tek(k.Commit),
}));
const anahtarKimligi = (a) => JSON.stringify([a.kural, a.dosya, a.satir]);

// Test dosyasındaki anahtarlar (kural + dosya + satır bir kez), 1'den numaralı: K. anahtarın doğrulayıcı çıktısı `anahtar-K.md`.
// Yer tek başına önemi belirlemez: anahtar gerçekse test dosyasında da sızıntıdır (fikir: claude-security agents/scan-verifier.md).
export function testAnahtarlari(kayitlar) {
  const tekil = new Map(gitleaksKayitlari(kayitlar).filter((a) => testDosyasiMi(a.dosya)).map((a) => [anahtarKimligi(a), a]));
  return [...tekil.values()].map(({ kural, dosya, satir }, i) => ({ no: i + 1, kural, dosya, satir }));
}

// Bir turda bakılacak en çok test anahtarı; kalanlar `küçük` ve notlu yazılır (maliyet; sayı bizim kararımız, kaynaksız).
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

// gitleaks bulguları: aynı (kural, dosya, satır, commit) bir kez yazılır (bizim kararımız, kaynaksız). Önem `önemli`; test dosyasında
// doğrulayıcının kararına göre: gerçek → `önemli`, uydurma → Gözlemler, belirsiz ya da bakılmadı → `küçük` + uyarı (ayrinti.md).
function gitleaksBulgulari(kayitlar, anahtarlar) {
  const kararlar = new Map(dizi(anahtarlar).map((a) => [anahtarKimligi(a), a.karar]));
  const bulgular = [];
  const uydurma = [];
  const goruldu = new Set();
  for (const k of gitleaksKayitlari(kayitlar)) {
    const kimlik = JSON.stringify([k.kural, k.dosya, k.satir, k.commit]);
    if (goruldu.has(kimlik)) continue;
    goruldu.add(kimlik);
    const yer = `${k.dosya}:${k.satir}`;
    const testte = testDosyasiMi(k.dosya);
    const karar = testte ? kararlar.get(anahtarKimligi(k)) ?? null : null;
    if (karar === 'uydurma') {
      uydurma.push(`- ${yer} — [gitleaks] ${k.kural}: test dosyasındaki anahtar gerçek değil (1 doğrulayıcı; ayrıntı tur klasöründeki anahtar dosyasında)`);
      continue;
    }
    const onem = testte && karar !== 'gerçek' ? 'küçük' : 'önemli';
    const baslik = `[gitleaks] ${k.kural} ${yer}`;
    const dogrulama = karar === 'gerçek' ? '1 doğrulayıcı: anahtar gerçek görünüyor (canlı mı, denenmedi)'
      : karar === 'belirsiz' ? '1 doğrulayıcı: gerçek mi, anlaşılamadı' : testte ? 'bakılmadı' : 'doğrulayıcıya gitmez';
    bulgular.push({
      onem,
      guven: null, // güven yok; aynı önemde en sona (bizim kararımız, kaynaksız)
      baslik,
      metin: [`### ${baslik}`, `- **Önem**: ${onem}`, `- **Konum (dosya:satır)**: ${yer}`, `- **Commit**: ${k.commit}`, `- **Doğrulama**: ${dogrulama}`,
        ...(onem === 'küçük' ? ['- **Not**: test dosyasında; yalnız test için üretildiyse sorun değil. Gerçek bir hizmette kullanılıyorsa önemli say ve anahtarı hemen yenile.'] : [])].join('\n'),
    });
  }
  return { bulgular, uydurma: [...new Set(uydurma)] };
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

// Adı yüzünden (`build`, `vendor`…) arka plana ayrılan klasörler: ürün kodu orada olabilir, kullanıcı görsün.
// (fikir: claude-security arka planda bıraktığı klasörleri nedeniyle yazar, agents/scan-inventory.md)
function arkaPlandakiUrun(arkaPlan) {
  const sayilar = new Map();
  for (const y of dizi(arkaPlan)) {
    const p = String(y).split('/');
    const i = p.slice(0, -1).findIndex((x) => DEGISINCE_KAYNAK.has(x));
    if (i < 0 || belgeMi(y)) continue;
    const klasor = p.slice(0, i + 1).join('/');
    sayilar.set(klasor, (sayilar.get(klasor) ?? 0) + 1);
  }
  if (!sayilar.size) return [];
  return ['- Adı yüzünden incelenmeyen klasörler (içinde kendi kodun varsa `/guvenlik-turu <klasör>` ile ayrıca tara):',
    ...[...sayilar].map(([k, n]) => `  - ${yol(k)}/: ${n} dosya`)];
}

function incelenmeyen(kapsam, dosyalar, isler, liste) {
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
    ...arkaPlandakiUrun(dosyalar?.arka_plan),
    `- Silinen dosyalar: ${silinen.length}`,
    ...silinen.map((y) => `  - ${yol(y)}: silindi`),
    // İnceleyicilerin (`## Kapsam` > `### İncelenmeyen`) ve liste ajanının (`## İncelenmeyen`) nedenli satırları, aynı satır bir kez
    // (fikir: claude-security raporun Kapsam bölümünde neyin neden incelenmediğini söyler, README "Coverage section").
    ...birKez([
      ...isler.flatMap((m) => maddeMetinleri(bolumler(bolumler(m, 2).get('Kapsam') ?? '', 3).get('İncelenmeyen')).map((x) => `- inceleyici: ${x}`)),
      ...(liste ? maddeMetinleri(bolumler(liste, 2).get('İncelenmeyen')).map((x) => `- liste: ${x}`) : []),
    ]),
    // npm audit yalnız kökte çalışır: kök dışındaki package.json klasörleri denetlenmedi (genel rapor M12).
    ...dizi(dosyalar?.paket_klasorleri).map((k) => `- ${yol(k)}/package.json: npm audit yalnız kökte çalışır, bu klasörün paketleri denetlenmedi`),
  ];
}

// İnceleyicilerin `## Yarım kalan ipuçları` satırlarından kapanmayanlar. İpucunu ikinci bakış (bir iş çıktısı) ya da liste ajanı
// `## İpuçları`nda aynı konumla kapatır; `doğrulanamadı` kapatmaz ama bakıldığını gösterir. Hiçbiri yoksa hepsi yazılır:
// ipucu sessizce kaybolmaz. (ipuçlarını izleme fikri claude-security workflows/scan.js; eşleme bizim kararımız, kaynaksız)
const ipucuKonumu = (m) => m.split(/\s/)[0].replace(/^`|`$/g, '').replace(/:$/, '');
function acikIpuclari(isler, liste) {
  const oku = (metin, bolum) => maddeMetinleri(bolumler(metin, 2).get(bolum)).filter((x) => !/^yok\.?$/i.test(x));
  const sonuclar = [...isler, ...(liste ? [liste] : [])].flatMap((m) => oku(m, 'İpuçları'));
  const kapanan = new Set(sonuclar.filter((x) => !x.includes('doğrulanamadı')).map(ipucuKonumu));
  const bakilan = new Set(sonuclar.map(ipucuKonumu));
  return isler.flatMap((m) => oku(m, 'Yarım kalan ipuçları')).filter((x) => !kapanan.has(ipucuKonumu(x)))
    .map((x) => `- ${x} (yarım kalan ipucu: ${bakilan.has(ipucuKonumu(x)) ? 'bakıldı, doğrulanamadı' : 'peşine düşülmedi'})`);
}

// Ortak kök neden grupları: yönetici durum.json `kok_nedenler`e yazar ([{ neden, adaylar: [no] }]); betik yalnız rapora giren
// adayları alır, her aday tek grupta, en az iki üyeli grup kalır. Bulgular birleşmez; sayı ve önem değişmez. (fikir: claude-security
// doğrulamadan sonra ortak kusura dayanan bulguları gruplar, workflows/scan.js; ayrı ajan yok, biçim bizim)
function kokGruplari(ham, bulgular) {
  const kalan = new Map(bulgular.filter((b) => b.no != null).map((b) => [String(b.no), b]));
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

// Raporu ve bulgu sayısını üretir (G/Ç yok). Baş bölümün ve İncelenmeyen satırlarının metni, liste çıktısında konu
// tablosu yokken yazılan not, boş bölüm satırları ("Gözlem yok.", "Kayıt yok.") bizim kararımız, kaynaksız.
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

  // Bulgular: oy-say sonucu Bulgular olan adaylar + gitleaks.
  const bulgular = [];
  const gecmeyen = [];
  const kararsiz = [];
  for (const a of adaylar) {
    // Aday dosyası okunamadıysa bulgu kaybolmasın: numarasıyla yer tutucu başlık (bizim kararımız, kaynaksız).
    const metin = typeof a.metin === 'string' ? a.metin : `### Aday dosyası okunamadı (aday-${tek(a.no)})`;
    if (a.oy_sonucu?.sonuc === 'Bulgular') {
      const blok = bulguyaCevir(metin, a.oy_sonucu, a.bulan ?? '?', a.konum_notu);
      bulgular.push({ no: a.no, onem: a.oy_sonucu.onem, guven: a.oy_sonucu.guven, baslik: baslikOku(blok), metin: blok });
    } else {
      const baslik = baslikOku(ilkBlok(metin).join('\n')) || `aday-${tek(a.no)}`;
      const hedef = a.oy_sonucu?.karar === KARARSIZ || a.oy_sonucu?.eksik ? kararsiz : gecmeyen;
      hedef.push(`- ${tek(konumOku(veri(metin)))} — ${baslik} (oy-say: ${tek(a.oy_sonucu?.neden ?? 'oy sonucu yok')})`);
    }
  }
  const anahtar = gitleaksBulgulari(tur?.gitleaks, tur?.anahtarlar);
  bulgular.push(...anahtar.bulgular);
  const sira = (o) => (ONEMLER.includes(o) ? ONEMLER.indexOf(o) : ONEMLER.length);
  bulgular.sort((x, y) => sira(x.onem) - sira(y.onem) || GUVENLER.indexOf(y.guven) - GUVENLER.indexOf(x.guven));

  const gruplar = kokGruplari(durum.kok_nedenler, bulgular);
  for (const g of gruplar) for (const b of g.bulgular) b.metin = b.metin.replace(/^- \*\*Doğrulama\*\*:.*$/m, (s) => `${s}\n- **Ortak kök neden**: ${g.neden} (bkz. Özet)`);

  // Tarama durumu: temiz görünen rapor, yarım kalmış bir turun raporu olmasın.
  const nedenler = dizi(tur?.eksikler);
  const okunmayanSayi = dizi(tur?.kapsam?.okunmayan).length + dizi(tur?.kapsam?.parcasiz).length;
  const r = [...basBolumu(durum),
    nedenler.length ? '- **Tarama durumu: EKSİK.** Bu rapor temiz sonuç sayılmaz:' : `- Tarama durumu: TAM${okunmayanSayi ? ` (ama ${okunmayanSayi} dosya okunmadı; bkz. İncelenmeyen)` : ''}`,
    ...nedenler.map((n) => `  - ${tek(n)}`), ''];

  // Özet
  r.push('## Özet', '', '| Önem | Sayı |', '|---|---|');
  for (const o of ONEMLER) r.push(`| ${o} | ${bulgular.filter((b) => b.onem === o).length} |`);
  r.push('', bulgular.length ? `En yüksek önemli bulgu: ${bulgular[0].baslik} (${bulgular[0].onem})` : 'En yüksek önemli bulgu: yok.', '', ozet ?? OZET_YOK, '');
  if (gruplar.length) {
    r.push('Ortak kök neden (önce buna bak: tek düzeltme gruptaki bulguların hepsini ilgilendirir; düzeltince her birini yine ayrı kontrol et):', '');
    for (const g of gruplar) r.push(`- ${g.neden}`, ...g.bulgular.map((b) => `  - ${b.baslik} (${b.onem})`));
    r.push('');
  }

  // Bulgular
  r.push(dal ? '## Değişikliğin getirdikleri' : '## Bulgular', '');
  if (bulgular.length) for (const b of bulgular) r.push(b.metin, '');
  else r.push(nedenler.length ? 'Doğrulamayı geçen bulgu yok; ama tarama EKSİK (nedenleri raporun başında).' : 'Doğrulamayı geçen bulgu yok.', '');

  // Kapsam
  r.push('## Kapsam', '', '### Konu kontrolü', '');
  if (liste === null) r.push('Liste ajanı dönmedi, konu tablosu yok.');
  else if (!bolumler(liste, 2).has('Konu kontrolü')) r.push('Liste çıktısında `## Konu kontrolü` bölümü yok, konu tablosu yok.');
  else {
    const esle = new Map(adaylar.filter((a) => a?.liste_no != null).map((a) => [String(a.liste_no).replace(/^yeni-/, ''), a.no]));
    // Doğrulamayı geçemeyen aday tabloda bulgu sanılmasın: `aday-N (geçmedi)`; bilinmeyen numara olduğu gibi kalır. (N3; bizim kararımız, kaynaksız)
    const gecti = new Map(adaylar.map((a) => [String(a?.no), a?.oy_sonucu?.sonuc === 'Bulgular']));
    r.push(bolumler(liste, 2).get('Konu kontrolü').replace(/\b(yeni|aday)-(\d+)\b/g, (t, tur, k) => {
      const no = tur === 'yeni' ? (esle.has(k) ? String(esle.get(k)) : null) : k;
      if (no === null) return t; // eşlenmemiş yeni-K olduğu gibi
      return `aday-${tek(no)}${gecti.has(no) && !gecti.get(no) ? ' (geçmedi)' : ''}`;
    }));
  }
  r.push('', '### İncelenmeyen', '', ...incelenmeyen(tur?.kapsam, tur?.dosyalar, isler, liste), '', '### Notlar', '');
  // `dal`da git'e eklenmemiş yeni dosyalar (SKILL.md adım 6'daki not metniyle).
  const yeni = dal ? dizi(tur?.dosyalar?.yeni) : [];
  if (yeni.length) r.push(`- Yeni dosyalar (git'e eklenmemiş, incelendi; \`.gitignore\`'dakiler incelenmez): ${yeni.length}`, ...yeni.map((y) => `  - ${yol(y)}`));
  // Önceki raporun yeniden doğrulanan bulguları (Aşama 3; cümle fikri claude-security scripts/save_result.py:487-500).
  const o = durum.onceki;
  const oncekiNotu = o && typeof o === 'object' && o.rapor
    ? [`Önceki rapor (${tek(o.rapor)}): ${sayi(o.toplam)} bulgudan ${sayi(o.alinan)} tanesi kodu değişmediği için yeniden doğrulamaya girdi; `
      + "geçenler Bulgular'da (Bulan: önceki rapor). Bu raporda olmayan bir bulgu düzelmiş sayılmaz."]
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
  const gozlem = birKez([...gecmeyen, ...anahtar.uydurma, ...isler.flatMap((m) => maddeler(m, 'Gözlemler')), ...acikIpuclari(isler, liste), ...(liste ? maddeler(liste, 'Gözlemler') : [])]);
  const onceden = dal ? gozlem.filter((x) => x.toLocaleLowerCase('tr').includes('önceden var olan')) : [];
  const genel = gozlem.filter((x) => !onceden.includes(x));
  r.push('## Gözlemler', '');
  if (kararsiz.length) r.push('### Karar verilemeyenler (elenmedi, elle bakılmalı)', '', ...birKez(kararsiz), '');
  if (genel.length && kararsiz.length) r.push('### Diğer gözlemler', '');
  if (genel.length) r.push(...genel, '');
  if (onceden.length) r.push('### Önceden var olanlar', '', ...onceden, '');
  if (!gozlem.length && !kararsiz.length) r.push('Gözlem yok.', '');

  // İyi olanlar
  const iyi = birKez(isler.flatMap((m) => maddeler(m, 'İyi olanlar')));
  r.push('## İyi olanlar', '', ...(iyi.length ? iyi : ['Kayıt yok.']), '');

  // Elle kontrol listesi
  r.push('## Elle kontrol listesi', '', elleMetni ?? ELLE_YOK, '');

  return { metin: r.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n', bulgu_sayisi: bulgular.length, eksik, nedenler,
    kok_neden_bekliyor: !Array.isArray(durum.kok_nedenler) && bulgular.filter((b) => b.no != null).length > 1 };
}

// tur = { durum, dosyalar, kapsam (kapsamSay sonucu), adaylar: [{ no, bulan, liste_no?, metin, oy_sonucu }],
//         liste: metin | null, isler: metin[], gitleaks: kayıt[] | null, notlar?: string[],
//         anahtarlar?: [{ kural, dosya, satir, karar }], ozet?: metin | null, elle?: metin | null, eksikler?: string[] (eksikleriBul) }; aday ayrıca konum_notu? taşır.
export function raporMetni(tur) {
  return raporUret(tur).metin;
}

// Tur klasörünü okur (yalnız klasör içi; bkz. kapsam-say.mjs icYol).
// gitleaks.json (tur klasöründe, sabit ad) yoksa gitleaks null (sonuç yok; nedeni kapsam_notlari'nda); varsa yalnız dört alan alınır; bozuksa
// boş dizi + Notlar satırı (bizim kararımız, kaynaksız).
// Taramanın eksik kalan yerleri (boş dizi = tam). Liste ajanının dönmemesi eksik saymaz: ana akış ona bağlı değildir, konu
// tablosunun olmadığı Kapsam'da yazar. (koşullar bizim kararımız, kaynaksız)
export function eksikleriBul({ durum = {}, dosyalar = {}, isler = [], adaylar = [], kod = null }) {
  const n = [];
  const isVar = dizi(dosyalar.kaynak).length + dizi(dosyalar.silinen_kaynak).length > 0;
  if (isVar && !isler.length) n.push('hiç inceleyici çalışmadı');
  for (const { ad, metin } of isler) {
    if (typeof metin !== 'string') n.push(`${ad}: inceleyici çıktısı yok`);
    else if (!bolumler(metin, 2).has('Adaylar')) n.push(`${ad}: inceleyici çıktısı yarım (Adaylar bölümü yok)`);
  }
  const parcalar = dizi(durum.parcalar);
  const ikinciSayisi = dizi(durum.isler).filter((x) => x?.parca === IKINCI_BAKIS).length;
  if (durum.harita && isler.length && !ikinciSayisi) n.push('ikinci bakış yapılmadı');
  if (isler.length && isler.length - ikinciSayisi < parcalar.length) {
    const yapilan = new Set(dizi(durum.isler).map((x) => String(x?.parca ?? '')));
    const kalan = parcalar.map((p) => String(p?.ad ?? '?')).filter((ad) => !yapilan.has(ad));
    n.push(`incelenmeyen parça: ${kalan.join(', ') || parcalar.length - isler.length + ikinciSayisi}`);
  }
  const yazilan = isler.some(({ metin }) => typeof metin === 'string' && /^\s*-\s*\*\*Konum \(dosya:satır\)\*\*:/m.test(bolumler(metin, 2).get('Adaylar') ?? ''));
  if (yazilan && !adaylar.some((a) => a?.bulan !== 'önceki rapor')) n.push('inceleyicinin adayları kaydedilmemiş');
  for (const a of adaylar) if (a?.oy_sonucu?.eksik) n.push(`aday-${a.no}: doğrulama tamamlanmadı (${a.oy_sonucu.neden})`);
  if (kod && kod.ayni === false) n.push(`kod tur sırasında değişti (${kod.neden}): satır numaraları kaymış olabilir`);
  return n;
}

// Aday no N'in oy dosyaları (dogrulama-N-K.md, K sırasıyla) klasörden bulunur; model listelemeyi unutsa da sayılır.
function oylariSay(klasor, no, metin, kapsam) {
  const m = readdirSync(klasor).map((ad) => ad.match(/^dogrulama-(\d+)-(\d+)\.md$/)).filter((x) => x && x[1] === String(no))
    .sort((a, b) => Number(a[2]) - Number(b[2]));
  const { sonuc } = hesapla(metin, m.map((x) => metinOku(klasor, x[0])), kapsam ?? null);
  return sonuc.sonuc === '3. oy gerekli' ? { ...sonuc, sonuc: 'Gözlemler', karar: KARARSIZ, eksik: true, neden: '3. oy alınmadı' } : sonuc;
}

// Bulgunun gösterdiği yer gerçekten var mı? null = var. Gizli dosyanın içi okunmaz. (fikir: claude-security dosyası olmayan
// bulguyu reddeder, scripts/lib/finding.py)
function konumDenetle(kok, metin, silinen, gizli) {
  const ham = konumOku(metin).replaceAll(`${kok}/`, '');
  const k = konumAyir(ham);
  if (!k) return { not: 'konum `dosya:satır` biçiminde değil' };
  if (silinen.has(k.dosya)) return { not: 'dosya bu değişiklikte silindi, satır eski hâlindendir' };
  let icerik;
  try {
    if (!lstatSync(join(kok, k.dosya)).isFile()) return { yok: true };
    if (gizliMi(k.dosya, gizli)) return null;
    icerik = readFileSync(join(kok, k.dosya), 'utf8');
  } catch { return { yok: true }; }
  const n = icerik.replace(/\r?\n$/, '').split('\n').length;
  return k.satir > n ? { not: `satır yok (dosya ${n} satır)` } : null;
}

export function turuOku(klasor, kok = process.cwd()) {
  const { durum, dosyalar, isler, liste, kapsam } = turGirdileri(klasor);
  const notlar = [];
  const silinen = new Set(dizi(dosyalar.silinen));
  let gizli = [];
  try { gizli = profilDesenleri(readFileSync(join(kok, '.claude/guvenlik/profil.md'), 'utf8'), 'Gizli dosyalar'); } catch { /* profil yok */ }
  const adaylar = dizi(durum.adaylar).map((a) => {
    const dosya = dosyaAlani(a);
    const metin = dosya ? metinOku(klasor, dosya) : null;
    let oy = oylariSay(klasor, a?.no, metin, durum.kapsam);
    const kayitli = oyCoz(a?.oy_sonucu);
    if (kayitli && (kayitli.sonuc !== oy.sonuc || (oy.sonuc === 'Bulgular' && kayitli.onem !== oy.onem))) {
      notlar.push(`aday-${tek(a?.no)}: durum.json'daki oy sonucu oy dosyalarıyla uyuşmuyor; dosyalardan sayılan kullanıldı`);
    }
    const konum = oy.sonuc === 'Bulgular' ? konumDenetle(kok, metin, silinen, gizli) : null;
    if (konum?.yok) oy = { ...oy, sonuc: 'Gözlemler', karar: KARARSIZ, neden: `gösterdiği dosya yok; oylar: ${oy.neden}` };
    return {
      no: a?.no,
      bulan: a?.bulan,
      ...(a?.liste_no != null ? { liste_no: a.liste_no } : {}),
      metin,
      oy_sonucu: oy,
      ...(konum?.not ? { konum_notu: konum.not } : {}),
    };
  });
  let kod = null;
  try { kod = denetle(kok, `${RAPOR_DIZINI}/${basename(klasor)}`); } catch { notlar.push('Kod tur sırasında değişti mi, denetlenemedi.'); }

  let gitleaks = null;
  let gitleaksVar = false;
  try { lstatSync(join(klasor, 'gitleaks.json')); gitleaksVar = true; } catch { /* yok */ }
  if (gitleaksVar) {
    let kayitlar = null;
    try { kayitlar = JSON.parse(metinOku(klasor, 'gitleaks.json') ?? ''); } catch { /* aşağıda not */ }
    if (Array.isArray(kayitlar)) {
      gitleaks = kayitlar.map((k) => ({ File: k?.File, StartLine: k?.StartLine, RuleID: k?.RuleID, Commit: k?.Commit }));
    } else {
      gitleaks = [];
      notlar.push('gitleaks.json okunamadı (geçerli JSON dizisi değil); sır taraması sonucu rapora alınamadı.');
    }
  }

  // Doğrulayıcı yalnız açabileceği dosyaya yollanır: gizli ya da artık var olmayan dosyadaki anahtar `bakılmadı` kalır.
  const anahtarlar = testAnahtarlari(gitleaks).map((a) => ({ ...a, karar: anahtarKarari(metinOku(klasor, `anahtar-${a.no}.md`), a) }));
  const acilabilir = (a) => {
    if (gizliMi(a.dosya, gizli) || !konumAyir(`${a.dosya}:${a.satir}`)) return false;
    try { return lstatSync(join(kok, a.dosya)).isFile(); } catch { return false; }
  };
  const anahtar_bekliyor = anahtarlar.filter(acilabilir).slice(0, EN_COK_ANAHTAR).filter((a) => a.karar === null)
    .map(({ no, kural, dosya, satir }) => ({ no, kural, dosya, satir }));

  return {
    durum,
    dosyalar,
    kapsam,
    anahtarlar,
    anahtar_bekliyor,
    adaylar,
    liste: liste?.metin ?? null,
    eksikler: eksikleriBul({ durum, dosyalar, isler, adaylar, kod }),
    isler: isler.map((i) => i.metin).filter((m) => typeof m === 'string'),
    gitleaks,
    notlar,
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
      no: a.no, baslik: baslikOku(metin), dosya: konum?.dosya ?? null, satir: konum?.satir ?? null, cwe, onem: oy.onem, guven: oy.guven, iz, metin,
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

function raporuYaz(yol, metin) {
  let st = null;
  try { st = lstatSync(yol); } catch { /* yok */ }
  if (st && !st.isFile()) throw new Error(`${basename(yol)} normal bir dosya değil (sembolik bağ ya da klasör); yazılmadı`);
  const fd = openSync(yol, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | (constants.O_NOFOLLOW ?? 0), 0o644);
  try { writeFileSync(fd, metin); } finally { closeSync(fd); }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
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
    const { metin, bulgu_sayisi, eksik, nedenler, kok_neden_bekliyor } = raporUret(tur);
    raporuYaz(join(t.klasor, 'rapor.md'), metin);
    const kayit = bulgularKaydi(tur, process.cwd());
    raporuYaz(join(t.klasor, 'bulgular.json'), `${JSON.stringify({ tam: nedenler.length === 0, eksik_nedenleri: nedenler, kayitlar: kayit }, null, 2)}\n`); // gizleme bundan sonra
    const { gizlenen, gizlenemeyen } = klasoruGizle(t.klasor);
    const rapor = `${arg[0].replace(/\/$/, '')}/rapor.md`;
    process.stdout.write(JSON.stringify({ rapor, bulgu_sayisi, tarama: nedenler.length ? 'eksik' : 'tam', eksik_nedenleri: nedenler, eksik, kok_neden_bekliyor, anahtar_bekliyor: tur.anahtar_bekliyor, bulgular_kaydi: kayit.length, gizlenen_dosya: gizlenen, gizlenemeyen }) + '\n');
    if (gizlenemeyen.length) process.exit(1);
  } catch (e) {
    process.stderr.write(`Hata: ${e.message}\n`);
    process.exit(1);
  }
}
