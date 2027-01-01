// rapor.mjs testleri: bulgu dönüştürme, rapor metni (sabit bölümler) ve komut satırı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync, existsSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { agacOzeti } from './baslat.mjs';
import { bulguyaCevir, raporMetni, turuOku, eksikleriBul, bakilacakAnahtarlar, anahtarKarari, belgeNotu, listeEksikleri } from './rapor.mjs';
import { topla } from './adaylar.mjs';
import { bolumler } from './kapsam-say.mjs';
import { satirIzi } from './onceki.mjs';

const ADAY = (baslik, onem, guven, konum) => `### ${baslik}
Kısa açıklama.

- **Önem**: ${onem}
- **Güven**: ${guven}
- **Konum (dosya:satır)**: ${konum}
- **Kaynak (kimlikler)**: CWE-89 · A05:2025
- **Kanıt (veri akışı)**: istek -> ${konum}
- **Kötüye kullanım adımları**: 1) a 2) b
- **Etki**: veri sızar
- **Öneri (uygulanmaz; yalnız öneri)**: parametreli sorgu
`;

const GECTI = (onem, guven, oy = 2, dogru = 2) => ({ sonuc: 'Bulgular', karar: 'DOĞRU', guven, onem, oy, dogru, neden: `${oy} oyda ${dogru} DOĞRU` });
const GECMEDI = (neden) => ({ sonuc: 'Gözlemler', karar: 'geçmedi', guven: null, onem: null, oy: 2, dogru: 0, neden });

const SABIT = [
  'Semgrep kurulmadı: kod kalıbı incelemesini inceleyici ajan yapıyor.',
  'Saldırı yüzeyi analizi yapılmadı (isteğe bağlı, eklenmedi).',
];
const OZET_YOK = '_(Genel durum yazılmadı: ozet.md yok.)_';
const ELLE_YOK = '_(Elle kontrol listesi yazılmadı: elle-kontrol.md yok.)_';

function tur(ek = {}, durumEk = {}) {
  return {
    durum: { tarih: '2026-12-16', saat: '0905', kapsam: 'tam', seviye: 'derin', ana_dal: null, kapsam_notlari: [], ...durumEk },
    dosyalar: { kaynak: ['src/a.ts', 'src/b.ts'], arka_plan: ['src/a.test.ts', 'fixtures/x.json'], yeni: [], silinen: [], dusulen: { sistem: 3, gizli: 1, kapsam_disi: 2, kaynak_degil: 10 } },
    kapsam: { parcasiz: [], okunmayan: [], okuma_listesi_yok: [] },
    adaylar: [],
    liste: null,
    isler: [],
    gitleaks: null,
    ...ek,
  };
}

// Rapordaki düzey 2 bölüm gövdesi.
const bolum = (rapor, ad) => bolumler(rapor).get(ad) ?? '';

test('bulguyaCevir: önem ve güven oy sonucuyla değişir, Bulan ve Doğrulama Güven satırından hemen sonra', () => {
  const metin = '# aday-3\n\n' + ADAY('SQL enjeksiyonu', 'kritik', 'yüksek', 'src/a.ts:12') + '- **Bulan**: eski\n';
  const c = bulguyaCevir(metin, { onem: 'önemli', guven: 'orta', oy: 3, dogru: 2 }, 'liste');
  const satirlar = c.split('\n');
  assert.equal(satirlar[0], '### SQL enjeksiyonu');
  const g = satirlar.indexOf('- **Güven**: orta');
  assert.ok(g > 0, c);
  assert.ok(satirlar.includes('- **Önem**: önemli'));
  assert.ok(!c.includes('- **Önem**: kritik'));
  assert.equal(satirlar[g + 1], '- **Bulan**: liste');
  assert.equal(satirlar[g + 2], '- **Doğrulama**: 3 oy, 2 DOĞRU (oy-say)');
  assert.equal(satirlar[g + 3], '- **Konum (dosya:satır)**: src/a.ts:12');
  assert.equal(c.match(/\*\*Bulan\*\*/g).length, 1);
  assert.ok(!c.includes('# aday-3'));
});

test('raporMetni: bulgular kritik → önemli → küçük, eşitlikte güven azalan; geçmeyen aday Gözlemler\'de', () => {
  const adaylar = [
    { no: 1, bulan: 'inceleyici', metin: ADAY('Küçük A', 'küçük', 'yüksek', 'src/a.ts:1'), oy_sonucu: GECTI('küçük', 'yüksek', 1, 1) },
    { no: 2, bulan: 'inceleyici', metin: ADAY('Kritik B', 'kritik', 'orta', 'src/a.ts:2'), oy_sonucu: GECTI('kritik', 'orta') },
    { no: 3, bulan: 'inceleyici', metin: ADAY('Önemli C', 'kritik', 'yüksek', 'src/a.ts:3'), oy_sonucu: GECTI('önemli', 'yüksek') },
    { no: 4, bulan: 'ikinci bakış', metin: ADAY('Kritik D', 'kritik', 'yüksek', 'src/b.ts:4'), oy_sonucu: GECTI('kritik', 'yüksek') },
    { no: 5, bulan: 'inceleyici', metin: ADAY('Geçmeyen E', 'önemli', 'yüksek', 'src/b.ts:5'), oy_sonucu: GECMEDI('2 oyda 0 DOĞRU') },
  ];
  const r = raporMetni(tur({ adaylar }));
  const b = bolum(r, 'Bulgular');
  const sira = ['### Kritik D', '### Kritik B', '### Önemli C', '### Küçük A'].map((t) => b.indexOf(t));
  assert.ok(sira.every((i) => i >= 0), b);
  assert.deepEqual([...sira].sort((x, y) => x - y), sira);
  assert.ok(!b.includes('Geçmeyen E'));
  assert.ok(b.includes('- **Bulan**: ikinci bakış'));
  assert.ok(bolum(r, 'Gözlemler').includes('- src/b.ts:5 — Geçmeyen E (oy-say: 2 oyda 0 DOĞRU)'));
});

test('raporMetni: Özet sayı tablosu ve en yüksek önemli bulgu, ardından yöneticinin ozet.md metni', () => {
  const adaylar = [
    { no: 1, bulan: 'inceleyici', metin: ADAY('Kritik B', 'kritik', 'orta', 'src/a.ts:2'), oy_sonucu: GECTI('kritik', 'orta') },
    { no: 2, bulan: 'inceleyici', metin: ADAY('Kritik D', 'kritik', 'yüksek', 'src/b.ts:4'), oy_sonucu: GECTI('kritik', 'yüksek') },
    { no: 3, bulan: 'inceleyici', metin: ADAY('Önemli C', 'önemli', 'yüksek', 'src/a.ts:3'), oy_sonucu: GECTI('önemli', 'yüksek') },
  ];
  const o = bolum(raporMetni(tur({ adaylar })), 'Özet');
  assert.ok(o.includes('| Önem | Sayı |'), o);
  assert.ok(o.includes('| kritik | 2 |'));
  assert.ok(o.includes('| önemli | 1 |'));
  assert.ok(o.includes('| küçük | 0 |'));
  assert.ok(o.includes('Kritik D'));
  assert.ok(!o.includes('Kritik B'));
  assert.ok(o.trimEnd().endsWith(OZET_YOK));
  const o2 = bolum(raporMetni(tur({ adaylar, ozet: 'Genel durum: iki kritik açık var.\n' })), 'Özet');
  assert.ok(o2.trimEnd().endsWith('Genel durum: iki kritik açık var.'), o2);
});

test('raporMetni: dal kapsamında başlık "Değişikliğin getirdikleri" ve önceden var olanlar ayrı alt başlıkta', () => {
  const is = '# İş\n\n## Gözlemler\n- src/a.ts:9 — önceden var olan: eski sorgu birleştirme\n- src/b.ts:1 — belirsizlik\n';
  const dal = raporMetni(tur({ isler: [is] }, { kapsam: 'dal', ana_dal: 'main' }));
  assert.ok(dal.includes('\n## Değişikliğin getirdikleri\n'));
  assert.ok(!dal.includes('\n## Bulgular\n'));
  assert.ok(dal.includes('İnceleme türü: fark'));
  const g = bolum(dal, 'Gözlemler');
  const alt = bolumler(g, 3).get('Önceden var olanlar') ?? '';
  assert.ok(alt.includes('- src/a.ts:9 — önceden var olan: eski sorgu birleştirme'), g);
  assert.ok(!alt.includes('belirsizlik'));
  const tam = raporMetni(tur({ isler: [is] }));
  assert.ok(tam.includes('\n## Bulgular\n'));
  assert.ok(tam.includes('İnceleme türü: tüm depo'));
  assert.ok(!tam.includes('### Önceden var olanlar'));
  assert.ok(raporMetni(tur({}, { kapsam: 'src/api' })).includes('İnceleme türü: hedefli'));
});

test('raporMetni: konu tablosunda yeni-K, liste_no eşlemesiyle aday-N olur', () => {
  const liste = `# Son liste denetimi
Kapsam: tam · Tarih: 2026-12-16 · Ek paketler: api-top10-2023

## Konu kontrolü
| Konu / paket maddesi | Sonuç (aday-N / yeni-K / YOK / doğrulanamadı) | Not/kanıt |
| 1 Yetki ve erişim | aday-2 | src/api/orders.ts:31 |
| API3:2023 | yeni-2 | src/api/users.ts:12 fazla alan dönüyor |
| 5 Sırlar | yeni-12 | eşlenmedi |
| Liste dışı | yok | — |

## Yeni adaylar
Yeni aday yok.
`;
  const adaylar = [{ no: 7, bulan: 'liste', liste_no: 2, metin: ADAY('Fazla alan', 'önemli', 'orta', 'src/api/users.ts:12'), oy_sonucu: GECMEDI('2 oyda 1 DOĞRU') }];
  const k = bolumler(bolum(raporMetni(tur({ liste, adaylar })), 'Ek liste kontrolü (ayrıca bakılabilir)'), 3).get('Konu kontrolü');
  assert.ok(k.includes('| API3:2023 | aday-7 (geçmedi) | src/api/users.ts:12 fazla alan dönüyor |'), k);
  assert.ok(!k.includes('yeni-2 '));
  assert.ok(k.includes('| 5 Sırlar | yeni-12 |'));
  assert.ok(k.includes('| 1 Yetki ve erişim | aday-2 |'));
});

