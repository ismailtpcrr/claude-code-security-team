// adaylar.mjs testleri: adayları ayırma, aynı satırı birleştirme, alıntıyla satır bulma, yeniden çalıştırma.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { adaylariAyir, alintiSatiri, birlestir, topla } from './adaylar.mjs';

const BETIK = fileURLToPath(new URL('./adaylar.mjs', import.meta.url));
const TUR = '.claude/guvenlik/raporlar/2027-01-01-0900-tam';
const ADAY = (baslik, konum, { onem = 'önemli', guven = 'orta', cwe = 'CWE-89', alinti = '' } = {}) => `### ${baslik}
Açıklama.

- **Önem**: ${onem}
- **Güven**: ${guven}
- **Konum (dosya:satır)**: ${konum}
${alinti && `- **Alıntı**: \`${alinti}\`\n`}- **Kaynak (kimlikler)**: ${cwe} · A05:2025
- **Kanıt (veri akışı)**: istek -> ${konum}
- **Etki**: ${baslik} etkisi
- **Öneri (uygulanmaz; yalnız öneri)**: düzelt
`;
const IS = (...adaylar) => `# İş\n\n## Adaylar\n${adaylar.join('\n') || 'Aday yok.\n'}\n## Gözlemler\n- yok\n`;
const KOD = Array.from({ length: 30 }, (_, i) => `satir_${i + 1}();`).join('\n') + '\n';

function kur(t, { isler = [], liste = null, durumEk = {}, kod = {} } = {}) {
  const kok = mkdtempSync(join(tmpdir(), 'aday-'));
  t.after(() => rmSync(kok, { recursive: true, force: true }));
  const klasor = join(kok, TUR);
  mkdirSync(klasor, { recursive: true });
  for (const [yol, metin] of Object.entries({ 'src/a.ts': KOD, 'src/b.ts': KOD, ...kod })) {
    mkdirSync(dirname(join(kok, yol)), { recursive: true });
    writeFileSync(join(kok, yol), metin);
  }
  isler.forEach(([, metin], i) => writeFileSync(join(klasor, `is-${i + 1}.md`), metin));
  if (liste) writeFileSync(join(klasor, 'liste.md'), liste);
  writeFileSync(join(klasor, 'dosyalar.json'), JSON.stringify({ kaynak: ['src/a.ts', 'src/b.ts'], arka_plan: [] }));
  const durumYaz = (ek) => writeFileSync(join(klasor, 'durum.json'), JSON.stringify({
    kapsam: 'tam', parcalar: [], isler: isler.map(([parca], i) => ({ no: i + 1, parca, dosya: `is-${i + 1}.md` })), adaylar: [], liste: null, ...durumEk, ...ek }));
  durumYaz({});
  return { kok, klasor, durumYaz, durum: () => JSON.parse(readFileSync(join(klasor, 'durum.json'), 'utf8')), oku: (ad) => readFileSync(join(klasor, ad), 'utf8') };
}

test('adaylariAyir: başlık temizlenir; alanı olmayan blok atlanır; başlıksız aday eksik sayılır', () => {
  const r = adaylariAyir(IS(ADAY('aday-2: Bir', 'src/a.ts:3'), '### Not\nalan yok\n'), 'Adaylar', 'is-1');
  assert.deepEqual(r.bulunan.map((a) => [a.baslik, a.ham, a.yer]), [['Bir', 'src/a.ts:3', { dosya: 'src/a.ts', satir: 3 }]]);
  assert.deepEqual([r.atlanan, r.sorunlar], [['Not'], []]);
  assert.equal(adaylariAyir(IS(ADAY('Bir', 'src/a.ts:3').replace('### Bir', 'Bir')), 'Adaylar', 'is-1').sorunlar.length, 1);
  assert.deepEqual(adaylariAyir(null, 'Adaylar', 'is-1'), { bulunan: [], atlanan: [], sorunlar: [] });
});

