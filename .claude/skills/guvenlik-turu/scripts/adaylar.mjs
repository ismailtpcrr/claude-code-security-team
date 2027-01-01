// Aday toplama betiği: inceleyici ve liste çıktılarındaki adayları ayırır, aynı satırdakileri birleştirir, numaralar ve kaydeder.
// Kullanım (proje kökünden): node .claude/skills/guvenlik-turu/scripts/adaylar.mjs .claude/guvenlik/raporlar/<tur klasörü>
// Okur: durum.json, dosyalar.json, isler[].dosya (`## Adaylar`), liste.dosya (`## Yeni adaylar`) ve adayların gösterdiği kaynak dosyalar
// (gizli dosya okunmaz). Yazar: aday-N.md ve durum.json `adaylar`. Yeniden çalıştırılabilir: toplanmış aday ikinci kez eklenmez.
// Çıktı: {"yeni":[no…],"birlesen":[no…],"atlanan":[başlık…],"sorunlar":[okunamayan aday…],"sira":[{no,onem,oy,liste?}…],"oy_sayisi":N}; `sira` doğrulama sırasıdır (ana inceleme önce, listeninkiler
// sonda; kendi içinde ağır olan önce).
// Fikir: claude-security adayları model değil kod toplar; aynı dosya ve satırı tek aday yapar, yüksek önem ve güven kalır, öteki CWE
// eklenir (workflows/scan.js); satırı alıntının dosyadaki en yakın yerine oturtur (scripts/lib/source.py). Kod kopyalanmadı.
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dosyaAlani, metinOku, turGirdileri, turKlasoru, zarfsiz, RAPOR_DIZINI } from './kapsam-say.mjs';
import { ONCEKI_LISTE, konumAyir } from './onceki.mjs';
import { GUVEN_SIRASI, ONEM_SIRASI, adayGuveniOku, adayOnemiOku, guvensiz } from './oy-say.mjs';
import { gizliMi, profilDesenleri } from './dosya-listesi.mjs';
import { dogrudanMi } from '../../../hooks/guvenlik-yalniz-git.mjs';

// Parçası olmayan iki işin durum.json `isler[].parca` adı.
export const IKINCI_BAKIS = 'ikinci bakış'; // haritalı tur
export const DIS_BAKIS = 'dışarı bakış'; // gruplu `dal` turu

// Yalnız liste ajanından gelen aday mı? Liste ek bir bakıştır: bulduğu, raporun ayrı bölümünde durur; ana bulguları, sayıları ve tarama
// durumunu değiştiremez. Bir inceleyici de bildirdiyse aday ana incelemenindir. (kullanıcı kararı 2027-01-01; bizim farkımız, kaynaksız)
export const listedenMi = (a) => {
  const b = String(a?.bulan ?? '').split(', ').filter(Boolean);
  return b.length > 0 && b.every((x) => x === 'liste' || x === ONCEKI_LISTE);
};