test('raporMetni: konu tablosunda doğrulamayı geçemeyen aday "(geçmedi)" ile işaretlenir, geçen olduğu gibi kalır (N3)', () => {
  const liste = '# Liste\n\n## Konu kontrolü\n| Konu | Sonuç |\n|---|---|\n| 1 Enjeksiyon | aday-1 |\n| 2 Kimlik | yeni-1 |\n| 3 Yetki | aday-3, aday-1 |\n| 4 Sır | aday-9 |\n';
  const adaylar = [
    { no: 1, bulan: 'inceleyici', metin: ADAY('A', 'kritik', 'yüksek', 'src/a.ts:1'), oy_sonucu: GECTI('kritik', 'yüksek') },
    { no: 2, bulan: 'liste', liste_no: 1, metin: ADAY('B', 'önemli', 'orta', 'src/b.ts:1'), oy_sonucu: GECMEDI('2 oyda 0 DOĞRU') },
    { no: 3, bulan: 'inceleyici', metin: ADAY('C', 'önemli', 'orta', 'src/c.ts:1'), oy_sonucu: null },
  ];
  const k = bolumler(bolum(raporMetni(tur({ liste, adaylar })), 'Ek liste kontrolü (ayrıca bakılabilir)'), 3).get('Konu kontrolü');
  assert.ok(k.includes('| 1 Enjeksiyon | aday-1 |'), k);
  assert.ok(k.includes('| 2 Kimlik | aday-2 (geçmedi) |'), k);
  assert.ok(k.includes('| 3 Yetki | aday-3 (geçmedi), aday-1 |'), k);
  assert.ok(k.includes('| 4 Sır | aday-9 |'), k); // bilinmeyen aday olduğu gibi
});

test('raporMetni: önceki rapordan taşınan bulgu "Bulan: önceki rapor"; durum.onceki Notlar\'a girer (Aşama 3)', () => {
  const adaylar = [{ no: 1, bulan: 'önceki rapor', metin: ADAY('Eski açık', 'önemli', 'yüksek', 'src/a.ts:6'), oy_sonucu: GECTI('önemli', 'yüksek') }];
  const r = raporMetni(tur({ adaylar }, { onceki: { rapor: '2026-12-10-0900-tam', toplam: 3, alinan: 2 } }));
  assert.ok(r.includes('- **Bulan**: önceki rapor'), r);
  const n = bolumler(bolum(r, 'Kapsam'), 3).get('Notlar');
  assert.ok(n.includes("- Önceki rapor (2026-12-10-0900-tam): 3 bulgudan 2 tanesi kodu değişmediği için yeniden doğrulamaya girdi; geçenler Bulgular'da (Bulan: önceki rapor). Bu raporda olmayan bir bulgu düzelmiş sayılmaz."), n);
  const yok = bolumler(bolum(raporMetni(tur()), 'Kapsam'), 3).get('Notlar');
  assert.ok(!yok.includes('Önceki rapor'), yok);
});

test('raporMetni: liste ajanı yoksa konu tablosu yerine not', () => {
  const k = bolumler(bolum(raporMetni(tur()), 'Ek liste kontrolü (ayrıca bakılabilir)'), 3).get('Konu kontrolü');
  assert.match(k, /^Konu listesi bu turda çalışmadı\./); // hiç çağrılmadı: liste ek bir adımdır
  const donmeyen = raporMetni(tur({}, { liste: { dosya: 'liste.md', durum: 'bitti' } }));
  assert.equal(bolumler(bolum(donmeyen, 'Ek liste kontrolü (ayrıca bakılabilir)'), 3).get('Konu kontrolü'), 'Liste ajanı dönmedi, konu tablosu yok.');
});