test('alintiSatiri: bildirilen satıra en yakın eşleşme; boşluk farkı önemsiz; kısa ya da bulunmayan alıntı null', () => {
  const m = 'db.query(q);\na();\nb();\n  db.query( q );\ndb.query(q);\n';
  assert.equal(alintiSatiri(m, 1, 'db.query(q);'), 1);
  assert.equal(alintiSatiri(m, 4, '`db.query(q);`'), 5);
  assert.equal(alintiSatiri(m, 4, 'db.query(  q  );'), 4);
  assert.deepEqual([alintiSatiri(m, 1, '}'), alintiSatiri(m, 1, 'yok boyle satir'), alintiSatiri(m, 1, null)], [null, null, null]);
});

test('birlestir: yüksek önem ve güven kalır, yeni CWE eklenir, öteki iddia tek satırla kalır', () => {
  const yeni = (ek) => ({ baslik: 'İki', metin: ADAY('İki', 'src/a.ts:3', ek) });
  const m = birlestir(ADAY('Bir', 'src/a.ts:3', { onem: 'önemli', guven: 'yüksek' }), yeni({ onem: 'kritik', guven: 'düşük', cwe: 'CWE-862' }));
  assert.match(m, /- \*\*Önem\*\*: kritik\n- \*\*Güven\*\*: yüksek\n/);
  assert.match(m, /- \*\*Kaynak \(kimlikler\)\*\*: CWE-89 · A05:2025 · CWE-862\n/);
  assert.match(m, /- \*\*Ayrıca bildirilen\*\*: İki \(CWE-862\): İki etkisi\n$/);
  assert.match(birlestir(ADAY('Bir', 'x:1', { onem: 'ciddi' }), yeni({ onem: 'küçük' })), /- \*\*Önem\*\*: ciddi\n/);
});