const dizi = (x) => (Array.isArray(x) ? x : []);
const tekSatir = (s) => String(s ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
const KONUM = /^(\s*-\s*\*\*Konum \(dosya:satır\)\*\*:\s*)(.+?)\s*$/m;
const alan = (metin, ad) => tekSatir(metin.match(new RegExp(`^\\s*-\\s*\\*\\*${ad}\\*\\*:\\s*(.+?)\\s*$`, 'm'))?.[1]);
const alanYaz = (metin, ad, deger) => metin.replace(new RegExp(`^(\\s*-\\s*\\*\\*${ad}\\*\\*:).*$`, 'm'), (_, on) => `${on} ${deger}`);
const cweleri = (metin) => [...new Set((alan(metin, 'Kaynak \\(kimlikler\\)').match(/\bCWE-\d+\b/g) ?? []))];
const konumu = (metin, kok = null) => {
  const ham = (metin.match(KONUM)?.[2] ?? '').replace(/`/g, '');
  return { ham: ham.split(',')[0].trim(), yer: konumAyir(kok ? ham.replaceAll(`${kok}/`, '') : ham) };
};
const yerAdi = (y) => (y ? `${y.dosya}:${y.satir}${y.silindi ? ' (silindi)' : ''}` : null);

// Ajan şablondan kaysa da aday kaybolmasın: alan satırları (`- **Önem:** kritik`, `Önem: kritik`, `#### Önem` + alt satır, `* …`) tek
// biçime çevrilir. Tanınmayan hiçbir şey sessizce atılmaz, `sorunlar`a yazılır ve rapor taramayı EKSİK sayar. (fikir: claude-security
// yanıtı sabit alanlarla alır, serbest metin ayrıştırmaz, workflows/scan.js; bizde turu kod yürütmediği için hoşgörü + denetim, kaynaksız)
const ALANLAR = [['Önem', 'Önem'], ['Güven', 'Güven'], ['Konum(?:\\s*\\(dosya:satır\\))?', 'Konum (dosya:satır)'], ['Alıntı', 'Alıntı'], ['Kaynak(?:\\s*\\(kimlikler\\))?', 'Kaynak (kimlikler)'],
  ['Kanıt(?:\\s*\\(veri akışı\\))?', 'Kanıt (veri akışı)'], ['Kötüye kullanım adımları', 'Kötüye kullanım adımları'], ['Ön koşullar', 'Ön koşullar'], ['Etki', 'Etki'],
  ['Öneri(?:\\s*\\([^)]*\\))?', 'Öneri (uygulanmaz; yalnız öneri)']]
  .map(([kalip, ad]) => ({ ad, kalip: new RegExp(`^(\\s*)(#{3,6}\\s+)?(?:(?:[-*•+]|\\d+[.)])\\s+)?(?:\\*\\*|__)?\\s*${kalip}\\s*(:?)\\s*(?:\\*\\*|__)?\\s*(:?)\\s*(.*?)\\s*$`, 'iu') }));
const CIT = /^\s{0,3}(```|~~~)/;
const BASLIK = /^(#{1,6})[ \t]+(.*?)[ \t#]*$/;

// Satır bir alan mı: { ad, bosluk, deger } ya da null. Başlık biçimindeki alan (`#### Konum`) iki noktasız da olur.
function alanSatiri(satir) {
  for (const { ad, kalip } of ALANLAR) {
    const m = satir.match(kalip);
    if (!m || (!m[3] && !m[4] && !(m[2] && !m[5]))) continue;
    let deger = m[5];
    if ((deger.match(/\*\*/g) ?? []).length % 2) deger = deger.replace(/\*\*$/, '');
    if (ad.startsWith('Konum')) deger = deger.replace(/\[([^\]]+:\d+[^\]]*)\]\([^)]*\)/g, '$1').replace(/#L(\d+)/g, ':$1');
    return { ad, bosluk: m[1], deger };
  }
  return null;
}

// Satırlar; her biri başlık, alan ya da düz metin. Kapanmamış kod çiti ardındaki adayları saklamasın: tek sayıda çit varsa çit yok sayılır.
function satirlariOku(metin) {
  const ham = zarfsiz(metin).normalize('NFC').split(/\r?\n/);
  const citli = ham.filter((s) => CIT.test(s)).length % 2 === 0;
  let citte = false;
  let gorulen = new Map(); // bu başlıktaki alanlar: ad → girinti
  const sonuc = [];
  for (let i = 0; i < ham.length; i++) {
    if (citli && CIT.test(ham[i])) citte = !citte;
    let a = citte ? null : alanSatiri(ham[i]);
    if (a && gorulen.has(a.ad) && a.bosluk.length > gorulen.get(a.ad)) a = null; // iç içe madde: alanın kendisi değil
    if (a) {
      if (!gorulen.has(a.ad)) gorulen.set(a.ad, a.bosluk.length);
      // Değer alt satıra yazılmışsa oradan alınır.
      let j = i + 1;
      while (!a.deger && j < ham.length && !ham[j].trim()) j++;
      if (!a.deger && j < ham.length && !BASLIK.test(ham[j]) && !CIT.test(ham[j]) && !alanSatiri(ham[j])) {
        a.deger = alanSatiri(`${a.ad}: ${ham[j].trim().replace(/^[-*•]\s+/, '')}`).deger;
        i = j;
      }
      sonuc.push({ alan: a.ad, metin: `${a.bosluk}- **${a.ad}**: ${a.deger}`.trimEnd() });
      continue;
    }
    const b = citte ? null : ham[i].match(BASLIK);
    if (b) gorulen = new Map();
    sonuc.push(b ? { duzey: b[1].length, baslik: b[2].trim(), metin: ham[i] } : { metin: ham[i] });
  }
  return sonuc;
}

// Aday bölümünden sonra gelebilen bölümler (ajan tanımlarındaki "Çıktı biçimi"). Küçük harfe çevrilmiş metinde aranır: `i` bayrağı `İ`yi tanımaz.
const SONRAKI = /^(?:kapsam|incelenmeyen|ürün kodu çıkan|gözlemler|yarım kalan|ipuçları|iyi olanlar|okunan dosyalar|konu kontrolü)/u;
const kucuk = (x) => x.toLocaleLowerCase('tr');
const YER = /[\w\]).-]+\.\w+:\d+/;
const ADAY_YOK = /\baday\s+(?:yok|bulunamadı|bulunmadı|çıkmadı)/u;
const NOT_BASLIGI = /^(?:notlar|not|özet|açıklama)$/u;
const bolumAdiMi = (satir, bolum) => satir.duzey === 2 && (satir.baslik === bolum || satir.baslik.startsWith(`${bolum} (`));
export const adayBolumuVar = (metin, bolum = 'Adaylar') => satirlariOku(metin).some((s) => bolumAdiMi(s, bolum));