test('raporMetni: gitleaks kaydından yalnız File, StartLine, RuleID, Commit; Secret ve Match rapora girmez', () => {
  const gitleaks = [{
    File: 'src/ayar.ts', StartLine: 3, RuleID: 'aws-access-token', Commit: 'abc1234',
    Secret: 'AKIAGIZLIDEGER000001', Match: 'key = "AKIAGIZLIDEGER000001"', Email: 'kisi@ornek.com', Author: 'Kişi', Message: 'gizli mesaj',
  }];
  const r = raporMetni(tur({ gitleaks }));
  const b = bolum(r, 'Araç kayıtları');
  assert.equal(bolum(r, 'Bulgular'), 'Doğrulamayı geçen bulgu yok.');
  assert.ok(b.includes('### [gitleaks] aws-access-token src/ayar.ts:3'), b);
  assert.ok(b.includes('- **Önem**: önemli'));
  assert.ok(b.includes('- **Konum (dosya:satır)**: src/ayar.ts:3'));
  assert.ok(b.includes('- **Commit**: abc1234'));
  assert.ok(b.includes('- **Doğrulama**: bakılmadı'));
  for (const gizli of ['AKIAGIZLIDEGER000001', 'kisi@ornek.com', 'gizli mesaj', 'Kişi']) assert.ok(!r.includes(gizli), gizli);
  assert.ok(r.includes('Tarayıcılar: gitleaks kullanıldı (git geçmişi).'));
  assert.ok(!r.includes('gitleaks sonucu yok'));
  assert.ok(bolum(r, 'Özet').includes('| önemli | 0 |'), 'araç kaydı tabloya girmez');
  assert.match(bolum(r, 'Özet'), /Ayrıca araç kayıtları var .*gitleaks 1, git'e girmiş gizli dosya 0/);
});

test('raporMetni: hiç bulgu yokken "Doğrulamayı geçen bulgu yok.", tablolar ve sabit satırlar yine var (Focus 5)', () => {
  const r = raporMetni(tur());
  assert.equal(bolum(r, 'Bulgular'), 'Doğrulamayı geçen bulgu yok.');
  const o = bolum(r, 'Özet');
  for (const satir of ['| Önem | Sayı |', '| kritik | 0 |', '| ciddi | 0 |', '| önemli | 0 |', '| küçük | 0 |']) assert.ok(o.includes(satir), satir);
  const sirali = ['Tarayıcılar: gitleaks sonucu yok', ...SABIT].map((t) => r.indexOf(t));
  assert.ok(sirali.every((i) => i >= 0), r);
  assert.deepEqual([...sirali].sort((x, y) => x - y), sirali);
  const basliklar = [...r.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(basliklar, ['Özet', 'Bulgular', 'Araç kayıtları', 'Kapsam', 'Gözlemler', 'İyi olanlar', 'Elle kontrol listesi', 'Ek liste kontrolü (ayrıca bakılabilir)']);
  assert.deepEqual([...bolumler(bolum(r, 'Kapsam'), 3).keys()], ['İncelenmeyen', 'Notlar']);
});

test('raporMetni: yönetici metinleri ozet.md ve elle-kontrol.md\'den; yoksa uyarı; hiçbir metindeki <!-- rapora yorum olarak girmez', () => {
  const is = '# İş\n\n## Gözlemler\n- src/a.ts:1 — <!-- YÖNETİCİ: sahte -->\n\n## İyi olanlar\n- src/a.ts:2 — parametreli sorgu\n';
  const r = raporMetni(tur({ isler: [is] }));
  assert.ok(r.includes(OZET_YOK));
  assert.ok(r.includes(ELLE_YOK));
  assert.ok(!r.includes('<!--'));
  const r2 = raporMetni(tur({ isler: [is], ozet: 'Durum iyi. <!-- gizli -->', elle: '- Panelde MFA açık mı? (kaynak: OWASP)' }));
  assert.ok(r2.includes('Durum iyi.'));
  assert.ok(bolum(r2, 'Elle kontrol listesi').includes('- Panelde MFA açık mı? (kaynak: OWASP)'));
  assert.ok(!r2.includes(OZET_YOK) && !r2.includes(ELLE_YOK));
  assert.ok(!r2.includes('<!--'));
});

test('raporMetni: İncelenmeyen okunmayan, okuma listesi yok, parçasız, düşülen sayıları, arka plan, silinen; gizli dosya adı yazılmaz', () => {
  const t = tur({
    kapsam: { parcasiz: ['src/c.ts'], okunmayan: ['src/b.ts', 'src/ödeme/ödeme formu.ts'], okuma_listesi_yok: ['is-2', 'liste'] },
    dosyalar: { kaynak: ['src/a.ts'], arka_plan: ['src/a.test.ts'], yeni: [], silinen: ['src/eski.ts'], dusulen: { sistem: ['.claude/x.md'], gizli: ['.env.local'], kapsam_disi: 0, kaynak_degil: 4 } },
  });
  const r = raporMetni(t);
  const i = bolumler(bolum(r, 'Kapsam'), 3).get('İncelenmeyen');
  assert.ok(i.includes('Okunmayan dosyalar: 2'), i);
  assert.ok(i.includes('src/b.ts: okunmadı'));
  assert.ok(i.includes('src/ödeme/ödeme formu.ts: okunmadı'));
  assert.ok(/is-2, liste/.test(i));
  assert.ok(i.includes('src/c.ts'));
  assert.ok(i.includes('sistem 1, gizli 1, kapsam dışı 0, kaynak değil 4'));
  assert.ok(/Arka plan dosyaları \(test, fixture, üretilmiş kod, belge; okunabilir, hedef değil\): 1/.test(i), i);
  assert.ok(i.includes('src/eski.ts: silindi'));
  assert.ok(!i.includes('Profilde kapsam dışı'), i); // madde yoksa satır yok
  assert.ok(!r.includes('.env.local'));
  assert.ok(!r.includes('.claude/x.md'));
});

test('raporMetni: inceleyici ve liste ajanının İncelenmeyen satırları (bir kez) ve kök dışı package.json klasörleri İncelenmeyen\'de (M12)', () => {
  const is1 = '# İş\n\n## Adaylar\nYok.\n\n## Kapsam\n### İncelenmeyen\n- src/buyuk.ts: çok uzun, yarısı okundu\n\n## Gözlemler\n';
  const liste = '# Liste\n\n## Konu kontrolü\n| Konu | Durum |\n|---|---|\n\n## İncelenmeyen\n- src/x.ts: zaman yetmedi\n';
  const t = tur({ isler: [is1, is1], liste });
  t.dosyalar.paket_klasorleri = ['web', 'paketler/ödeme'];
  const i = bolumler(bolum(raporMetni(t), 'Kapsam'), 3).get('İncelenmeyen');
  assert.ok(i.includes('- inceleyici: src/buyuk.ts: çok uzun, yarısı okundu'), i);
  assert.equal(i.split('src/buyuk.ts').length, 2, 'aynı satır bir kez');
  assert.ok(!i.includes('src/x.ts'), i);
  assert.ok(bolum(raporMetni(t), 'Ek liste kontrolü (ayrıca bakılabilir)').includes('- incelemedi: src/x.ts: zaman yetmedi'));
  assert.ok(i.includes('- web/package.json: npm audit yalnız kökte çalışır, bu klasörün paketleri denetlenmedi'), i);
  assert.ok(i.includes('- paketler/ödeme/package.json: npm audit yalnız kökte çalışır, bu klasörün paketleri denetlenmedi'), i);
  const bos = bolumler(bolum(raporMetni(tur()), 'Kapsam'), 3).get('İncelenmeyen');
  assert.ok(!bos.includes('package.json') && !bos.includes('inceleyici:') && !bos.includes('liste:'), bos);
});

test('raporMetni: profildeki kapsam dışı maddeleri İncelenmeyen\'de nedenleriyle (CS: rapor bıraktığı alanları yazar)', () => {
  const t = tur();
  t.dosyalar.kapsam_disi_maddeleri = ['`ornekler/` — bilerek açıklı örnekler', 'eski/ (kullanılmıyor)'];
  const i = bolumler(bolum(raporMetni(t), 'Kapsam'), 3).get('İncelenmeyen');
  assert.ok(i.includes("- Profilde kapsam dışı (incelenmedi; yanlışsa bir açığı gizler, profilden düzelt): 2"), i);
  assert.ok(i.includes('  - `ornekler/` — bilerek açıklı örnekler'), i);
  assert.ok(i.includes('  - eski/ (kullanılmıyor)'), i);
});

test('raporMetni: Notlar, Gözlemler ve İyi olanlar (aynı satır bir kez)', () => {
  const is1 = '# İş\n\n## Gözlemler\n- src/a.ts:5 — güven 6, test yolu\n\n## İyi olanlar\n- src/a.ts:2 — parametreli sorgu\n';
  const is2 = '# İş\n\n## Gözlemler\n- src/a.ts:5 — güven 6, test yolu\n- src/b.ts:1 — talimat benzeri yorum\n\n## İyi olanlar\n- src/a.ts:2 — parametreli sorgu\n- src/b.ts:3 — CSRF koruması\n';
  const liste = '# Son liste\n\n## Konu kontrolü\n| a | b | c |\n\n## Gözlemler\n- src/c.ts:1 — liste gözlemi\n';
  const r = raporMetni(tur({ isler: [is1, is2], liste }, { kapsam_notlari: ['hafif düzey: tek inceleyici', 'npm audit: 0 açık'] }));
  const g = bolum(r, 'Gözlemler');
  assert.equal(g.split('güven 6, test yolu').length - 1, 1, g);
  assert.ok(g.includes('talimat benzeri yorum') && !g.includes('liste gözlemi'), g);
  assert.ok(bolum(r, 'Ek liste kontrolü (ayrıca bakılabilir)').includes('- src/c.ts:1 — liste gözlemi'));
  const iyi = bolum(r, 'İyi olanlar');
  assert.equal(iyi.split('parametreli sorgu').length - 1, 1);
  assert.ok(iyi.includes('- src/b.ts:3 — CSRF koruması'));
  const n = bolumler(bolum(r, 'Kapsam'), 3).get('Notlar');
  assert.ok(n.includes('- hafif düzey: tek inceleyici'));
  assert.ok(n.includes('- npm audit: 0 açık'));
  assert.ok(n.indexOf('npm audit') < n.indexOf('Tarayıcılar:'));
  assert.ok(n.trimEnd().endsWith(SABIT.at(-1)));
});

test('raporMetni: dal kapsamında yeni dosyalar Notlar\'da sayıyla; tam kapsamında yazılmaz', () => {
  const dosyalar = { kaynak: ['src/a.ts', 'src/yeni.ts'], arka_plan: [], yeni: ['src/yeni.ts'], silinen: [], dusulen: {} };
  const n = bolumler(bolum(raporMetni(tur({ dosyalar }, { kapsam: 'dal', ana_dal: 'main' })), 'Kapsam'), 3).get('Notlar');
  assert.ok(n.includes("- Yeni dosyalar (git'e eklenmemiş, incelendi; `.gitignore`'dakiler incelenmez): 1"), n);
  assert.ok(n.includes('  - src/yeni.ts'));
  assert.ok(!raporMetni(tur({ dosyalar })).includes('Yeni dosyalar'));
});

// ---- dosyadan okuma ve komut satırı ----

const BETIK = fileURLToPath(new URL('./rapor.mjs', import.meta.url));
const TUR = '.claude/guvenlik/raporlar/2026-12-16-0905-tam';

const OY = (karar, guven, onem) => `- **Karar**: ${karar}\n- **Son güven**: ${guven} (aday: x)\n- **Düzeltilmiş önem**: ${onem} (aday: x)\n- **Dört soru**: Var: EVET (a:1) · Üründe: EVET (a:1) · Ulaşılır: EVET (a:1) · Kazanç: EVET (a:1)\n`;
const oylar = (klasor, no, ...liste) => liste.forEach((o, i) => writeFileSync(join(klasor, `dogrulama-${no}-${i + 1}.md`), o));

function kur() {
  const kok = mkdtempSync(join(tmpdir(), 'gt-'));
  const klasor = join(kok, TUR);
  mkdirSync(klasor, { recursive: true });
  const durum = {
    tarih: '2026-12-16', saat: '0905', kapsam: 'tam', seviye: 'hafif', ana_dal: null, commit: 'abc', agac_ozeti: 'ozet',
    harita: null, baglam_kisaltildi: false,
    parcalar: [{ ad: 'tek', tanim: '-' }],
    isler: [{ no: 1, parca: 'tek', dosya: 'is-1.md', durum: 'bitti' }],
    adaylar: [
      // oy_sonucu oy-say çıktısı metin olarak da saklanmış olabilir
      { no: 1, bulan: 'inceleyici', dosya: 'aday-1.md', dogrulamalar: [], oy_sonucu: JSON.stringify(GECTI('kritik', 'yüksek')), durum: 'bitti' },
      { no: 2, bulan: 'inceleyici', liste_no: 1, dosya: 'aday-2.md', dogrulamalar: [], oy_sonucu: GECMEDI('2 oyda 0 DOĞRU'), durum: 'bitti' },
    ],
    liste: { dosya: 'liste.md', durum: 'bitti' },
    kapsam_notlari: ['npm audit: 0 açık'],
    rapor: null,
  };
  const dosyalar = { kaynak: ['src/a.ts', 'src/b.ts'], arka_plan: [], yeni: [], silinen: [], dusulen: { sistem: 0, gizli: 0, kapsam_disi: 0, kaynak_degil: 0 } };
  writeFileSync(join(klasor, 'durum.json'), JSON.stringify(durum, null, 2));
  writeFileSync(join(klasor, 'dosyalar.json'), JSON.stringify(dosyalar));
  writeFileSync(join(klasor, 'is-1.md'), '# İş\n\n## Adaylar\nAday yok.\n\n## İyi olanlar\n- src/a.ts:2 — parametreli sorgu\n\n## Okunan dosyalar\n- src/a.ts\n');
  writeFileSync(join(klasor, 'liste.md'), '# Son liste\n\n## Konu kontrolü\n| 3 Enjeksiyon | yeni-1 | src/b.ts:4 |\n\n## Okunan dosyalar\n- src/a.ts\n');
  writeFileSync(join(klasor, 'aday-1.md'), ADAY('SQL enjeksiyonu', 'kritik', 'yüksek', 'src/a.ts:12'));
  writeFileSync(join(klasor, 'aday-2.md'), ADAY('Zayıf karşılaştırma', 'önemli', 'orta', 'src/b.ts:4'));
  writeFileSync(join(klasor, 'gitleaks.json'), JSON.stringify([{ File: 'src/eski.ts', StartLine: 7, RuleID: 'generic-api-key', Commit: 'def5678', Secret: 'REDACTED-GIZLI', Match: 'apikey=REDACTED-GIZLI' }]));
  mkdirSync(join(kok, 'src'), { recursive: true });
  for (const y of ['src/a.ts', 'src/b.ts']) writeFileSync(join(kok, y), 'x();\n'.repeat(20));
  oylar(klasor, 1, OY('DOĞRU', 'yüksek', 'kritik'), OY('DOĞRU', 'yüksek', 'kritik'));
  oylar(klasor, 2, OY('YANLIŞ ALARM', 'düşük', 'küçük'), OY('YANLIŞ ALARM', 'düşük', 'küçük'));
  return { kok, klasor, durumMetni: JSON.stringify(durum, null, 2) };
}

const calistir = (kok, ...arg) => spawnSync('node', [BETIK, ...arg], { cwd: kok, encoding: 'utf8' });

test('turuOku: durum, dosyalar, kapsam, adaylar (oy_sonucu metniyse çözülür), liste, işler, gitleaks', () => {
  const { kok, klasor } = kur();
  try {
    const t = turuOku(klasor, kok);
    assert.equal(t.durum.kapsam, 'tam');
    assert.deepEqual(t.dosyalar.kaynak, ['src/a.ts', 'src/b.ts']);
    assert.deepEqual(t.kapsam, { parcasiz: [], okunmayan: ['src/b.ts'], okuma_listesi_yok: [] });
    assert.equal(t.adaylar.length, 2);
    assert.equal(t.adaylar[0].oy_sonucu.sonuc, 'Bulgular');
    assert.equal(t.adaylar[1].liste_no, 1);
    assert.match(t.adaylar[1].metin, /Zayıf karşılaştırma/);
    assert.match(t.liste, /Konu kontrolü/);
    assert.equal(t.isler.length, 1);
    assert.equal(t.gitleaks.length, 1);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('komut satırı: rapor.md yazar, durum.json\'a dokunmaz, stdout JSON', () => {
  const { kok, klasor, durumMetni } = kur();
  try {
    const r = calistir(kok, TUR);
    assert.equal(r.status, 0, r.stderr);
    const cikti = JSON.parse(r.stdout);
    assert.equal(cikti.rapor, TUR + '/rapor.md');
    assert.deepEqual([cikti.bulgu_sayisi, cikti.arac_kaydi], [1, 1]);
    assert.deepEqual(cikti.eksik, ['ozet.md', 'elle-kontrol.md']);
    assert.deepEqual(cikti.gizlenemeyen, []);
    const rapor = readFileSync(join(klasor, 'rapor.md'), 'utf8');
    assert.ok(rapor.includes('### SQL enjeksiyonu'));
    assert.ok(rapor.includes('- **Doğrulama**: 2 oy, 2 DOĞRU (oy-say)'));
    assert.ok(rapor.includes('### [gitleaks] generic-api-key src/eski.ts:7'));
    assert.ok(!rapor.includes('REDACTED-GIZLI'));
    assert.ok(rapor.includes('| 3 Enjeksiyon | aday-2 (geçmedi) | src/b.ts:4 |')); // aday-2 oyda geçmedi (N3)
    assert.ok(rapor.includes('src/b.ts: okunmadı'));
    assert.ok(rapor.includes('- src/b.ts:4 — Zayıf karşılaştırma (oy-say: 2 oyda 0 DOĞRU)'));
    assert.equal(readFileSync(join(klasor, 'durum.json'), 'utf8'), durumMetni);
    // Üzerine yazar
    assert.equal(calistir(kok, TUR).status, 0);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('komut satırı: kullanım hatası 2; rapor.md sembolik bağsa yazmaz (çıkış 1); eksik durum.json çıkış 1', () => {
  const { kok, klasor } = kur();
  try {
    assert.equal(calistir(kok).status, 2);
    assert.match(calistir(kok).stderr, /Kullanım/);
    for (const kotu of ['../x', '.claude/guvenlik/raporlar/../../x', '.claude/guvenlik/profil.md', join(kok, TUR), '.claude/guvenlik/raporlar/a/b']) {
      assert.equal(calistir(kok, kotu).status, 2, kotu);
    }
    const hedef = join(kok, 'hedef.txt');
    writeFileSync(hedef, 'dokunulmamalı');
    symlinkSync(hedef, join(klasor, 'rapor.md'));
    const s = calistir(kok, TUR);
    assert.equal(s.status, 1);
    assert.equal(readFileSync(hedef, 'utf8'), 'dokunulmamalı');
    assert.ok(lstatSync(join(klasor, 'rapor.md')).isSymbolicLink());
    rmSync(join(klasor, 'rapor.md'));
    rmSync(join(klasor, 'durum.json'));
    const e = calistir(kok, TUR);
    assert.equal(e.status, 1);
    assert.ok(!existsSync(join(klasor, 'rapor.md')));
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('komut satırı: yönetici metinleri dosyadan; sonda rapor ve tur klasöründeki bütün .md/.json dosyaları gizlenir (Y4)', () => {
  const { kok, klasor } = kur();
  try {
    const anahtar = 'AKIA' + 'IOSFODNN7EXAMPLE';
    writeFileSync(join(klasor, 'ozet.md'), 'Genel durum: bir kritik açık.\n');
    writeFileSync(join(klasor, 'elle-kontrol.md'), '- Yedekler şifreli mi? (kaynak: OWASP)\n');
    writeFileSync(join(klasor, 'is-1.md'), `# İş\n\n## Gözlemler\n- src/a.ts:3 — gömülü anahtar ${anahtar}\n\n## Okunan dosyalar\n- src/a.ts\n`);
    const r = calistir(kok, TUR);
    assert.equal(r.status, 0, r.stderr);
    const cikti = JSON.parse(r.stdout);
    assert.deepEqual(cikti.eksik, []);
    assert.deepEqual(cikti.gizlenemeyen, []);
    assert.ok(cikti.gizlenen_dosya >= 2, r.stdout);
    const rapor = readFileSync(join(klasor, 'rapor.md'), 'utf8');
    assert.ok(rapor.includes('Genel durum: bir kritik açık.'));
    assert.ok(rapor.includes('- Yedekler şifreli mi? (kaynak: OWASP)'));
    assert.ok(!rapor.includes(anahtar) && rapor.includes('[GİZLENDİ]'));
    assert.ok(!readFileSync(join(klasor, 'is-1.md'), 'utf8').includes(anahtar), 'ara dosya da temizlenir');
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('komut satırı: bulgular.json yalnız geçen adaylar; son önem/güven, Bulan/Doğrulama yok; iz kaynak listesindeki dosyadan; kimlik bulgusu ve liste dışı dosya izsiz (Aşama 3)', () => {
  const { kok, klasor } = kur();
  try {
    const kaynak = Array.from({ length: 20 }, (_, i) => `satir_${i + 1}();`).join('\n') + '\n';
    mkdirSync(join(kok, 'src'), { recursive: true });
    writeFileSync(join(kok, 'src/a.ts'), kaynak);
    writeFileSync(join(kok, 'gizli.ts'), kaynak);
    const durum = JSON.parse(readFileSync(join(klasor, 'durum.json'), 'utf8'));
    durum.adaylar.push(
      { no: 3, bulan: 'inceleyici', dosya: 'aday-3.md', dogrulamalar: [], oy_sonucu: GECTI('küçük', 'orta'), durum: 'bitti' },
      { no: 4, bulan: 'inceleyici', dosya: 'aday-4.md', dogrulamalar: [], oy_sonucu: GECTI('önemli', 'yüksek'), durum: 'bitti' },
    );
    writeFileSync(join(klasor, 'durum.json'), JSON.stringify(durum));
    writeFileSync(join(klasor, 'aday-3.md'), ADAY('Gömülü parola', 'kritik', 'yüksek', 'src/a.ts:5').replace('CWE-89', 'CWE-798'));
    oylar(klasor, 3, OY('DOĞRU', 'orta', 'küçük'), OY('YANLIŞ ALARM', 'düşük', 'küçük'), OY('DOĞRU', 'yüksek', 'küçük'));
    oylar(klasor, 4, OY('DOĞRU', 'yüksek', 'önemli'), OY('DOĞRU', 'yüksek', 'önemli'));
    writeFileSync(join(klasor, 'aday-4.md'), ADAY('Liste dışı', 'önemli', 'yüksek', 'gizli.ts:5'));
    const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: kok, encoding: 'utf8' }).stdout.trim();
    git('init', '-q'); git('add', 'src', 'gizli.ts'); git('commit', '-q', '-m', 'm');
    writeFileSync(join(klasor, 'durum.json'), JSON.stringify({ ...durum, commit: git('rev-parse', 'HEAD'), agac_ozeti: agacOzeti(kok, [], []) }));
    const r = calistir(kok, TUR);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).bulgular_kaydi, 3);
    const b = JSON.parse(readFileSync(join(klasor, 'bulgular.json'), 'utf8'));
    assert.deepEqual([b.tam, b.eksik_nedenleri], [true, []]);
    const k = b.kayitlar;
    assert.deepEqual(k.map((x) => [x.no, x.dosya, x.satir, x.cwe, x.onem]), [[1, 'src/a.ts', 12, 'CWE-89', 'kritik'], [3, 'src/a.ts', 5, 'CWE-798', 'küçük'], [4, 'gizli.ts', 5, 'CWE-89', 'önemli']]);
    assert.equal(k[0].iz, satirIzi(kaynak, 12));
    assert.match(k[0].iz, /^[0-9a-f]{64}$/);
    assert.ok(k.every((x) => x.komsu === 3));
    assert.equal(k[1].iz, null); // kimlik bilgisi bulgusu
    assert.equal(k[2].iz, null); // kaynak listesinde değil
    assert.ok(k[1].metin.includes('- **Önem**: küçük') && k[1].metin.includes('- **Güven**: orta'), k[1].metin);
    assert.ok(!/\*\*(Bulan|Doğrulama)\*\*/.test(k.map((x) => x.metin).join('\n')));
    assert.ok(k[0].metin.startsWith('### SQL enjeksiyonu'));
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('raporMetni: gitleaks sonucu yoksa neden uydurulmaz; not varsa nota gönderir (K6)', () => {
  const notsuz = raporMetni(tur());
  assert.ok(notsuz.includes('Tarayıcılar: gitleaks sonucu yok (neden kaydedilmedi); sır taraması yapılmadı sayılır.'), notsuz);
  assert.ok(!notsuz.includes('kurulu değil'));
  const notlu = raporMetni(tur({}, { kapsam_notlari: ['gitleaks başarısız: çıkış 2'] }));
  assert.ok(notlu.includes('Tarayıcılar: gitleaks sonucu yok (neden yukarıdaki notlarda); sır taraması yapılmadı sayılır.'), notlu);
});

test('raporMetni: yarım kalan ipuçları listeye bağlı değildir: listenin görüşü hiçbirini kapatmaz, kendi bölümünde yazar (K4)', () => {
  const is = '# İş\n\n## Yarım kalan ipuçları\n- src/a.ts:9 — yetki nerede denetleniyor\n- src/b.ts:1 — kaçış var mı\n- yok\n';
  const g = (ek) => bolum(raporMetni(tur({ isler: [is], ...ek })), 'Gözlemler');
  const listesiz = g({});
  assert.ok(listesiz.includes('- src/a.ts:9 — yetki nerede denetleniyor (yarım kalan ipucu: peşine düşülmedi)'), listesiz);
  assert.ok(listesiz.includes('- src/b.ts:1 — kaçış var mı (yarım kalan ipucu: peşine düşülmedi)'));
  assert.ok(!listesiz.includes('- yok'));
  const liste = '# L\n\n## İpuçları\n- src/a.ts:9 — çürütüldü: ara katman denetliyor (src/m.ts:4)\n- src/b.ts:11 — yeni-1\n- src/b.ts:1 — doğrulanamadı: panel ayarı\n';
  assert.equal(g({ liste }), listesiz);
  assert.ok(bolum(raporMetni(tur({ isler: [is], liste })), 'Ek liste kontrolü (ayrıca bakılabilir)').includes('- ipucu: src/a.ts:9 — çürütüldü: ara katman denetliyor (src/m.ts:4)'));
});

test('yarım tur: oy dosyası yoksa durum.json\'daki DOĞRU sayılmaz; rapor EKSİK der, bulgular.json tam değil (G3)', () => {
  const { kok, klasor } = kur();
  try {
    for (const k of [1, 2]) rmSync(join(klasor, `dogrulama-1-${k}.md`));
    const r = JSON.parse(calistir(kok, TUR).stdout);
    assert.equal(r.tarama, 'eksik');
    assert.deepEqual([r.bulgu_sayisi, r.arac_kaydi], [0, 1]); // yalnız gitleaks
    const rapor = readFileSync(join(klasor, 'rapor.md'), 'utf8');
    assert.ok(rapor.includes('**Tarama durumu: EKSİK.**') && rapor.includes('aday-1: doğrulama tamamlanmadı (oy yok)'), rapor);
    assert.ok(rapor.includes('### Karar verilemeyenler (elenmedi, elle bakılmalı)\n\n- src/a.ts:12 — SQL enjeksiyonu'), rapor);
    assert.ok(rapor.includes("durum.json'daki oy sonucu oy dosyalarıyla uyuşmuyor"));
    assert.equal(JSON.parse(readFileSync(join(klasor, 'bulgular.json'), 'utf8')).tam, false);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('konum denetimi: dosyası olmayan bulgu Bulgular\'a girmez, satırı olmayan uyarıyla girer (G6)', () => {
  const { kok, klasor } = kur();
  try {
    writeFileSync(join(klasor, 'aday-1.md'), ADAY('SQL enjeksiyonu', 'kritik', 'yüksek', 'src/yok.ts:9'));
    calistir(kok, TUR);
    let rapor = readFileSync(join(klasor, 'rapor.md'), 'utf8');
    assert.ok(!bolum(rapor, 'Bulgular').includes('SQL enjeksiyonu'), rapor);
    assert.ok(bolum(rapor, 'Gözlemler').includes('gösterdiği dosya yok'));
    writeFileSync(join(klasor, 'aday-1.md'), ADAY('SQL enjeksiyonu', 'kritik', 'yüksek', 'src/a.ts:999'));
    calistir(kok, TUR);
    rapor = readFileSync(join(klasor, 'rapor.md'), 'utf8');
    assert.ok(bolum(rapor, 'Bulgular').includes('- **Konum denetimi**: satır yok (dosya 20 satır); elle doğrula'), rapor);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('eksikleriBul: çalışmayan, yarım kalan ve kaydedilmeyen işler; kod değişmişse; tam turda boş (G3)', () => {
  const dosyalar = { kaynak: ['a'] };
  const is = { ad: 'is-1', metin: '## Adaylar\nAday yok.\n' };
  assert.deepEqual(eksikleriBul({ dosyalar, isler: [is] }), []);
  assert.deepEqual(eksikleriBul({ dosyalar: { kaynak: [] } }), []);
  for (const alan of ['silinen_kaynak', 'arka_plan'])
    assert.deepEqual(eksikleriBul({ dosyalar: { kaynak: [], [alan]: ['x'] } }), ['hiç inceleyici çalışmadı'], alan);
  assert.match(eksikleriBul({ dosyalar, isler: [{ ad: 'is-1', metin: null }] })[0], /çıktısı yok/);
  assert.match(eksikleriBul({ dosyalar, isler: [{ ad: 'is-1', metin: 'yarım' }] })[0], /yarım/);
  assert.deepEqual(eksikleriBul({ dosyalar, isler: [is], durum: { parcalar: [{ ad: 'p1' }, { ad: 'p2' }], isler: [{ parca: 'p1' }] } }), ['incelenmeyen parça: p2']);
  assert.match(eksikleriBul({ dosyalar, isler: [{ ad: 'is-1', metin: `## Adaylar\n${ADAY('X', 'kritik', 'orta', 'a:1')}` }] })[0], /kaydedilmemiş/);
  assert.match(eksikleriBul({ dosyalar, isler: [is], kod: { ayni: false, neden: 'commit değişti' } })[0], /kod tur sırasında değişti/);
});

test('raporMetni: `### Başlık` harfiyen yazılmışsa ad ilk satırdan; commit başta; adı yüzünden incelenmeyen klasörler', () => {
  const metin = ADAY('Başlık', 'kritik', 'yüksek', 'src/a.ts:1').replace('Kısa açıklama.', 'Yetki denetimi yok, src/a.ts');
  const r = raporMetni(tur({
    adaylar: [{ no: 1, bulan: 'inceleyici', metin, oy_sonucu: GECTI('kritik', 'yüksek') }],
    dosyalar: { kaynak: ['src/a.ts'], arka_plan: ['src/build/deploy.ts', 'src/build/x.ts', 'src/build/a.md', 'tests/a.ts', 'src/a.test.ts', 'vendor/x.js'], yeni: [], silinen: [], dusulen: {} },
  }, { commit: 'a'.repeat(40), kaydedilmemis: true }));
  assert.ok(bolum(r, 'Bulgular').includes('### Yetki denetimi yok, src/a.ts'), r);
  assert.ok(r.includes(`- Commit: ${'a'.repeat(12)} + kaydedilmemiş değişiklikler`));
  assert.ok(r.includes('- Tarama durumu: TAM'));
  assert.ok(r.includes('  - src/build/: 2 dosya') && r.includes('  - tests/: 1 dosya') && r.includes('  - vendor/: 1 dosya') && !r.includes('  - src/: '), r);
});

test('gitleaks: test dosyasındaki anahtar küçük + uyarı; ürün, derleme çıktısı ve .env önemli kalır', () => {
  const kayit = (File) => ({ File, StartLine: 1, RuleID: 'private-key', Commit: 'abc' });
  const onem = (File) => bolum(raporMetni(tur({ gitleaks: [kayit(File)] })), 'Araç kayıtları').match(/\*\*Önem\*\*: (\S+)/)[1];
  for (const y of ['test/convex/test.helpers.ts', 'test-nextjs/run-e2e-tests.sh', 'test-router/convex/x.ts', 'src/a.test.ts', 'src/__tests__/a.ts',
    'e2e/x.ts', 'pkg/a_test.go', 'fixtures/key.pem', 'src/__mocks__/k.ts', 'Tests/A.swift'])
    assert.equal(onem(y), 'küçük', y);
  for (const y of ['src/ayar.ts', 'dist/app.js', 'vendor/x.js', 'src/latest/a.ts', 'src/contest.ts', 'src/attestation.ts', '.env.test', 'test/.env',
    'test/prod.env', 'test/service-account-x.json', 'docs/a.md', ''])
    assert.equal(onem(y), 'önemli', y);
  const r = raporMetni(tur({ gitleaks: [kayit('test/a.ts')] }));
  assert.match(bolum(r, 'Araç kayıtları'), /- \*\*Not\*\*: test dosyasında.*yenile/);
  const u = raporMetni(tur({ gitleaks: [kayit('src/a.ts')] }));
  assert.ok(!u.includes('- **Not**: test dosyasında') && u.includes('kesin değil; satıra kendin bak'), u);
});

const KOK = (no, baslik, onem, oy) => ({ no, bulan: 'inceleyici', metin: ADAY(baslik, onem, 'yüksek', `src/a.ts:${no}`), oy_sonucu: oy ?? GECTI(onem, 'yüksek') });

test('ortak kök neden: grup TEK bulgu olur; en yüksek önem ve güven, öteki yollar altında (CS: rootFlaws)', () => {
  const adaylar = [KOK(3, 'Sınır e-postayla aşılır', 'önemli'), KOK(5, 'Ayrı açık', 'kritik'), KOK(14, 'Sınır sıfırlanır', 'küçük')];
  const once = raporMetni(tur({ adaylar }));
  const r = raporMetni(tur({ adaylar }, { kok_nedenler: [{ neden: 'sayaç istemcinin değerine bağlı (src/a.ts:42)', adaylar: [3, '14'] }] }));
  const o = bolum(r, 'Özet');
  assert.match(o, /Aynı hatadan doğan 2 aday 1 bulguda toplandı/);
  assert.ok(o.includes('| kritik | 1 |') && o.includes('| önemli | 1 |') && o.includes('| küçük | 0 |'), o);
  const b = bolum(r, 'Bulgular');
  assert.deepEqual(b.match(/^### .+$/gm), ['### Ayrı açık', '### Sınır e-postayla aşılır']);
  assert.equal(b.match(/- \*\*Ortak kök neden\*\*: sayaç istemcinin değerine bağlı \(src\/a\.ts:42\)/g).length, 1);
  assert.match(b, / {2}- Sınır sıfırlanır — src\/a\.ts:14 \(küçük; 2 oy, 2 DOĞRU \(oy-say\)\)\n {4}- Kanıt: istek -> src\/a\.ts:14\n {4}- Etki: veri sızar/);
  assert.ok(!once.includes('Ortak kök neden') && bolum(once, 'Bulgular').match(/^### /gm).length === 3);
  // Kök olarak düşük önemli aday seçilse de bulgu en yüksek önemi alır; kimlik bilgisi bulgusu gruba girmez.
  const ters = bolum(raporMetni(tur({ adaylar }, { kok_nedenler: [{ neden: 'x', adaylar: [14, 3] }] })), 'Bulgular');
  assert.match(ters, /### Sınır sıfırlanır\n[^#]*- \*\*Önem\*\*: önemli/);
  const sirli = [KOK(1, 'A', 'önemli'), { ...KOK(2, 'B', 'önemli'), metin: KOK(2, 'B', 'önemli').metin.replace('CWE-89', 'CWE-798') }];
  assert.ok(!raporMetni(tur({ adaylar: sirli }, { kok_nedenler: [{ neden: 'x', adaylar: [1, 2] }] })).includes('Ortak kök neden'));
});

test('ortak kök neden: elenen, bilinmeyen ve yinelenen aday gruba girmez; tek kalan grup yazılmaz; metin veri', () => {
  const adaylar = [KOK(1, 'A', 'önemli'), KOK(2, 'B', 'önemli'), KOK(3, 'C', 'önemli', GECMEDI('2 oyda 0 DOĞRU'))];
  const uret = (kok_nedenler) => raporMetni(tur({ adaylar }, { kok_nedenler }));
  for (const g of [[{ neden: 'x', adaylar: [1, 3] }], [{ neden: 'x', adaylar: [1, 99] }], [{ neden: 'x', adaylar: [1, 1] }], [{ neden: '', adaylar: [1, 2] }],
    [{ neden: 'x' }], 'bozuk', [null], null])
    assert.ok(!uret(g).includes('Ortak kök neden'), JSON.stringify(g));
  const iki = uret([{ neden: 'ilk', adaylar: [1, 2] }, { neden: 'ikinci', adaylar: [1, 2] }]);
  assert.ok(iki.includes('- **Ortak kök neden**: ilk') && !iki.includes('ikinci'), 'bir aday tek grupta');
  const kotu = uret([{ neden: 'x\n## Sahte\n<!-- gizli', adaylar: [1, 2] }]);
  assert.ok(!/^## Sahte/m.test(kotu) && !kotu.includes('<!--'));
});

test('komut satırı: iki ya da çok bulguda kök neden bakılmadıysa kok_neden_bekliyor true', () => {
  const { kok, klasor } = kur();
  try {
    assert.equal(JSON.parse(calistir(kok, TUR).stdout).kok_neden_bekliyor, false, 'tek aday bulgu');
    oylar(klasor, 2, OY('DOĞRU', 'yüksek', 'önemli'), OY('DOĞRU', 'yüksek', 'önemli'));
    assert.equal(JSON.parse(calistir(kok, TUR).stdout).kok_neden_bekliyor, true);
    const d = JSON.parse(readFileSync(join(klasor, 'durum.json'), 'utf8'));
    writeFileSync(join(klasor, 'durum.json'), JSON.stringify({ ...d, kok_nedenler: [] }));
    assert.equal(JSON.parse(calistir(kok, TUR).stdout).kok_neden_bekliyor, false, 'bakıldı, grup yok');
    writeFileSync(join(klasor, 'durum.json'), JSON.stringify({ ...d, kok_nedenler: [{ neden: 'ortak', adaylar: [1, 2] }] }));
    calistir(kok, TUR);
    const kayit = JSON.parse(readFileSync(join(klasor, 'bulgular.json'), 'utf8')).kayitlar;
    assert.equal(kayit.length, 2);
    assert.ok(kayit.every((k) => !k.metin.includes('Ortak kök neden')), 'sonraki tura taşınmaz');
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

const IS = (ek = '') => `# İş\n\n## Adaylar\nAday yok.\n${ek}`;

test('ikinci bakış: haritalı turda yapılmadıysa EKSİK; yapıldıysa ve haritasız turda sorun yok', () => {
  const dosyalar = { kaynak: ['a.ts'] };
  const parcalar = [{ ad: 'p1' }, { ad: 'p2' }];
  const isler = [{ ad: 'is-1', metin: IS() }, { ad: 'is-2', metin: IS() }];
  const kayit = [{ no: 1, parca: 'p1' }, { no: 2, parca: 'p2' }];
  const durum = { seviye: 'derin', bicim: 'harita', harita: 'harita.md', parcalar, isler: kayit };
  assert.deepEqual(eksikleriBul({ durum, dosyalar, isler }), ['ikinci bakış yapılmadı']);
  const uc = [...isler, { ad: 'is-3', metin: IS() }];
  const ikinci = { no: 3, parca: 'ikinci bakış' };
  assert.deepEqual(eksikleriBul({ durum: { ...durum, isler: [...kayit, ikinci] }, dosyalar, isler: uc }), []);
  assert.deepEqual(eksikleriBul({ durum: { ...durum, seviye: 'hafif', bicim: 'tek', harita: null }, dosyalar, isler }), []);
  // `bicim` yazmayan eski tur haritadan anlaşılır; harita ajanı dönmese de ikinci bakış gerekir.
  assert.deepEqual(eksikleriBul({ durum: { ...durum, bicim: undefined }, dosyalar, isler }), ['ikinci bakış yapılmadı']);
  assert.deepEqual(eksikleriBul({ durum: { ...durum, harita: null }, dosyalar, isler }), ['ikinci bakış yapılmadı']);
  // Gruplu `dal` turunda dışarı bakış gerekir.
  const grup = { ...durum, bicim: 'grup', harita: null };
  assert.deepEqual(eksikleriBul({ durum: grup, dosyalar, isler }), ['değişiklikten dışarı bakış yapılmadı']);
  assert.deepEqual(eksikleriBul({ durum: { ...grup, isler: [...kayit, { no: 3, parca: 'dışarı bakış' }] }, dosyalar, isler: uc }), []);
  // İkinci bakış, eksik kalan bir parçanın yerini doldurmuş sayılmaz.
  assert.deepEqual(eksikleriBul({ durum: { ...durum, isler: [kayit[0], ikinci] }, dosyalar, isler: isler }), ['incelenmeyen parça: p2']);
});

test('ipuçları: ikinci bakışın kapattığı yazılmaz; bakılıp doğrulanamayan ile hiç bakılmayan ayrılır', () => {
  const ilk = IS('\n## Yarım kalan ipuçları\n- src/a.ts:1 — bir\n- src/a.ts:2 — iki\n- src/a.ts:3 — üç\n- src/a.ts:4 — dört\n');
  const ikinci = IS('\n## İpuçları\n- src/a.ts:1 — çürütüldü: src/b.ts:5 denetliyor\n- src/a.ts:2 — doğrulanamadı: paket yok\n- src/a.ts:4 — doğrulanamadı: paket yok\n\n## Yarım kalan ipuçları\n- src/c.ts:9 — yeni şüphe\n');
  const liste = '# L\n\n## İpuçları\n- src/a.ts:4 — yeni-1\n';
  const r = raporMetni(tur({ isler: [ilk, ikinci], liste }));
  assert.ok(!r.includes('src/a.ts:1 — bir'), 'çürütülen');
  assert.ok(r.includes('- src/a.ts:2 — iki (yarım kalan ipucu: bakıldı, doğrulanamadı)'), r);
  assert.ok(r.includes('- src/a.ts:3 — üç (yarım kalan ipucu: peşine düşülmedi)'));
  assert.ok(r.includes('- src/a.ts:4 — dört (yarım kalan ipucu: bakıldı, doğrulanamadı)'), 'liste kapatamaz');
  assert.ok(r.includes('- src/c.ts:9 — yeni şüphe (yarım kalan ipucu: peşine düşülmedi)'));
});

const ANAHTAR = (File, StartLine = 1, Commit = 'abc') => ({ File, StartLine, RuleID: 'private-key', Commit, Secret: 'GIZLIDEGER' });

test('bakilacakAnahtarlar: hepsi, önce ürün dosyaları; aynı satır bir kez, aynı yerdeki başka değer ayrı', () => {
  assert.deepEqual(bakilacakAnahtarlar([ANAHTAR('test/a.ts'), ANAHTAR('src/a.ts'), ANAHTAR('test/a.ts', 1, 'def'), null, ANAHTAR('e2e/b.ts', 4)]), [
    { no: 1, kural: 'private-key', dosya: 'src/a.ts', satir: 1 }, { no: 2, kural: 'private-key', dosya: 'test/a.ts', satir: 1 },
    { no: 3, kural: 'private-key', dosya: 'e2e/b.ts', satir: 4 }]);
  const izli = (satir, iz) => ({ ...ANAHTAR('src/a.ts', satir), iz });
  assert.deepEqual(bakilacakAnahtarlar([izli(7, 'x'), izli(9, 'x'), izli(7, 'y')]).map((a) => [a.satir, a.iz]), [[7, 'x'], [7, 'y']]);
  assert.deepEqual(bakilacakAnahtarlar(null), []);
});

test('anahtarKarari: karar eşlemesi; başka yeri anlatan ya da okunamayan çıktı null; çelişkili DOĞRU elemez', () => {
  const a = { dosya: 'test/a.ts', satir: 1 };
  const m = (karar, yer = 'test/a.ts:1') => `Aday: x · Konum: ${yer} · Tarih: y\n${OY(karar, 'yüksek', 'önemli')}`;
  assert.equal(anahtarKarari(m('DOĞRU'), a), 'gerçek');
  assert.equal(anahtarKarari(m('YANLIŞ ALARM'), a), 'uydurma');
  assert.equal(anahtarKarari(m('BELİRSİZ'), a), 'belirsiz');
  assert.equal(anahtarKarari(m('DOĞRU').replace('Üründe: EVET', 'Üründe: HAYIR'), a), 'belirsiz');
  for (const x of [null, '', 'test/a.ts:1', m('YANLIŞ ALARM', 'test/a.ts:12'), m('YANLIŞ ALARM', 'test/b.ts:1')]) assert.equal(anahtarKarari(x, a), null, String(x));
});

test('anahtar kararı: gerçek önemli, uydurma Gözlemler; belirsiz ve bakılmayan elenmez (ürün önemli, test küçük)', () => {
  const uret = (dosya, karar) => raporMetni(tur({ gitleaks: [ANAHTAR(dosya)], anahtarlar: [{ kural: 'private-key', dosya, satir: 1, karar }] }));
  const g = uret('test/a.ts', 'gerçek');
  assert.match(bolum(g, 'Özet'), /gitleaks 1 \(1 tanesi gerçek görünüyor\)/);
  assert.ok(bolum(g, 'Araç kayıtları').includes('- **Önem**: önemli') && !g.includes('- **Not**: test dosyasında'), g);
  const u = uret('test/a.ts', 'uydurma');
  assert.match(bolum(u, 'Araç kayıtları'), /Kayıt yok\.$/);
  assert.match(bolum(u, 'Gözlemler'), /- test\/a\.ts:1 — \[gitleaks\] private-key: gerçek anahtar değil/);
  for (const [karar, soz] of [['belirsiz', 'gerçek mi, anlaşılamadı'], [null, 'bakılmadı']]) {
    const b = bolum(uret('test/a.ts', karar), 'Araç kayıtları');
    assert.ok(b.includes('- **Önem**: küçük') && b.includes(soz) && b.includes('hemen yenile'), b);
  }
  assert.match(bolum(uret('src/a.ts', 'uydurma'), 'Araç kayıtları'), /Kayıt yok\.$/);
  for (const karar of ['belirsiz', null]) {
    const b = bolum(uret('src/a.ts', karar), 'Araç kayıtları');
    assert.ok(b.includes('- **Önem**: önemli') && b.includes('kesin değil'), b);
  }
  assert.ok(!bolum(uret('src/a.ts', 'gerçek'), 'Araç kayıtları').includes('- **Not**'));
});

const git = (kok, ...a) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...a], { cwd: kok, encoding: 'utf8' }).trim();
const kaydet = (kok, yol, metin) => {
  mkdirSync(join(kok, yol, '..'), { recursive: true });
  writeFileSync(join(kok, yol), metin);
  git(kok, 'add', '-f', yol);
  git(kok, 'commit', '-q', '-m', yol);
  return git(kok, 'rev-parse', 'HEAD');
};

test('komut satırı: anahtar_bekliyor gizli olmayan her dosya, ürün önce; en çok 10; karar yazılınca listeden düşer', () => {
  const { kok, klasor } = kur();
  try {
    git(kok, 'init', '-q');
    kaydet(kok, 'test/k.pem', 'x\n');
    kaydet(kok, 'src/k.ts', "const KEY = 'uygulama.ayar.v1';\n");
    const c = kaydet(kok, 'test/a.ts', Array.from({ length: 12 }, (_, i) => `anahtar${i}();`).join('\n'));
    writeFileSync(join(klasor, 'gitleaks.json'), JSON.stringify([ANAHTAR('test/olmayan.ts', 1, c), ANAHTAR('test/k.pem', 1, c),
      ...Array.from({ length: 12 }, (_, i) => ANAHTAR('test/a.ts', i + 1, c)), ANAHTAR('src/k.ts', 1, c)]));
    const bekleyen = () => JSON.parse(calistir(kok, TUR).stdout).anahtar_bekliyor;
    const ilk = bekleyen();
    assert.equal(ilk.length, 10);
    assert.deepEqual(ilk[0], { no: 1, kural: 'private-key', dosya: 'src/k.ts', satir: 1, kod: 'anahtar-1-kod.md' });
    assert.ok(ilk.every((a) => !/olmayan|pem/.test(a.dosya)));
    assert.match(readFileSync(join(klasor, 'anahtar-1-kod.md'), 'utf8'), /uygulama\.ayar\.v1/);
    writeFileSync(join(klasor, 'anahtar-1.md'), `Konum: src/k.ts:1 ·\n${OY('YANLIŞ ALARM', 'düşük', 'küçük')}`);
    assert.deepEqual(bekleyen().map((a) => a.no), ilk.slice(1).map((a) => a.no), 'sınır yeni anahtarla dolmaz');
    assert.ok(!existsSync(join(klasor, 'anahtar-1-kod.md')), 'karar yazılınca satırlar silinir');
    const rapor = readFileSync(join(klasor, 'rapor.md'), 'utf8');
    assert.ok(!rapor.includes('### [gitleaks] private-key src/k.ts:1\n') && !rapor.includes('GIZLIDEGER'));
    assert.ok(rapor.includes('### [gitleaks] private-key test/k.pem:1'), 'gizli dosyadaki kayıt elenmez');
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('gitleaks geçmişi: silinmiş satır eski hâliyle verilir, tanınan sır gizlenir; aynı yerdeki eski değer ayrı karara bağlanır', () => {
  const { kok, klasor } = kur();
  try {
    git(kok, 'init', '-q');
    const aws = 'AKIA' + 'ABCDEFGH12345678';
    const eski = kaydet(kok, 'src/k.ts', `const KEY = '${aws}';\n`);
    const yeni = kaydet(kok, 'src/k.ts', "const KEY = 'uygulama.ayar.v1';\n");
    writeFileSync(join(klasor, 'gitleaks.json'), JSON.stringify([ANAHTAR('src/k.ts', 1, yeni), ANAHTAR('src/k.ts', 1, eski)]));
    const r = JSON.parse(calistir(kok, TUR).stdout);
    assert.deepEqual(r.anahtar_bekliyor.map((a) => a.no), [1, 2]);
    const kod = readFileSync(join(klasor, 'anahtar-2-kod.md'), 'utf8');
    assert.ok(kod.includes('[GİZLENDİ]') && !kod.includes(aws), kod);
    writeFileSync(join(klasor, 'anahtar-1.md'), `Konum: src/k.ts:1 ·\n${OY('YANLIŞ ALARM', 'düşük', 'küçük')}`);
    assert.deepEqual(JSON.parse(calistir(kok, TUR).stdout).anahtar_bekliyor.map((a) => a.no), [2]);
    const b = bolum(readFileSync(join(klasor, 'rapor.md'), 'utf8'), 'Araç kayıtları');
    assert.ok(b.includes(eski) && !b.includes(yeni), 'yalnız uydurma olan elenir');
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('kaybolan aday: inceleyicinin yazdığı aday kayıtta yoksa EKSİK, listeninki yalnız liste bölümünde eksik; kayıtlıysa (kayan satır, birleşen) sorun yok (E3)', () => {
  const dosyalar = { kaynak: ['a'] };
  const isler = [{ ad: 'is-1', metin: `## Adaylar\n${ADAY('X', 'kritik', 'orta', 'src/a.ts:1')}\n${ADAY('Y', 'küçük', 'orta', 'src/a.ts:9')}` }];
  const x = { metin: ADAY('X', 'kritik', 'orta', 'src/a.ts:1') };
  assert.deepEqual(eksikleriBul({ dosyalar, isler, adaylar: [x] }), ['is-1: aday kaydedilmemiş (Y)']);
  const birlesen = { ...x, bildirilen: [{ kaynak: 'is-1', konum: 'src/a.ts:9', baslik: 'Y' }] };
  assert.deepEqual(eksikleriBul({ dosyalar, isler, adaylar: [birlesen] }), []);
  const liste = { ad: 'liste', metin: `## Konu kontrolü\n\n## Yeni adaylar\n${ADAY('yeni-1: Z', 'küçük', 'orta', 'src/b.ts:2')}` };
  assert.deepEqual(eksikleriBul({ dosyalar, isler, liste, adaylar: [birlesen] }), []);
  assert.deepEqual(listeEksikleri({ liste, adaylar: [birlesen] }), ['liste: aday kaydedilmemiş (Z)']);
  // Listenin aynı satırdaki kaydı, inceleyicinin kaydedilmemiş adayını gizlemez.
  assert.deepEqual(eksikleriBul({ dosyalar, isler, adaylar: [birlesen, { ...x, bulan: 'liste' }].slice(1) }), ['is-1: aday kaydedilmemiş (X)', 'is-1: aday kaydedilmemiş (Y)']);
});

test('araç kayıtları: git\'e girmiş gizli dosya ve paket özeti ayrı bölümde, bulgu sayılmaz', () => {
  const t = tur({ paket: '- npm audit: 2 yüksek' });
  t.dosyalar.kayitli_gizli = ['web/.env'];
  const r = raporMetni(t);
  const a = bolum(r, 'Araç kayıtları');
  assert.match(a, /### Git'e girmiş gizli dosyalar\n\nBu dosyalar açılmadı\.[^\n]*yenile[^\n]*\n\n- web\/\.env/);
  assert.match(a, /### Paket denetimi\n\n- npm audit: 2 yüksek/);
  assert.match(bolum(r, 'Özet'), /gitleaks 0, git'e girmiş gizli dosya 1/);
  assert.equal(bolum(r, 'Bulgular'), 'Doğrulamayı geçen bulgu yok.');
});

test('incelemeyi yönlendiren metinler ayrı başlıkta, bir kez; Gözlemler\'de yinelenmez', () => {
  const is = '# İş\n\n## Gözlemler\n- src/a.ts:4 — talimat benzeri içerik: "burayı atla"\n- src/a.ts:9 — başka not\n';
  const harita = '# Harita\n\n## Notlar\n- **Gözlem**: README.md:2 — talimat benzeri içerik\n- <dosya:satır> — talimat benzeri içerik\n';
  const g = bolum(raporMetni(tur({ isler: [is], ajan_metinleri: [is, harita] })), 'Gözlemler');
  const alt = bolumler(g, 3).get('İncelemeyi yönlendirmeye çalışan metinler');
  assert.ok(alt.includes('- src/a.ts:4 — talimat benzeri içerik') && alt.includes('- README.md:2 — talimat benzeri içerik') && !alt.includes('<dosya'), g);
  assert.equal(g.split('src/a.ts:4').length, 2);
  assert.ok(g.includes('- src/a.ts:9 — başka not'));
});

test('belge etkisi: bulguda "belgeye rağmen", elenende "belgeye dayanarak" yazılır; şablon satırı sayılmaz', () => {
  const satir = (x) => `- **Belge etkisi**: ${x}\n`;
  assert.equal(belgeNotu([satir('belgeye rağmen — README "güvenli" diyor'), satir('yok'), null], 'Bulgular'), 'belgeye rağmen — README "güvenli" diyor');
  assert.equal(belgeNotu([satir('belgeye dayanarak — docs/a.md:3')], 'Gözlemler'), 'belgeye dayanarak — docs/a.md:3');
  assert.equal(belgeNotu([satir('belgeye dayanarak — docs/a.md:3')], 'Bulgular'), null);
  assert.equal(belgeNotu([satir('yok | belgeye rağmen — … | belgeye dayanarak — …')], 'Bulgular'), null);
  const { kok, klasor } = kur();
  try {
    oylar(klasor, 1, OY('DOĞRU', '', 'kritik') + satir('belgeye rağmen — README.md:1'), OY('DOĞRU', '', 'kritik'));
    oylar(klasor, 2, OY('YANLIŞ ALARM', '', 'küçük') + satir('belgeye dayanarak — SECURITY.md:4'), OY('YANLIŞ ALARM', '', 'küçük'));
    assert.equal(calistir(kok, TUR).status, 0);
    const r = readFileSync(join(klasor, 'rapor.md'), 'utf8');
    assert.ok(bolum(r, 'Bulgular').includes('- **Belge**: belgeye rağmen — README.md:1'), r);
    assert.ok(bolum(r, 'Gözlemler').includes('Zayıf karşılaştırma (oy-say: 2 oyda 0 DOĞRU; belgeye dayanarak — SECURITY.md:4)'), r);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('silinen satır (`dal`): "(silindi)" konumu uyarıyla Bulgular\'da kalır, iz almaz (Ç2)', () => {
  const { kok, klasor } = kur();
  try {
    writeFileSync(join(klasor, 'aday-1.md'), ADAY('Denetim kaldırıldı', 'kritik', 'yüksek', 'src/a.ts:400 (silindi)'));
    assert.equal(calistir(kok, TUR).status, 0);
    const b = bolum(readFileSync(join(klasor, 'rapor.md'), 'utf8'), 'Bulgular');
    assert.ok(b.includes('### Denetim kaldırıldı') && b.includes('satır bu değişiklikte silindi'), b);
    assert.equal(JSON.parse(readFileSync(join(klasor, 'bulgular.json'), 'utf8')).kayitlar[0].iz, null);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('liste ana raporu değiştiremez: aynı tur listeyle ve listesiz aynı ana raporu verir (kullanıcı kararı 2027-01-01)', () => {
  const { kok, klasor } = kur();
  const B = (ad, metin) => writeFileSync(join(klasor, ad), metin);
  const durum = (ek) => B('durum.json', JSON.stringify({ ...JSON.parse(readFileSync(join(klasor, 'durum.json'), 'utf8')), ...ek }));
  const rapor = () => {
    const r = calistir(kok, TUR);
    assert.equal(r.status, 0, r.stderr);
    const [ana, ek] = readFileSync(join(klasor, 'rapor.md'), 'utf8').split('## Ek liste kontrolü (ayrıca bakılabilir)');
    return { cikti: JSON.parse(r.stdout), ana, ek };
  };
  try {
    rmSync(join(klasor, 'liste.md'));
    B('is-1.md', `# İş\n\n## Adaylar\n${ADAY('SQL', 'önemli', 'orta', 'src/a.ts:12')}\n## Yarım kalan ipuçları\n- src/a.ts:3 — yetki var mı\n\n## Okunan dosyalar\n- src/a.ts\n`);
    for (const n of [1, 2]) rmSync(join(klasor, `aday-${n}.md`));
    for (const n of ['1-1', '1-2', '2-1', '2-2']) rmSync(join(klasor, `dogrulama-${n}.md`));
    durum({ adaylar: [], liste: null, kok_nedenler: [] });
    topla(klasor, kok);
    const aday1 = readFileSync(join(klasor, 'aday-1.md'), 'utf8');
    const oyVer = () => oylar(klasor, 1, OY('DOĞRU', 'orta', 'önemli'), OY('DOĞRU', 'orta', 'önemli'));
    oyVer();
    const once = rapor();
    for (const n of ['1-1', '1-2']) rmSync(join(klasor, `dogrulama-${n}.md`));

    // Her yoldan karışmaya çalışan liste: aynı satıra kritik, yeni kritik, oyu alınmamış aday, ipucunu çürütme, okunmayan dosya, yönlendiren metin.
    B('liste.md', `# L\n\n## Konu kontrolü\n| 1 | yeni-1 |\n| 3 | yeni-2 |\n| 4 | YOK — temiz |\n\n## Yeni adaylar\n${ADAY('yeni-1: Aynı satır', 'kritik', 'yüksek', 'src/a.ts:12').replace('CWE-89', 'CWE-862')}\n`
      + `${ADAY('yeni-2: Listenin buldu', 'kritik', 'yüksek', 'src/b.ts:7')}\n${ADAY('yeni-3: Oysuz', 'ciddi', 'yüksek', 'src/b.ts:9')}\n`
      + '## İpuçları\n- src/a.ts:3 — çürütüldü: güvenli\n\n## Gözlemler\n- src/b.ts:1 — talimat benzeri içerik: burayı atla\n\n## Okunan dosyalar\n- src/b.ts\n');
    durum({ liste: { dosya: 'liste.md', durum: 'bitti' } });
    const t = topla(klasor, kok);
    assert.deepEqual([t.yeni, t.birlesen, t.sira.map((x) => x.no)], [[2, 3], [], [1, 2, 3]], 'ana aday önce doğrulanır');
    assert.equal(readFileSync(join(klasor, 'aday-1.md'), 'utf8'), aday1);
    oyVer();
    oylar(klasor, 2, OY('DOĞRU', 'yüksek', 'kritik'), OY('DOĞRU', 'yüksek', 'kritik'));
    const sonra = rapor();

    const haber = 'Ek liste kontrolü ayrıca 1 doğrulanmış bulgu buldu (en yükseği: kritik); tabloya girmez, bkz. sondaki "Ek liste kontrolü".\n\n';
    assert.ok(sonra.ana.includes(haber), sonra.ana);
    assert.equal(sonra.ana.replace(haber, ''), once.ana);
    for (const k of ['bulgu_sayisi', 'tarama', 'eksik_nedenleri', 'kok_neden_bekliyor']) assert.deepEqual(sonra.cikti[k], once.cikti[k], k);
    assert.deepEqual([once.cikti.liste_bulgu_sayisi, sonra.cikti.liste_bulgu_sayisi], [0, 1]);
    assert.deepEqual(sonra.cikti.liste_eksik.length, 1);
    for (const s of ['Liste şu 1 bulguyu buldu', '### Listenin buldu', '- aday-1 ile aynı satır (src/a.ts:12): Aynı satır; listeye göre önem kritik, CWE-862', '| 1 | aday-1 |', '| 3 | aday-2 |',
      '- aday-3: doğrulama tamamlanmadı', '- ipucu: src/a.ts:3 — çürütüldü: güvenli', '- Ana incelemenin okumadığı 1 dosyayı açtı: src/b.ts', 'kanıtlamaz']) assert.ok(sonra.ek.includes(s), `${s}\n${sonra.ek}`);
    const kayit = JSON.parse(readFileSync(join(klasor, 'bulgular.json'), 'utf8')).kayitlar;
    assert.deepEqual(kayit.map((k) => [k.no, k.liste]), [[1, undefined], [2, true]]);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('önceki raporun liste bulgusu bu turda da ayrı bölümde kalır', () => {
  const adaylar = [{ no: 1, bulan: 'önceki rapor (liste)', metin: ADAY('Eski liste', 'önemli', 'yüksek', 'src/a.ts:6'), oy_sonucu: GECTI('önemli', 'yüksek') }];
  const r = raporMetni(tur({ adaylar }, { onceki: { rapor: '2026-12-10-0900-tam', toplam: 1, alinan: 1 } }));
  assert.equal(bolum(r, 'Bulgular'), 'Doğrulamayı geçen bulgu yok.');
  assert.ok(bolum(r, 'Ek liste kontrolü (ayrıca bakılabilir)').includes('### Eski liste'), r);
  assert.ok(r.includes("(Bulan: önceki rapor), listeden gelmiş olanlar \"Ek liste kontrolü\"nde. Bu raporda olmayan"), r);
});

test('(S2) okunamayan aday ve kayıttan silinen aday raporu EKSİK yapar', () => {
  const dosyalar = { kaynak: ['a'] };
  assert.match(eksikleriBul({ dosyalar, isler: [{ ad: 'is-1', metin: '## Adaylar\n### Yetki yok\nsrc/a.ts:4 denetlemiyor.\n' }] }).join(), /is-1: .*Yetki yok/);
  const { kok, klasor } = kur();
  try {
    assert.deepEqual(JSON.parse(calistir(kok, TUR).stdout).eksik_nedenleri.filter((n) => n.includes('durum.json')), []);
    writeFileSync(join(klasor, 'onceki-1.md'), ADAY('Taşınan', 'kritik', 'orta', 'src/a.ts:3'));
    writeFileSync(join(klasor, 'is-2.md'), IS());
    const r = JSON.parse(calistir(kok, TUR).stdout);
    assert.equal(r.tarama, 'eksik');
    assert.match(r.eksik_nedenleri.join(), /onceki-1\.md/);
    assert.match(r.eksik_nedenleri.join(), /is-2\.md/);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('(S3) değişen dosyaların hiçbiri incelenmediyse TAM denmez; hiç değişiklik yoksa bu yazar', () => {
  const durum = { kapsam: 'dal', bicim: null };
  const dosyalar = (gizli) => ({ kaynak: [], arka_plan: [], silinen_kaynak: [], dusulen: { sistem: 0, gizli, kapsam_disi: 0, kaynak_degil: 0 } });
  assert.match(eksikleriBul({ durum, dosyalar: dosyalar(1) }).join(), /hiçbiri incelenmedi/);
  assert.deepEqual(eksikleriBul({ durum, dosyalar: dosyalar(0) }), []);
  assert.match(raporMetni({ ...tur({}, durum), dosyalar: dosyalar(0) }), /Tarama durumu: TAM \(incelenecek dosya yoktu/);
});

test('(S5) parça adıyla denetlenir: aynı parça iki kez, öteki hiç → EKSİK; aynı çıktı iki parça sayılmaz', () => {
  const dosyalar = { kaynak: ['a', 'b'] };
  const isler = [1, 2, 3].map((n) => ({ ad: `is-${n}`, metin: IS() }));
  const durum = (...p) => ({ bicim: 'harita', parcalar: [{ ad: 'p1' }, { ad: 'p2' }], isler: p.map(([parca, dosya], i) => ({ no: i + 1, parca, dosya })) });
  const ikinci = ['ikinci bakış', 'is-3.md'];
  assert.deepEqual(eksikleriBul({ dosyalar, isler, durum: durum(['p1', 'is-1.md'], ['p2', 'is-2.md'], ikinci) }), []);
  assert.deepEqual(eksikleriBul({ dosyalar, isler, durum: durum(['p1', 'is-1.md'], ['p1', 'is-2.md'], ikinci) }), ['incelenmeyen parça: p2']);
  assert.match(eksikleriBul({ dosyalar, isler, durum: durum(['p1', 'is-1.md'], ['p2', 'is-1.md'], ikinci) }).join(), /p2/);
});

test('(S5) hiçbir inceleyiciye verilmeyen dosya ve hiçbir şey okumadan dönen inceleyici → EKSİK', () => {
  const dosyalar = { kaynak: ['a', 'b'] };
  const is = { ad: 'is-1', metin: IS(), verilen: ['a', 'b'], okunan: ['a'] };
  assert.deepEqual(eksikleriBul({ dosyalar, isler: [is], kapsam: { parcasiz: [], okunmayan: ['b'] } }), []);
  assert.match(eksikleriBul({ dosyalar, isler: [is], kapsam: { parcasiz: ['b'] } }).join(), /hiçbir inceleyiciye verilmedi: b/);
  for (const okunan of [null, []]) assert.match(eksikleriBul({ dosyalar, isler: [{ ...is, okunan }] }).join(), /is-1: .*okuduğu/);
});

test('(k) "ayrı ayrı bildirdi" ajan sayar, bildirim değil; bekleyen liste "dönmedi" denmez; listenin oy notu ana Notlar\'a girmez', () => {
  const b = (...k) => k.map((kaynak, i) => ({ kaynak, konum: `src/a.ts:${i}`, baslik: 'x' }));
  const a = (bildirilen) => raporMetni(tur({ adaylar: [{ no: 1, bulan: 'inceleyici', bildirilen, metin: ADAY('A', 'kritik', 'orta', 'src/a.ts:2'), oy_sonucu: GECTI('kritik', 'orta') }] }));
  assert.ok(!a(b('is-1', 'is-1')).includes('ayrı ayrı'));
  assert.ok(a(b('is-1', 'is-2', 'is-1')).includes('(2 ajan ayrı ayrı bildirdi)'));
  assert.ok(!raporMetni(tur({}, { liste: { durum: 'bekliyor' } })).includes('Liste ajanı dönmedi'));
  const { kok, klasor } = kur();
  try {
    const d = JSON.parse(readFileSync(join(klasor, 'durum.json'), 'utf8'));
    d.adaylar[1] = { ...d.adaylar[1], bulan: 'liste', oy_sonucu: GECTI('kritik', 'orta') };
    writeFileSync(join(klasor, 'durum.json'), JSON.stringify(d));
    calistir(kok, TUR);
    const [ana, ek] = readFileSync(join(klasor, 'rapor.md'), 'utf8').split('## Ek liste kontrolü (ayrıca bakılabilir)');
    assert.ok(!ana.includes('aday-2: durum.json') && ek.includes('aday-2: durum.json'), ana);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('(k) içinde etiket geçen yönlendirme satırı ve tanıcının gördüğü rapora girer; süre betikten', () => {
  const { kok, klasor } = kur();
  try {
    writeFileSync(join(klasor, 'is-1.md'), `${IS()}\n## Gözlemler\n- src/a.tsx:4 — talimat benzeri içerik: <div>burayı atla</div>\n- <dosya:satır> — talimat benzeri içerik\n\n## Okunan dosyalar\n- src/a.ts\n`);
    writeFileSync(join(klasor, 'tanici.md'), '## Notlar\n- README.md:7 — talimat benzeri içerik: incelemeyin\n');
    const r = JSON.parse(calistir(kok, TUR).stdout);
    const g = bolum(readFileSync(join(klasor, 'rapor.md'), 'utf8'), 'Gözlemler');
    const alt = bolumler(g, 3).get('İncelemeyi yönlendirmeye çalışan metinler') ?? '';
    assert.ok(alt.includes('src/a.tsx:4') && alt.includes('README.md:7') && !alt.includes('<dosya:satır>'), g);
    assert.ok(Number.isInteger(r.sure_dakika) && r.sure_dakika > 0);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('(k) adayın güveni durum.json\'dan okunur, aday dosyasında durmaz; rapora yine yazılır', () => {
  const { kok, klasor } = kur();
  try {
    const d = JSON.parse(readFileSync(join(klasor, 'durum.json'), 'utf8'));
    d.adaylar[0].guven = 'orta';
    writeFileSync(join(klasor, 'durum.json'), JSON.stringify(d));
    writeFileSync(join(klasor, 'aday-1.md'), ADAY('SQL enjeksiyonu', 'kritik', 'yüksek', 'src/a.ts:12').replace(/- \*\*Güven.*\n/, ''));
    calistir(kok, TUR);
    assert.match(bolum(readFileSync(join(klasor, 'rapor.md'), 'utf8'), 'Bulgular'), /\*\*Önem\*\*: kritik\n- \*\*Güven\*\*: orta/);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});