test('topla: numaralar, aynı satırı tek aday yapar, kimin bulduğunu ve sırayı yazar; ikinci çalıştırma bir şey eklemez', (t) => {
  const d = kur(t, { isler: [
    ['p1', IS(ADAY('Küçük', 'src/a.ts:20', { onem: 'küçük' }), ADAY('Bir', 'src/a.ts:3'))],
    ['ikinci bakış', IS(ADAY('Aynı yer', 'src/a.ts:3', { onem: 'kritik', cwe: 'CWE-862' }), ADAY('Başka dosya', 'src/b.ts:3', { onem: 'ciddi' }))]] });
  const r = topla(d.klasor, d.kok);
  assert.deepEqual(r.yeni, [1, 2, 3]);
  assert.deepEqual(r.sira, [{ no: 2, onem: 'kritik', oy: 2 }, { no: 3, onem: 'ciddi', oy: 2 }, { no: 1, onem: 'küçük', oy: 1 }]);
  assert.equal(r.oy_sayisi, 5);
  const a = d.durum().adaylar;
  assert.deepEqual(a.map((x) => x.bulan), ['inceleyici', 'inceleyici, ikinci bakış', 'ikinci bakış']);
  assert.equal(a[1].bildirilen.length, 2);
  assert.match(d.oku('aday-2.md'), /^### Bir\n[^]*Ayrıca bildirilen\*\*: Aynı yer/);
  const once = [d.durum(), d.oku('aday-2.md')];
  const tekrar = topla(d.klasor, d.kok);
  assert.deepEqual([tekrar.yeni, tekrar.birlesen], [[], []]);
  assert.deepEqual([d.durum(), d.oku('aday-2.md')], once);
});

test('topla: liste sonradan eklenir; ana adayın metnine, önemine ve bulanına dokunmaz, yazdığı ayrı kayıtta durur', (t) => {
  const liste = `# L\n\n## Konu kontrolü\n\n## Yeni adaylar\n${ADAY('yeni-1: Aynı', 'src/a.ts:3', { onem: 'kritik' })}\n${ADAY('yeni-2: Yeni', 'src/b.ts:9')}`;
  const d = kur(t, { isler: [['tek', IS(ADAY('Bir', 'src/a.ts:3'))]], liste });
  topla(d.klasor, d.kok);
  const once = d.oku('aday-1.md');
  d.durumYaz({ adaylar: d.durum().adaylar, liste: { dosya: 'liste.md', durum: 'bitti' } });
  const r = topla(d.klasor, d.kok);
  assert.deepEqual([r.yeni, r.birlesen], [[2], []]);
  assert.equal(d.oku('aday-1.md'), once);
  assert.deepEqual(d.durum().adaylar.map((a) => [a.bulan, a.liste_no]), [['inceleyici', [1]], ['liste', 2]]);
  assert.equal(d.durum().adaylar[0].bildirilen.length, 1);
  assert.deepEqual(d.durum().adaylar[0].liste_bildirimleri, [{ kaynak: 'liste', konum: 'src/a.ts:3', baslik: 'Aynı', onem: 'kritik', cwe: ['CWE-89'] }]);
  const hal = d.durum();
  assert.deepEqual(topla(d.klasor, d.kok).yeni, []);
  assert.deepEqual(d.durum(), hal, 'ikinci çalıştırma bir şey eklemez');
});

test('topla: önceki rapordan taşınan adayla aynı satır birleşir', (t) => {
  const d = kur(t, { isler: [['tek', IS(ADAY('Bir', 'src/a.ts:3', { onem: 'ciddi' }))]],
    durumEk: { adaylar: [{ no: 1, bulan: 'önceki rapor', dosya: 'onceki-1.md', dogrulamalar: [] }] } });
  writeFileSync(join(d.klasor, 'onceki-1.md'), ADAY('Eski', 'src/a.ts:3'));
  const r = topla(d.klasor, d.kok);
  assert.deepEqual([r.yeni, r.birlesen, d.durum().adaylar[0].bulan], [[], [1], 'önceki rapor, inceleyici']);
  assert.match(d.oku('onceki-1.md'), /- \*\*Önem\*\*: ciddi/);
});

test('topla: satır alıntıdan, yol tek eşleşen sondan düzelir; silinen satıra ve gizli dosyaya dokunulmaz', (t) => {
  const d = kur(t, { kod: { 'gizli.pem': 'satir_9();\n' }, isler: [['tek', IS(
    ADAY('Kaymış', 'src/a.ts:12', { alinti: 'satir_9();' }), ADAY('Kısa yol', 'b.ts:5'), ADAY('Silinen', 'src/a.ts:25 (silindi)', { alinti: 'satir_9();' }),
    ADAY('Gizli', 'gizli.pem:7', { alinti: 'satir_9();' }), ADAY('Yeri yok', 'panel ayarı'))]] });
  chmodSync(join(d.kok, 'gizli.pem'), 0o000); // okunmaya kalkılırsa hata verir
  topla(d.klasor, d.kok);
  const konum = (n) => d.oku(`aday-${n}.md`).match(/Konum \(dosya:satır\)\*\*: (.+)/)[1];
  assert.deepEqual([1, 2, 3, 4, 5].map(konum), ['src/a.ts:9', 'src/b.ts:5', 'src/a.ts:25 (silindi)', 'gizli.pem:7', 'panel ayarı']);
});

test('komut satırı: JSON yazar; yanlış klasör 2, durum.json yoksa 1', (t) => {
  const d = kur(t, { isler: [['tek', IS(ADAY('Bir', 'src/a.ts:3'))]] });
  const calistir = (...a) => spawnSync('node', [BETIK, ...a], { cwd: d.kok, encoding: 'utf8' });
  const r = calistir(TUR);
  assert.deepEqual(JSON.parse(r.stdout), { yeni: [1], birlesen: [], atlanan: [], sorunlar: [], sira: [{ no: 1, onem: 'önemli', oy: 2 }], oy_sayisi: 2 }, r.stderr);
  for (const a of [[], ['src'], [TUR, TUR]]) assert.equal(calistir(...a).status, 2, a.join());
  rmSync(join(d.klasor, 'durum.json'));
  assert.equal(calistir(TUR).status, 1);
  assert.ok(existsSync(join(d.klasor, 'aday-1.md')));
});

test('topla: oyu alınmış adayın metni ikinci bildirimle değişmez', (t) => {
  const d = kur(t, { isler: [['p1', IS(ADAY('Bir', 'src/a.ts:3'))], ['ikinci bakış', IS(ADAY('Aynı', 'src/a.ts:3', { onem: 'kritik' }))]] });
  const isler = d.durum().isler;
  d.durumYaz({ isler: isler.slice(0, 1) });
  topla(d.klasor, d.kok);
  const once = d.oku('aday-1.md');
  writeFileSync(join(d.klasor, 'dogrulama-1-1.md'), 'oy');
  d.durumYaz({ isler, adaylar: d.durum().adaylar });
  assert.deepEqual(topla(d.klasor, d.kok).birlesen, [1]);
  assert.equal(d.oku('aday-1.md'), once);
  assert.equal(d.durum().adaylar[0].bulan, 'inceleyici, ikinci bakış');
});

test('topla: listenin adayını sonra bir inceleyici de yazarsa aday ana incelemenin olur, metin inceleyicinindir', (t) => {
  const liste = `# L\n\n## Yeni adaylar\n${ADAY('yeni-1: Listeden', 'src/a.ts:3', { onem: 'kritik' })}`;
  const d = kur(t, { isler: [['tek', IS(ADAY('Bir', 'src/a.ts:3', { onem: 'küçük' }))]], liste });
  const isler = d.durum().isler;
  d.durumYaz({ isler: [], liste: { dosya: 'liste.md', durum: 'bitti' } });
  topla(d.klasor, d.kok);
  assert.equal(d.durum().adaylar[0].bulan, 'liste');
  d.durumYaz({ isler, adaylar: d.durum().adaylar, liste: { dosya: 'liste.md', durum: 'bitti' } });
  assert.deepEqual(topla(d.klasor, d.kok).birlesen, [1]);
  assert.match(d.oku('aday-1.md'), /^### Bir\n[^]*Önem\*\*: küçük/);
  assert.deepEqual([d.durum().adaylar[0].bulan, d.durum().adaylar[0].liste_bildirimleri.length], ['inceleyici', 1]);
});

test('(S2) biçimi kayan adaylar okunur: iki nokta kalının içinde, kalınsız alan, ## başlık, alan adı başlıkta', () => {
  const asil = ADAY('SQL açığı', 'src/a.ts:3', { onem: 'kritik' });
  const bicimler = {
    'iki nokta içeride': asil.replace(/\*\*([^*]+)\*\*:/g, '**$1:**'),
    kalınsız: asil.replace(/\*\*/g, ''),
    'yıldızlı madde': asil.replace(/^- /gm, '* '),
    'iki kare başlık': asil.replace('###', '##'),
    'dört kare başlık': asil.replace('###', '####'),
    'kısa alan adı': asil.replace('Konum (dosya:satır)', 'Konum'),
    'değer alt satırda': asil.replace('**Konum (dosya:satır)**: ', '**Konum (dosya:satır)**:\n  '),
    'alan adı başlıkta': '### SQL açığı\n#### Önem\nkritik\n#### Konum\nsrc/a.ts:3\n#### Etki\nveri sızar\n',
    bağlantı: asil.replace(': src/a.ts:3', ': [src/a.ts:3](src/a.ts#L3)'),
  };
  for (const [ad, aday] of Object.entries(bicimler)) {
    const r = adaylariAyir(IS(aday, ADAY('İkinci', 'src/b.ts:7')), 'Adaylar', 'is-1');
    assert.deepEqual(r.bulunan.map((a) => [a.baslik, a.yer]), [['SQL açığı', { dosya: 'src/a.ts', satir: 3 }], ['İkinci', { dosya: 'src/b.ts', satir: 7 }]], ad);
    assert.match(r.bulunan[0].metin, /- \*\*Önem\*\*: kritik\n/, ad);
    assert.deepEqual(r.sorunlar, [], ad);
  }
});

test('(S2) okunamayan hiçbir şey sessiz kalmaz: alansız başlık, tablo, bölüm dışı aday, ne aday ne "Aday yok"', () => {
  const s = (govde, son = '') => adaylariAyir(`# İş\n\n## Adaylar\n${govde}\n## Gözlemler\n- yok\n${son}`, 'Adaylar', 'is-1').sorunlar;
  assert.match(s(`${ADAY('Bir', 'src/a.ts:3')}\n### Yetki yok\nsrc/b.ts:4 satırında denetim yok.\n`).join(), /Yetki yok/);
  assert.match(s('| Önem | Konum |\n|---|---|\n| kritik | src/a.ts:3 |\n').join(), /okunamadı/);
  assert.match(s('').join(), /okunamadı/);
  assert.match(s(`${ADAY('Bir', 'src/a.ts:3')}- **Önem**: ciddi\n- **Konum (dosya:satır)**: src/b.ts:9\n`).join(), /birden çok aday/);
  assert.match(s('Aday yok.\n', `\n${ADAY('Dışarıda', 'src/a.ts:3')}`).join(), /bölümü dışında/);
  for (const temiz of ['Aday yok.\n', '**Aday yok.** Bütün yollar izlendi.\n', `### Kritik\n\n${ADAY('Bir', 'src/a.ts:3').replace('###', '####')}`, `${ADAY('Bir', 'src/a.ts:3')}\n### Not\nsıra güvene göre\n`])
    assert.deepEqual(s(temiz), [], temiz);
});

test('(S8) sıra listeden gelen adayı işaretler: ikinci bakışa "zaten var" diye verilmesin; inceleyici yazarsa ana aday olur', (t) => {
  const d = kur(t, { isler: [['tek', IS(ADAY('Ana', 'src/b.ts:3'))]], durumEk: { adaylar: [{ no: 1, bulan: 'önceki rapor (liste)', dosya: 'onceki-1.md', dogrulamalar: [] }] } });
  writeFileSync(join(d.klasor, 'onceki-1.md'), ADAY('Eski liste', 'src/a.ts:3'));
  const isler = d.durum().isler;
  assert.deepEqual(topla(d.klasor, d.kok).sira, [{ no: 2, onem: 'önemli', oy: 2 }, { no: 1, onem: 'önemli', oy: 2, liste: true }]);
  writeFileSync(join(d.klasor, 'is-2.md'), IS(ADAY('İnceleyici de buldu', 'src/a.ts:3')));
  d.durumYaz({ isler: [...isler, { no: 2, parca: 'ikinci bakış', dosya: 'is-2.md' }], adaylar: d.durum().adaylar });
  topla(d.klasor, d.kok);
  assert.equal(d.durum().adaylar[0].bulan, 'ikinci bakış');
});

test('(S2) iç içe maddedeki aynı adlı alan ikinci aday sayılmaz; kod çiti içine alınmış yanıt da okunur', () => {
  const ic = ADAY('Bir', 'src/a.ts:3').replace('- **Etki**', '  - Konum: src/b.ts:9 çağırıyor\n- **Etki**');
  const r = adaylariAyir(IS(ic), 'Adaylar', 'is-1');
  assert.deepEqual([r.bulunan.length, r.bulunan[0].ham, r.sorunlar], [1, 'src/a.ts:3', []]);
  const zarf = adaylariAyir(`\`\`\`markdown\n${IS(ADAY('Bir', 'src/a.ts:3'))}\`\`\`\n`, 'Adaylar', 'is-1');
  assert.deepEqual([zarf.bulunan.length, zarf.sorunlar], [1, []]);
});

test('(k) doğrulayıcıya giden aday dosyasında Güven yoktur; değer durum.json\'da, birleşince yükseği kalır', (t) => {
  const d = kur(t, { isler: [['p1', IS(ADAY('Bir', 'src/a.ts:3', { guven: 'düşük' }))], ['p2', IS(ADAY('Aynı', 'src/a.ts:3', { guven: 'yüksek' }))]] });
  topla(d.klasor, d.kok);
  assert.ok(!d.oku('aday-1.md').includes('Güven'), d.oku('aday-1.md'));
  assert.equal(d.durum().adaylar[0].guven, 'yüksek');
});

test('(k) silinen dosyadaki aday `(silindi)` yazılmamış olsa da başka dosyaya taşınmaz', (t) => {
  const d = kur(t, { kod: { 'src/eski/b.ts': KOD }, isler: [['tek', IS(ADAY('Denetim kalktı', 'eski/b.ts:3', { alinti: 'satir_9();' }))]] });
  writeFileSync(join(d.klasor, 'dosyalar.json'), JSON.stringify({ kaynak: ['src/a.ts', 'src/eski/b.ts'], arka_plan: [], silinen: ['eski/b.ts'] }));
  topla(d.klasor, d.kok);
  assert.match(d.oku('aday-1.md'), /Konum \(dosya:satır\)\*\*: eski\/b\.ts:3 \(silindi\)\n/);
});