// Bir çıktının adayları: { bulunan: [{ kaynak, baslik, metin, ham, yer }], atlanan: [başlık…], sorunlar: [neden…] }. Aday, altında Konum ya da
// Önem alanı olan başlıktır (düzeyi ne olursa olsun). Bölümün hiç olmaması burada değil, rapor.mjs'te yazılır.
export function adaylariAyir(metin, bolum, kaynak) {
  const satirlar = satirlariOku(metin);
  const ilk = satirlar.findIndex((s) => bolumAdiMi(s, bolum));
  const sonuc = { bulunan: [], atlanan: [], sorunlar: [] };
  if (ilk < 0) return sonuc;
  // Başlık blokları: { duzey, baslik, satirlar }; ilki başlıksız giriş metni.
  const bloklar = (liste) => {
    const b = [{ duzey: 0, baslik: '', satirlar: [] }];
    for (const s of liste) if (s.duzey) b.push({ duzey: s.duzey, baslik: s.baslik, ham: s.metin, satirlar: [] }); else b.at(-1).satirlar.push(s);
    return b;
  };
  const say = (b, ad) => b.satirlar.filter((s) => s.alan === ad).length;
  const KONUM_ADI = 'Konum (dosya:satır)';
  const alanli = (b) => say(b, KONUM_ADI) + say(b, 'Önem') > 0;
  const hepsi = bloklar(satirlar.slice(ilk + 1));
  const son = hepsi.findIndex((b) => b.duzey > 0 && b.duzey <= 2 && SONRAKI.test(kucuk(b.baslik)) && !alanli(b));
  const [giris, ...icerdeki] = son < 0 ? hepsi : hepsi.slice(0, son);
  const disarida = [...bloklar(satirlar.slice(0, ilk)), ...(son < 0 ? [] : hepsi.slice(son))];
  const govde = (b) => b.satirlar.map((s) => s.metin).join('\n').trim();

  const adaylar = [];
  for (const b of icerdeki) {
    const onceki = adaylar.at(-1);
    if (alanli(b) || (say(b, 'Etki') && !(onceki && b.duzey > onceki.duzey))) adaylar.push({ ...b, satirlar: [...b.satirlar] });
    else if (onceki?.acik && b.duzey > onceki.duzey) onceki.satirlar.push({ metin: b.ham }, ...b.satirlar);
    else if (govde(b)) {
      if (onceki) onceki.acik = false;
      sonuc.atlanan.push(tekSatir(b.baslik));
      if (!NOT_BASLIGI.test(kucuk(b.baslik)) || YER.test(govde(b))) sonuc.sorunlar.push(`alanları okunamayan aday var (${tekSatir(b.baslik)})`);
      continue;
    }
    if (adaylar.length) adaylar.at(-1).acik = true;
  }
  for (const a of adaylar) {
    const no = a.baslik.match(/^yeni-(\d+)\b/)?.[1];
    const baslik = tekSatir(a.baslik.replace(/^(?:aday|yeni)[- ]?\d+\s*[:.—–-]\s*/iu, ''));
    const g = a.satirlar.map((s) => s.metin).join('\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
    if (say(a, KONUM_ADI) > 1 || say(a, 'Önem') > 1) sonuc.sorunlar.push(`tek başlık altında birden çok aday var, ayrılamadı (${baslik})`);
    sonuc.bulunan.push({ kaynak, baslik, metin: `### ${baslik}\n\n${g}\n`, ...(no ? { liste_no: Number(no) } : {}), ...konumu(g) });
  }
  const girisMetni = govde(giris);
  if (alanli(giris)) sonuc.sorunlar.push('başlığı olmayan aday var, ayrılamadı');
  else if (!adaylar.length && !sonuc.sorunlar.length && !ADAY_YOK.test(kucuk(girisMetni.replace(/[*_`]/g, '')))) sonuc.sorunlar.push('aday bölümü okunamadı (ne aday ne "Aday yok" yazıyor)');
  else if (giris.satirlar.some((s) => /^\s*(?:[-*•]|\d+[.)])\s/.test(s.metin) && YER.test(s.metin))) sonuc.sorunlar.push('aday bölümünde başlığı olmayan maddeler var');
  if (disarida.some((b) => say(b, KONUM_ADI) && say(b, 'Önem'))) sonuc.sorunlar.push(`${bolum} bölümü dışında aday var`);
  return sonuc;
}

const ciktiAdaylari = ({ isler = [], liste = null }) => [
  ...isler.map((i) => ({ ...adaylariAyir(i.metin, 'Adaylar', i.ad), ad: i.ad, parca: i.parca })),
  ...(typeof liste?.metin === 'string' ? [{ ...adaylariAyir(liste.metin, 'Yeni adaylar', 'liste'), ad: 'liste', parca: 'liste' }] : []),
];
const ayniKayit = (k, a) => k?.kaynak === a.kaynak && k?.konum === a.ham && k?.baslik === a.baslik;

// Ajanların yazdığı ama adaylara geçmemiş kayıtlar (rapor.mjs bunlarla taramayı EKSİK sayar): kayıp aday sessiz kalmasın.
export function toplanmayanlar(ciktilar, adaylar) {
  const kayitlar = dizi(adaylar).flatMap((a) => [...dizi(a?.bildirilen), ...dizi(a?.liste_bildirimleri)]);
  const yerler = new Set(dizi(adaylar).map((a) => yerAdi(konumu(String(a?.metin ?? '')).yer)).filter(Boolean));
  return ciktiAdaylari(ciktilar).flatMap(({ ad, bulunan, sorunlar }) => [
    ...bulunan.filter((a) => !kayitlar.some((k) => ayniKayit(k, a)) && !yerler.has(yerAdi(a.yer))).map((a) => `${ad}: aday kaydedilmemiş (${a.baslik})`),
    ...sorunlar.map((n) => `${ad}: ${n}`),
  ]);
}

const sade = (s) => s.trim().replace(/\s+/g, ' ');

// Alıntılanan satırın dosyada bildirilen satıra en yakın yeri; bulunamazsa null. Çok kısa alıntı (`}`) yer göstermez.
export function alintiSatiri(metin, satir, alinti) {
  const aranan = sade(String(alinti ?? '').replace(/^`+|`+$/g, ''));
  if (aranan.length < 6) return null;
  let en = null;
  metin.split(/\r?\n/).forEach((s, i) => {
    if (sade(s).includes(aranan) && (en === null || Math.abs(i + 1 - satir) < Math.abs(en - satir))) en = i + 1;
  });
  return en;
}

// Yolu ve satırı diskteki dosyaya oturtur. Yol yoksa turun listesinde aynı sonla biten TEK dosya aranır. Silinen satıra dokunulmaz.
// Değişiklikte silinen dosyayı gösteren aday `(silindi)` yazılmamış olsa da orada kalır: aynı adla biten başka dosyaya taşınmaz.
function yerlestir(a, { kok, yollar, silinen, gizli }) {
  const { ham, yer } = konumu(a.metin, kok);
  if (!yer || yer.silindi) return { ...a, ham, yer };
  if (silinen.has(yer.dosya)) {
    const metin = a.metin.replace(KONUM, (_, on, deger) => `${on}${[`${yer.dosya}:${yer.satir} (silindi)`, ...deger.split(',').slice(1)].join(',')}`);
    return { ...a, ham, yer: { ...yer, silindi: true }, metin };
  }
  const var_ = (d) => { try { return lstatSync(join(kok, d)).isFile(); } catch { return false; } };
  let { dosya, satir } = yer;
  if (!var_(dosya)) {
    const aday = yollar.filter((y) => y.endsWith(`/${dosya}`) || dosya.endsWith(`/${y}`));
    if (aday.length !== 1) return { ...a, ham, yer };
    [dosya] = aday;
  }
  if (!gizliMi(dosya, gizli) && var_(dosya)) satir = alintiSatiri(readFileSync(join(kok, dosya), 'utf8'), satir, alan(a.metin, 'Alıntı')) ?? satir;
  const metin = a.metin.replace(KONUM, (_, on, deger) => {
    const [, ...kalan] = deger.split(',');
    return `${on}${[`${dosya}:${satir}`, ...kalan].join(',')}`;
  });
  return { ...a, ham, yer: { dosya, satir }, metin };
}

const yuksek = (sira, a, b) => (sira.indexOf(a) >= sira.indexOf(b) ? a : b);

// Aynı satırı gösteren ikinci bildirimi adaya işler: önem ve güven yükselebilir, yeni CWE eklenir, öteki iddia tek satırla kalır.
export function birlestir(metin, yeni) {
  let m = metin;
  const onem = yuksek(ONEM_SIRASI, adayOnemiOku(m), adayOnemiOku(yeni.metin));
  const guven = yuksek(GUVEN_SIRASI, adayGuveniOku(m), adayGuveniOku(yeni.metin));
  if (onem) m = alanYaz(m, 'Önem', onem);
  if (guven) m = alanYaz(m, 'Güven', guven);
  const ek = cweleri(yeni.metin).filter((c) => !cweleri(m).includes(c));
  if (ek.length) m = alanYaz(m, 'Kaynak \\(kimlikler\\)', `${alan(m, 'Kaynak \\(kimlikler\\)')} · ${ek.join(' · ')}`);
  return `${m.trimEnd()}\n- **Ayrıca bildirilen**: ${yeni.baslik} (${cweleri(yeni.metin).join(', ') || 'CWE yok'}): ${alan(yeni.metin, 'Etki') || 'etki yazılmadı'}\n`;
}

function yaz(yol, metin) {
  if (existsSync(yol) && !lstatSync(yol).isFile()) throw new Error('aday dosyası normal bir dosya değil');
  writeFileSync(yol, metin);
}

export function topla(klasor, kok = process.cwd()) {
  const { durum, dosyalar, isler, liste } = turGirdileri(klasor);
  let gizli = [];
  try { gizli = profilDesenleri(readFileSync(join(kok, '.claude/guvenlik/profil.md'), 'utf8'), 'Gizli dosyalar'); } catch { /* profil yok */ }
  const ortam = { kok, gizli, yollar: [...dizi(dosyalar.kaynak), ...dizi(dosyalar.arka_plan)], silinen: new Set(dizi(dosyalar.silinen)) };
  const oylanan = new Set(readdirSync(klasor).map((ad) => ad.match(/^dogrulama-(\d+)-\d+\.md$/)?.[1]).filter(Boolean));
  const adaylar = dizi(durum.adaylar).map((a) => {
    const metin = metinOku(klasor, dosyaAlani(a)) ?? '';
    return { kayit: a, metin, yer: yerAdi(konumu(metin).yer) };
  });
  const yeni = [];
  const birlesen = new Set();
  const atlanan = [];
  const sorunlar = [];
  const ciktilar = ciktiAdaylari({ isler, liste });
  for (const c of ciktilar) {
    atlanan.push(...c.atlanan);
    sorunlar.push(...c.sorunlar.map((n) => `${c.ad}: ${n}`));
    const bulan = c.ad === 'liste' ? 'liste' : [IKINCI_BAKIS, DIS_BAKIS].includes(c.parca) ? c.parca : 'inceleyici';
    for (const ham of c.bulunan) {
      if (adaylar.some((x) => [...dizi(x.kayit.bildirilen), ...dizi(x.kayit.liste_bildirimleri)].some((k) => ayniKayit(k, ham)))) continue;
      const bildirim = { kaynak: ham.kaynak, konum: ham.ham, baslik: ham.baslik };
      const guven = adayGuveniOku(ham.metin);
      const a = { ...yerlestir(ham, ortam) };
      a.metin = guvensiz(a.metin);
      const var_ = a.yer && adaylar.find((x) => x.yer === yerAdi(a.yer));
      if (var_) {
        const k = var_.kayit;
        const listeNo = a.liste_no != null ? { liste_no: [...(Array.isArray(k.liste_no) ? k.liste_no : k.liste_no != null ? [k.liste_no] : []), a.liste_no] } : {};
        // Liste, ana incelemenin adayını değiştiremez: aynı satır için yazdığı yalnız ayrı kayıtta durur.
        if (bulan === 'liste' && !listedenMi(k)) {
          Object.assign(k, listeNo, { liste_bildirimleri: [...dizi(k.liste_bildirimleri), { ...bildirim, onem: adayOnemiOku(a.metin), cwe: cweleri(a.metin) }] });
          continue;
        }
        // Listenin adayını sonradan bir inceleyici de yazdıysa metin inceleyicinindir.
        if (bulan !== 'liste' && listedenMi(k) && !oylanan.has(String(k.no))) {
          var_.metin = a.metin;
          yaz(join(klasor, dosyaAlani(k)), a.metin);
          Object.assign(k, { bulan, guven, bildirilen: [bildirim], liste_bildirimleri: dizi(k.bildirilen) });
          if (!yeni.includes(k.no)) birlesen.add(k.no);
          continue;
        }
        // Oyu alınmış adayın metni değişmez (oylar o metne verildi); yalnız kim bildirdiği eklenir.
        if (!oylanan.has(String(k.no))) {
          k.guven = yuksek(GUVEN_SIRASI, k.guven ?? adayGuveniOku(var_.metin), guven);
          var_.metin = birlestir(guvensiz(var_.metin), a);
          yaz(join(klasor, dosyaAlani(k)), var_.metin);
        }
        k.bildirilen = [...dizi(k.bildirilen), bildirim];
        k.bulan = [...new Set([...String(k.bulan ?? '').split(', ').filter(Boolean), bulan])].join(', ');
        Object.assign(k, listeNo);
        if (!yeni.includes(k.no)) birlesen.add(k.no);
        continue;
      }
      const no = Math.max(0, ...adaylar.map((x) => Number(x.kayit.no) || 0)) + 1;
      const kayit = { no, bulan, guven, ...(a.liste_no != null ? { liste_no: a.liste_no } : {}), dosya: `aday-${no}.md`, bildirilen: [bildirim], dogrulamalar: [], oy_sonucu: null, durum: 'bekliyor' };
      yaz(join(klasor, kayit.dosya), a.metin);
      adaylar.push({ kayit, metin: a.metin, yer: yerAdi(a.yer) });
      yeni.push(no);
    }
  }
  writeFileSync(join(klasor, 'durum.json'), `${JSON.stringify({ ...durum, adaylar: adaylar.map((x) => x.kayit) }, null, 2)}\n`);
  const sira = adaylar.map((x) => ({ no: x.kayit.no, ek: listedenMi(x.kayit) ? 1 : 0, onem: adayOnemiOku(x.metin), guven: x.kayit.guven ?? adayGuveniOku(x.metin) }))
    .sort((a, b) => a.ek - b.ek || ONEM_SIRASI.indexOf(b.onem) - ONEM_SIRASI.indexOf(a.onem) || GUVEN_SIRASI.indexOf(b.guven) - GUVEN_SIRASI.indexOf(a.guven) || a.no - b.no)
    .map(({ no, onem, ek }) => ({ no, onem, oy: onem === 'küçük' ? 1 : 2, ...(ek ? { liste: true } : {}) }));
  return { yeni, birlesen: [...birlesen], atlanan, sorunlar, sira, oy_sayisi: sira.reduce((t, x) => t + x.oy, 0) };
}

if (dogrudanMi(import.meta.url)) {
  const arg = process.argv.slice(2);
  const t = arg.length === 1 ? turKlasoru(arg[0]) : { kod: 2, mesaj: 'tek argüman' };
  if (!t.klasor) {
    process.stderr.write(`Kullanım: adaylar.mjs ${RAPOR_DIZINI}/<tur klasörü> (${t.mesaj})\n`);
    process.exit(t.kod);
  }
  try {
    process.stdout.write(`${JSON.stringify(topla(t.klasor))}\n`);
  } catch (e) {
    process.stderr.write(`Hata: ${e.message}\n`);
    process.exit(1);
  }
}
