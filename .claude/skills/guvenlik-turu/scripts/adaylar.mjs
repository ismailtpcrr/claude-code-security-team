// Aday toplama betiği: inceleyici ve liste çıktılarındaki adayları ayırır, aynı satırdakileri birleştirir, numaralar ve kaydeder.
// Kullanım (proje kökünden): node .claude/skills/guvenlik-turu/scripts/adaylar.mjs .claude/guvenlik/raporlar/<tur klasörü>
// Okur: durum.json, dosyalar.json, isler[].dosya (`## Adaylar`), liste.dosya (`## Yeni adaylar`) ve adayların gösterdiği kaynak dosyalar
// (gizli dosya okunmaz). Yazar: aday-N.md ve durum.json `adaylar`. Yeniden çalıştırılabilir: toplanmış aday ikinci kez eklenmez.
// Çıktı: {"yeni":[no…],"birlesen":[no…],"atlanan":[başlık…],"sira":[{no,onem,oy}…],"oy_sayisi":N}; `sira` doğrulama sırasıdır (ana inceleme önce, listeninkiler
// sonda; kendi içinde ağır olan önce).
// Fikir: claude-security adayları model değil kod toplar; aynı dosya ve satırı tek aday yapar, yüksek önem ve güven kalır, öteki CWE
// eklenir (workflows/scan.js); satırı alıntının dosyadaki en yakın yerine oturtur (scripts/lib/source.py). Kod kopyalanmadı.
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bloklar, bolumler, dosyaAlani, metinOku, turGirdileri, turKlasoru, RAPOR_DIZINI } from './kapsam-say.mjs';
import { ONCEKI_LISTE, konumAyir } from './onceki.mjs';
import { GUVEN_SIRASI, ONEM_SIRASI, adayGuveniOku, adayOnemiOku } from './oy-say.mjs';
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

// Bir çıktının adayları: [{ kaynak, sira, baslik, metin, ham, yer }]. Alanı olmayan `###` bloğu aday değildir, adı `atlanan`a girer.
// `eksik`: bölümde blok sayısından çok Konum satırı var, yani başlıksız yazılmış aday ayrılamadı.
export function adaylariAyir(metin, bolum, kaynak) {
  const govde = bolumler(metin ?? '', 2).get(bolum) ?? '';
  const bulunan = [];
  const atlanan = [];
  for (const b of bloklar(govde, 3)) {
    if (!/^\s*-\s*\*\*(?:Konum \(dosya:satır\)|Önem|Etki)\*\*:/m.test(b.govde)) { atlanan.push(tekSatir(b.baslik)); continue; }
    const no = b.baslik.match(/^yeni-(\d+)\b/)?.[1];
    const baslik = tekSatir(b.baslik.replace(/^(?:aday|yeni)-\d+:\s*/, ''));
    bulunan.push({ kaynak, baslik, metin: `### ${baslik}\n\n${b.govde}\n`, ...(no ? { liste_no: Number(no) } : {}), ...konumu(b.govde) });
  }
  const konumSayisi = (govde.match(new RegExp(KONUM.source, 'gm')) ?? []).length;
  return { bulunan, atlanan, eksik: konumSayisi > bulunan.filter((a) => a.ham).length };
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
  return ciktiAdaylari(ciktilar).flatMap(({ ad, bulunan, eksik }) => [
    ...bulunan.filter((a) => !kayitlar.some((k) => ayniKayit(k, a)) && !yerler.has(yerAdi(a.yer))).map((a) => `${ad}: aday kaydedilmemiş (${a.baslik})`),
    ...(eksik ? [`${ad}: başlığı olmayan aday var, ayrılamadı`] : []),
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
function yerlestir(a, { kok, yollar, gizli }) {
  const { ham, yer } = konumu(a.metin, kok);
  if (!yer || yer.silindi) return { ...a, ham, yer };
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
  const ortam = { kok, gizli, yollar: [...dizi(dosyalar.kaynak), ...dizi(dosyalar.arka_plan)] };
  const oylanan = new Set(readdirSync(klasor).map((ad) => ad.match(/^dogrulama-(\d+)-\d+\.md$/)?.[1]).filter(Boolean));
  const adaylar = dizi(durum.adaylar).map((a) => {
    const metin = metinOku(klasor, dosyaAlani(a)) ?? '';
    return { kayit: a, metin, yer: yerAdi(konumu(metin).yer) };
  });
  const yeni = [];
  const birlesen = new Set();
  const atlanan = [];
  const ciktilar = ciktiAdaylari({ isler, liste });
  for (const c of ciktilar) {
    atlanan.push(...c.atlanan);
    const bulan = c.ad === 'liste' ? 'liste' : [IKINCI_BAKIS, DIS_BAKIS].includes(c.parca) ? c.parca : 'inceleyici';
    for (const ham of c.bulunan) {
      if (adaylar.some((x) => [...dizi(x.kayit.bildirilen), ...dizi(x.kayit.liste_bildirimleri)].some((k) => ayniKayit(k, ham)))) continue;
      const bildirim = { kaynak: ham.kaynak, konum: ham.ham, baslik: ham.baslik };
      const a = yerlestir(ham, ortam);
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
          Object.assign(k, { bulan, bildirilen: [bildirim], liste_bildirimleri: dizi(k.bildirilen) });
          if (!yeni.includes(k.no)) birlesen.add(k.no);
          continue;
        }
        // Oyu alınmış adayın metni değişmez (oylar o metne verildi); yalnız kim bildirdiği eklenir.
        if (!oylanan.has(String(k.no))) {
          var_.metin = birlestir(var_.metin, a);
          yaz(join(klasor, dosyaAlani(k)), var_.metin);
        }
        k.bildirilen = [...dizi(k.bildirilen), bildirim];
        k.bulan = [...new Set([...String(k.bulan ?? '').split(', ').filter(Boolean), bulan])].join(', ');
        Object.assign(k, listeNo);
        if (!yeni.includes(k.no)) birlesen.add(k.no);
        continue;
      }
      const no = Math.max(0, ...adaylar.map((x) => Number(x.kayit.no) || 0)) + 1;
      const kayit = { no, bulan, ...(a.liste_no != null ? { liste_no: a.liste_no } : {}), dosya: `aday-${no}.md`, bildirilen: [bildirim], dogrulamalar: [], oy_sonucu: null, durum: 'bekliyor' };
      yaz(join(klasor, kayit.dosya), a.metin);
      adaylar.push({ kayit, metin: a.metin, yer: yerAdi(a.yer) });
      yeni.push(no);
    }
  }
  writeFileSync(join(klasor, 'durum.json'), `${JSON.stringify({ ...durum, adaylar: adaylar.map((x) => x.kayit) }, null, 2)}\n`);
  const sira = adaylar.map((x) => ({ no: x.kayit.no, ek: listedenMi(x.kayit) ? 1 : 0, onem: adayOnemiOku(x.metin), guven: adayGuveniOku(x.metin) }))
    .sort((a, b) => a.ek - b.ek || ONEM_SIRASI.indexOf(b.onem) - ONEM_SIRASI.indexOf(a.onem) || GUVEN_SIRASI.indexOf(b.guven) - GUVEN_SIRASI.indexOf(a.guven) || a.no - b.no)
    .map(({ no, onem }) => ({ no, onem, oy: onem === 'küçük' ? 1 : 2 }));
  return { yeni, birlesen: [...birlesen], atlanan, sira, oy_sayisi: sira.reduce((t, x) => t + x.oy, 0) };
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
