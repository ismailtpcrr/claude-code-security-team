// Oy sayma betiği: bir adayın doğrulayıcı kararlarını okur, rapora girip girmeyeceğini hesaplar ve JSON yazar.
// Kullanım (proje kökünden): node .claude/skills/guvenlik-turu/scripts/oy-say.mjs <aday-N.md> <dogrulama-N-1.md> [<dogrulama-N-2.md> [<dogrulama-N-3.md>]]
// Çıktı: {"sonuc":"Bulgular|Gözlemler|3. oy gerekli","karar":…,"guven":…,"onem":…,"oy":…,"dogru":…,"neden":…} (+ "eksik": oylama tamamlanmadı; "yeniden_sor": okunamayan oy dosyaları). Çıkış kodu 2 = eksik argüman.
// Fikir: claude-security oyları modelle değil kodla sayar (workflows/scan.js: 3 oylayıcı, 2 oy çoğunluğu; ilk iki oy
// sonucu belirlerse üçüncü sorulmaz). Kod kopyalanmadı; kurallar bu sistemin (bkz. reference/ayrinti.md "Oy birleştirme").
// Güven eşiği yoktur: sonucu oylar belirler, güven yalnız rapora yazılır (fikir: claude-security aynı). Yalnız dosya okur, hiçbir şey yazmaz ve çalıştırmaz.
import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { dogrudanMi } from '../../../hooks/guvenlik-yalniz-git.mjs';

// Dört basamak (fikir: claude-security CRITICAL/HIGH/MEDIUM/LOW; adlar bizim).
export const ONEM_SIRASI = ['küçük', 'önemli', 'ciddi', 'kritik'];
export const GUVEN_SIRASI = ['düşük', 'orta', 'yüksek'];
// ÖNCEDEN VAR (yalnız `dal`): açık gerçek, ama bu değişikliğin getirdiği değil (fikir: claude-security, workflows/scan.js).
const KARARLAR = ['DOĞRU', 'YANLIŞ ALARM', 'BELİRSİZ', 'ÖNCEDEN VAR'];

const nfc = (s) => String(s).normalize('NFC');

// Biçime hoşgörü: kalın, eğik ve kod işaretleri (`*`, `_`, ters tırnak) atılır; küçük yazım farkı gerçek bir oyu bozmasın.
const sade = (s) => s.replace(/[*_`]/g, '').trim();
const buyuk = (s) => s.toLocaleUpperCase('tr');

// `- **Ad**: değer` satırının değeri (sadeleşmiş); satır yoksa null.
function alan(t, ad) {
  for (const satir of t.split(/\r?\n/)) {
    const m = sade(satir).match(/^(?:[-•]\s*)?([^:]+?)\s*:\s*(.*)$/);
    if (m && buyuk(m[1]) === buyuk(ad)) return m[2].trim();
  }
  return null;
}

// Değer listedeki sözcüklerden TAM BİRİYLE başlıyor mu? `a | b | c` şablon satırı ve bitişik ek (`DOĞRUDAN`) değer değildir.
function secim(deger, liste) {
  if (deger === null || deger.includes('|')) return null;
  const d = buyuk(deger);
  return liste.find((x) => d.startsWith(buyuk(x)) && !/^[\p{L}\p{N}]/u.test(d.slice(x.length))) ?? null;
}

// Aday dosyasındaki `- **Önem**: <önem>` satırı; tek değer değilse (ör. şablon satırı) null.
export function adayOnemiOku(metin) {
  return secim(alan(nfc(metin), 'Önem'), ONEM_SIRASI);
}
export const adayGuveniOku = (metin) => secim(alan(nfc(metin), 'Güven'), GUVEN_SIRASI);

// Adayın güveni doğrulayıcıya gösterilmez: aday dosyasına yazılmaz, durum.json `adaylar[].guven`de durur (fikir: claude-security
// oylayıcıya araştırmacının güvenini göstermez, workflows/scan.js). Önceki turlardan kalan dosyada satır varsa oradan okunur.
export const guvensiz = (metin) => String(metin ?? '').replace(/^\s*-\s*\*\*Güven\*\*:.*(?:\r?\n|$)/gm, '');
const guveni = (metin, kayitli) => (GUVEN_SIRASI.includes(kayitli) ? kayitli : adayGuveniOku(metin));

// Karar satırı: sözcükten sonra yalnız açıklama gelebilir; `DOĞRU değil` ya da ikinci bir karar sözcüğü geçiyorsa belirsizdir (null).
function kararOku(t) {
  const deger = alan(t, 'Karar');
  const karar = secim(deger, KARARLAR);
  if (!karar) return null;
  const kalan = deger.slice(karar.length).trim();
  if (kalan && !/^[(.,;:—–-]/.test(kalan)) return null;
  return KARARLAR.some((k) => kalan.includes(k)) ? null : karar;
}

const DORT_SORU = ['Var', 'Üründe', 'Ulaşılır', 'Kazanç'];

// Dört soru, tek satırda ya da alt maddeler hâlinde. true = hepsi EVET, false = en az biri HAYIR, null = okunamadı (satır yok,
// soru eksik, `EVET|HAYIR` şablonu). Okunamayan cevap HAYIR sayılmaz: oy yeniden sorulur.
function dortSoru(t) {
  const satirlar = t.split(/\r?\n/).map(sade);
  const bas = satirlar.findIndex((s) => /^(?:[-•]\s*)?dört soru\s*:/i.test(s));
  if (bas < 0) return null;
  const parca = [satirlar[bas].replace(/^.*?dört soru\s*:/i, '')];
  for (const s of satirlar.slice(bas + 1)) {
    if (s === '') continue;
    if (!DORT_SORU.some((ad) => s.replace(/^[-•\d.)\s]+/, '').startsWith(ad))) break;
    parca.push(s);
  }
  const metin = parca.join(' · ');
  const cevaplar = DORT_SORU.map((ad) => metin.match(new RegExp(`(?<!\\p{L})${ad}\\s*:\\s*(EVET|HAYIR)(?!\\s*[|/]|\\p{L})`, 'iu'))?.[1]);
  if (cevaplar.some((c) => buyuk(c ?? '') === 'HAYIR')) return false;
  return cevaplar.every(Boolean) ? true : null;
}

// BELİRSİZ yalnız açılamayan bir dosya kararı engellediyse geçerlidir: dosyanın yolu `Açılamayan dosya`da ya da gerekçede olmalı.
// Yolsuz BELİRSİZ "emin olamadım" demektir, YANLIŞ ALARM sayılır (fikir: claude-security dosya adı verilmeyen COULD_NOT_READ'i yanlış
// alarm sayar, workflows/scan.js verdictOf).
const YOL = /(?:[\w.@()[\]-]+\/)+[\w.@()[\]-]+|\.env[\w.]*|[\w-]{2,}\.[a-z]\w{0,11}\b/iu;
const dosyaYazili = (t) => ['Açılamayan dosya', 'Gerekçe'].some((ad) => YOL.test(alan(t, ad) ?? ''));

// Doğrulayıcı çıktısından karar ve düzeltilmiş önem. Karar ya da (gerçek diyen oyda) dört soru ya da önem okunamazsa
// null: oy yok sayılmaz, yeniden sorulur. DOĞRU ve ÖNCEDEN VAR oyunda dört sorudan biri HAYIR ise YANLIŞ ALARM sayılır
// (fikir: claude-security bir HAYIR cevabında kararı kodla çevirir, workflows/scan.js).
export function oyOku(metin) {
  const t = nfc(metin);
  const karar = kararOku(t);
  if (!karar) return null;
  const onem = secim(alan(t, 'Düzeltilmiş önem'), ONEM_SIRASI);
  if (karar === 'BELİRSİZ' && !dosyaYazili(t)) return { karar: 'YANLIŞ ALARM', onem, cevrildi: 'dosya adı yok' };
  if (!['DOĞRU', 'ÖNCEDEN VAR'].includes(karar)) return { karar, onem };
  const soru = dortSoru(t);
  if (soru === false) return { karar: 'YANLIŞ ALARM', onem, cevrildi: 'dört soru' };
  return soru && onem ? { karar, onem } : null;
}

// İki önemden düşüğü (fikir: claude-security paneli önemi yalnız düşürür, workflows/scan.js flooredSeverity).
const dusuk = (a, b) => (ONEM_SIRASI.indexOf(a) <= ONEM_SIRASI.indexOf(b) ? a : b);

// rapor.mjs bu sözcükleri taşıyan satırı `dal` raporunda "Önceden var olanlar" altına koyar.
const ONCEDEN = 'önceden var olan';
// Ne kabul ne ret: kullanıcı elle bakmalı (rapor.mjs "Karar verilemeyenler").
export const KARARSIZ = 'karar verilemedi';

const gozlem = (neden, ek = {}) => ({ sonuc: 'Gözlemler', karar: null, guven: null, onem: null, neden, ...ek });
// Oylama tamamlanmadı (`eksik`): rapor taramayı EKSİK sayar.
const yarim = (neden, ek = {}) => gozlem(neden, { karar: KARARSIZ, eksik: true, ...ek });

// Son güven adayı yazanındır; bir oy karşı çıktıysa `yüksek` `orta`ya iner (fikir: claude-security gradeConfirmed, workflows/scan.js).
const sonGuven = (adayGuven, oybirligi) => (adayGuven === 'yüksek' && !oybirligi ? 'orta' : adayGuven);

// Bitmiş oylamanın sonucu (`küçük` dışındaki adayda 2 ya da 3 okunmuş oy).
function sonuclandir(adayOnem, oylar, adayGuven = null) {
  const dogru = oylar.filter((o) => o.karar === 'DOĞRU');
  const say = (k) => oylar.filter((o) => o.karar === k).length;
  const sayi = { oy: oylar.length, dogru: dogru.length };
  const neden = `${oylar.length} oyda ${dogru.length} DOĞRU`;
  if (dogru.length < 2) {
    const onceden = say('ÖNCEDEN VAR');
    if (onceden >= 2) return gozlem(`${ONCEDEN}: ${oylar.length} oyda ${onceden} ÖNCEDEN VAR`, { karar: 'ÖNCEDEN VAR', ...sayi });
    // BELİRSİZ = okuması yasak bir dosya kararı engelledi. DOĞRU olsaydı aday geçecekti: elenmiş değildir, doğrulama tamamlanmamıştır
    // (fikir: claude-security bu durumda raporu doğrulanmamış sayar, workflows/scan.js COULD_NOT_READ).
    if (dogru.length + say('BELİRSİZ') >= 2) return yarim(`${KARARSIZ}: ${neden}, ${say('BELİRSİZ')} BELİRSİZ (açılamayan dosya)`, sayi);
    return gozlem(neden, { karar: 'geçmedi', ...sayi });
  }
  // Önem: DOĞRU diyenlerin ortancası (iki kişiyseler yükseği), adayın öneminin üstüne çıkmaz (fikir: claude-security panelSeverity).
  const sirali = dogru.map((o) => ONEM_SIRASI.indexOf(o.onem)).sort((a, b) => a - b);
  const panel = ONEM_SIRASI[sirali[Math.floor(sirali.length / 2)]];
  return { sonuc: 'Bulgular', karar: 'DOĞRU', guven: sonGuven(adayGuven, dogru.length === oylar.length), onem: dusuk(panel, adayOnem), ...sayi, neden };
}

// Üçüncü oy raporun yerini (Bulgular, önceden var olan, elendi) ya da önemini değiştirebilir mi? Olası her üçüncü oy denenir.
// (fikir: claude-security üçüncü oylayıcıyı yalnız sonuç değişebilecekse sorar, workflows/scan.js) `karar verilemedi` ile
// `geçmedi` arası fark üçüncü oy sordurmaz: ikisi de rapora bulgu olarak girmez (maliyet; bizim kararımız, kaynaksız).
function ucuncuGerekli(adayOnem, iki) {
  const iz = (r) => `${r.sonuc}|${r.onem}|${r.karar === 'ÖNCEDEN VAR'}`;
  const simdi = iz(sonuclandir(adayOnem, iki));
  return KARARLAR.some((karar) => ONEM_SIRASI.some((onem) => iz(sonuclandir(adayOnem, [...iki, { karar, onem }])) !== simdi));
}

// adayOnem, adayGuven: inceleyicinin verdiği değerler; oylar: oyOku sonuçları (okunamayan = null).
export function say(adayOnem, oylar, adayGuven = null) {
  if (!ONEM_SIRASI.includes(adayOnem)) return yarim('aday önemi okunamadı');
  if (!Array.isArray(oylar) || oylar.length === 0) return yarim('oy yok');
  if (oylar.some((o) => !o || !KARARLAR.includes(o.karar))) return yarim('okunamayan doğrulama var');

  if (adayOnem === 'küçük') {
    if (oylar.length !== 1) return yarim('küçük aday tek oyla doğrulanır');
    const [o] = oylar;
    const sayi = { oy: 1, dogru: o.karar === 'DOĞRU' ? 1 : 0 };
    if (o.karar === 'DOĞRU') return { sonuc: 'Bulgular', karar: o.karar, guven: adayGuven, onem: 'küçük', ...sayi, neden: 'tek oy' };
    if (o.karar === 'ÖNCEDEN VAR') return gozlem(`${ONCEDEN}: tek oy`, { karar: o.karar, ...sayi });
    if (o.karar === 'BELİRSİZ') return yarim(`${KARARSIZ}: tek oy BELİRSİZ (açılamayan dosya)`, sayi);
    return gozlem('tek oy', { karar: o.karar, ...sayi });
  }

  if (oylar.length < 2) return yarim('kritik, ciddi ve önemli aday için en az 2 oy gerekir');
  if (oylar.length > 3) return yarim('en çok 3 oy sayılır');
  if (oylar.length === 2 && ucuncuGerekli(adayOnem, oylar)) {
    return { sonuc: '3. oy gerekli', karar: null, guven: null, onem: null, oy: 2, dogru: oylar.filter((o) => o.karar === 'DOĞRU').length, neden: 'üçüncü oy sonucu değiştirebilir' };
  }
  return sonuclandir(adayOnem, oylar, adayGuven);
}

// Dosya metinlerinden sonuç (rapor.mjs de bunu çağırır: rapor, durum.json'a kopyalanan sonuca değil oy dosyalarına dayanır).
// `tam` ve klasör turunda açığın yaşı önemsizdir: yanlışlıkla verilen ÖNCEDEN VAR oyu gerçek açığı düşürmesin, DOĞRU sayılır;
// kapsam bilinmiyorsa (null) oy olduğu gibi kalır. (bizim kararımız, kaynaksız) Metin null = dosya okunamadı.
export function hesapla(adayMetni, dogrulamaMetinleri, kapsam = null, guven = null) {
  const oylar = dogrulamaMetinleri.map((m) => (typeof m === 'string' ? oyOku(m) : null))
    .map((o) => (o?.karar === 'ÖNCEDEN VAR' && kapsam !== null && kapsam !== 'dal' ? { ...o, karar: 'DOĞRU' } : o));
  const aday = typeof adayMetni === 'string' ? adayMetni : '';
  return { oylar, sonuc: say(adayOnemiOku(aday), oylar, guveni(aday, guven)) };
}

const oku = (yol) => {
  try { return readFileSync(yol, 'utf8'); } catch { return null; }
};

if (dogrudanMi(import.meta.url)) {
  const [aday, ...dogrulamalar] = process.argv.slice(2);
  if (!aday || dogrulamalar.length === 0) {
    process.stderr.write('Kullanım: oy-say.mjs <aday-N.md> <dogrulama-N-1.md> [<dogrulama-N-2.md> [<dogrulama-N-3.md>]]\n');
    process.exit(2);
  }
  let durum = null;
  try { durum = JSON.parse(readFileSync(join(dirname(aday), 'durum.json'), 'utf8')); } catch { /* okunamadı */ }
  const kayit = Array.isArray(durum?.adaylar) ? durum.adaylar.find((a) => a?.dosya === basename(aday)) : null;
  const { oylar, sonuc } = hesapla(oku(aday), dogrulamalar.map(oku), durum?.kapsam ?? null, kayit?.guven);
  // Okunamayan dosyanın adı nedene eklenir; yönetici hangi oyu yeniden soracağını görsün (bizim kararımız, kaynaksız).
  if (sonuc.neden === 'aday önemi okunamadı') sonuc.neden += `: ${aday}`;
  const okunamayan = dogrulamalar.filter((_, k) => oylar[k] === null);
  if (okunamayan.length) {
    sonuc.neden = `okunamayan doğrulama var: ${okunamayan.join(', ')}`;
    sonuc.yeniden_sor = okunamayan;
  }
  process.stdout.write(JSON.stringify(sonuc) + '\n');
}
