// oy-say.mjs testleri: doğrulayıcı oylarını sayan betik (komut çalıştırmaz, yalnız dosya okur).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { say, adayOnemiOku, adayGuveniOku, hesapla, oyOku } from './oy-say.mjs';

// Oydaki güven sayılmaz (güven adayı yazanındır); ikinci alan yalnız testleri okunur tutar.
const oy = (karar, _, onem) => ({ karar, onem });

test('küçük aday: tek oy yeter, karar ve önem aynen', () => {
  assert.deepEqual(say('küçük', [oy('DOĞRU', 'yüksek', 'küçük')], 'yüksek'), { sonuc: 'Bulgular', karar: 'DOĞRU', guven: 'yüksek', onem: 'küçük', oy: 1, dogru: 1, neden: 'tek oy' });
  assert.equal(say('küçük', [oy('DOĞRU', 'orta', 'küçük')]).sonuc, 'Bulgular');
  assert.equal(say('küçük', [oy('BELİRSİZ', 'orta', 'küçük')]).sonuc, 'Gözlemler');
});

test('kritik/önemli: iki DOĞRU geçer, üçüncü oy istenmez', () => {
  const s = say('kritik', [oy('DOĞRU', 'yüksek', 'kritik'), oy('DOĞRU', 'orta', 'kritik')], 'yüksek');
  assert.equal(s.sonuc, 'Bulgular');
  assert.equal(s.guven, 'yüksek'); // adayın güveni, oybirliği
  assert.equal(s.onem, 'kritik');
});

test('kritik/önemli: ikisi de DOĞRU değilse üçüncü oy istenmez, Gözlemler', () => {
  for (const [a, b] of [['YANLIŞ ALARM', 'YANLIŞ ALARM'], ['YANLIŞ ALARM', 'BELİRSİZ'], ['BELİRSİZ', 'BELİRSİZ']]) {
    const s = say('önemli', [oy(a, 'düşük', 'önemli'), oy(b, 'düşük', 'önemli')]);
    assert.equal(s.sonuc, 'Gözlemler', a + '/' + b);
  }
});

test('kritik/önemli: oylar ayrılırsa (bir DOĞRU) üçüncü oy gerekir', () => {
  for (const diger of ['YANLIŞ ALARM', 'BELİRSİZ'])
    assert.equal(say('kritik', [oy('DOĞRU', 'yüksek', 'kritik'), oy(diger, 'düşük', 'kritik')]).sonuc, '3. oy gerekli');
});

test('üç oyda en az iki DOĞRU geçer', () => {
  const gecer = say('kritik', [oy('DOĞRU', 'yüksek', 'kritik'), oy('YANLIŞ ALARM', 'düşük', 'kritik'), oy('DOĞRU', 'yüksek', 'kritik')], 'yüksek');
  assert.equal(gecer.sonuc, 'Bulgular');
  assert.equal(gecer.guven, 'orta'); // bir oy karşı çıktı: yüksek yazılamaz (CS gradeConfirmed)
  assert.equal(gecer.onem, 'kritik');
  assert.equal(say('kritik', [oy('DOĞRU', 'yüksek', 'kritik'), oy('YANLIŞ ALARM', 'düşük', 'kritik'), oy('BELİRSİZ', 'orta', 'kritik')]).sonuc, 'Gözlemler');
});

test('güven eşiği yok: iki DOĞRU yeter, güven yalnız yazılır (CS: karar oyla verilir)', () => {
  const s = say('önemli', [oy('DOĞRU', 'orta', 'önemli'), oy('DOĞRU', 'yüksek', 'önemli')], 'düşük');
  assert.equal(s.sonuc, 'Bulgular');
  assert.equal(s.guven, 'düşük');
  assert.equal(say('önemli', [oy('YANLIŞ ALARM', 'yüksek', 'önemli'), oy('BELİRSİZ', 'yüksek', 'önemli')]).sonuc, 'Gözlemler');
});

test('güven adayındır; itiraz yalnız yükseği indirir; oydaki güven sayılmaz; şablon satırı okunmaz (CS: gradeConfirmed)', () => {
  const uc = (g) => say('kritik', [oy('DOĞRU', '', 'kritik'), oy('YANLIŞ ALARM', '', 'kritik'), oy('DOĞRU', '', 'kritik')], g).guven;
  assert.deepEqual([uc('yüksek'), uc('orta'), uc('düşük'), uc(null)], ['orta', 'orta', 'düşük', null]);
  assert.equal(say('kritik', [oy('DOĞRU', '', 'kritik'), oy('DOĞRU', '', 'kritik')], 'yüksek').guven, 'yüksek');
  assert.equal(adayGuveniOku('- **Güven**: orta — paneldeki ayara bağlı\n'), 'orta');
  assert.equal(adayGuveniOku('- **Güven**: düşük | orta | yüksek\n'), null);
  assert.deepEqual(oyOku(DOGRULAMA('DOĞRU', 9, 'kritik')), oy('DOĞRU', '', 'kritik'));
  const aday = '- **Önem**: kritik\n- **Güven**: yüksek\n';
  const d = (k) => DOGRULAMA(k, 'düşük', 'kritik');
  assert.equal(hesapla(aday, [d('DOĞRU'), d('DOĞRU')]).sonuc.guven, 'yüksek');
  assert.equal(hesapla(aday, [d('DOĞRU'), d('YANLIŞ ALARM'), d('DOĞRU')]).sonuc.guven, 'orta');
});

test('dört önem basamağı: ciddi kritik ile önemli arasında; iki oy ister (CS: CRITICAL/HIGH/MEDIUM/LOW)', () => {
  assert.equal(adayOnemiOku('- **Önem**: ciddi\n'), 'ciddi');
  assert.equal(say('ciddi', [oy('DOĞRU', '', 'ciddi')]).sonuc, 'Gözlemler');
  assert.equal(say('ciddi', [oy('DOĞRU', '', 'kritik'), oy('DOĞRU', '', 'ciddi')]).onem, 'ciddi');
  assert.equal(say('kritik', [oy('DOĞRU', '', 'ciddi'), oy('DOĞRU', '', 'ciddi')]).onem, 'ciddi');
  assert.equal(say('kritik', [oy('DOĞRU', '', 'kritik'), oy('DOĞRU', '', 'önemli'), oy('DOĞRU', '', 'ciddi')]).onem, 'ciddi');
});

test('eksik ya da okunamayan oy Bulgular\'a girmez', () => {
  assert.equal(say('kritik', [oy('DOĞRU', 'yüksek', 'kritik')]).sonuc, 'Gözlemler');
  assert.equal(say('kritik', []).sonuc, 'Gözlemler');
  assert.equal(say('küçük', [null]).sonuc, 'Gözlemler');
  assert.equal(say('kritik', [oy('DOĞRU', 'yüksek', 'kritik'), null]).sonuc, 'Gözlemler');
  assert.equal(say(null, [oy('DOĞRU', 'yüksek', 'kritik')]).sonuc, 'Gözlemler');
  assert.equal(say('kritik', [oy('DOĞRU', 'yüksek', 'kritik'), oy('DOĞRU', 'yüksek', 'kritik'), oy('DOĞRU', 'yüksek', 'kritik'), oy('DOĞRU', 'yüksek', 'kritik')]).sonuc, 'Gözlemler');
});

const EVET4 = 'Var: EVET (src/a.ts:3) · Üründe: EVET (src/app.ts:1) · Ulaşılır: EVET (src/r.ts:9) · Kazanç: EVET (src/a.ts:4)';
const DOGRULAMA = (karar, guven, onem, dort = EVET4) => `# Doğrulama kararı
Aday: X · Konum: src/a.ts:3 · Tarih: 2026-12-15

- **Karar**: ${karar}
- **Mercek**: etki
- **Son güven**: ${guven} (aday: yüksek) — açıklama
- **Düzeltilmiş önem**: ${onem} (aday: kritik; gerekçe: tek cümle)
${dort === null ? '' : `- **Dört soru**: ${dort}\n`}`;

test('dosya okuma: aday önemi ve doğrulama alanları', () => {
  assert.equal(adayOnemiOku('### Başlık\nx\n\n- **Önem**: önemli\n- **Güven**: yüksek\n'), 'önemli');
  assert.equal(adayOnemiOku('- **Önem**: kritik | önemli | küçük\n'), null);
  assert.deepEqual(oyOku(DOGRULAMA('YANLIŞ ALARM', 'düşük', 'küçük')), oy('YANLIŞ ALARM', 'düşük', 'küçük'));
  assert.equal(oyOku(DOGRULAMA('DOĞRU | YANLIŞ ALARM | BELİRSİZ', 'yüksek', 'kritik')), null); // şablon satırı oy sayılmaz
  assert.equal(oyOku('boş'), null);
  assert.equal(oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'çok')), null);
});

const BETIK = fileURLToPath(new URL('./oy-say.mjs', import.meta.url));

test('komut satırı: JSON yazar, eksik argümanda çıkış kodu 2', () => {
  const d = mkdtempSync(join(tmpdir(), 'oy-say-'));
  try {
    writeFileSync(join(d, 'aday-1.md'), '- **Önem**: kritik\n');
    writeFileSync(join(d, 'dogrulama-1-1.md'), DOGRULAMA('DOĞRU', 'yüksek', 'kritik'));
    writeFileSync(join(d, 'dogrulama-1-2.md'), DOGRULAMA('YANLIŞ ALARM', 'düşük', 'kritik'));
    const r = spawnSync('node', [BETIK, join(d, 'aday-1.md'), join(d, 'dogrulama-1-1.md'), join(d, 'dogrulama-1-2.md')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).sonuc, '3. oy gerekli');
    const yok = spawnSync('node', [BETIK, join(d, 'aday-1.md'), join(d, 'olmayan.md')], { encoding: 'utf8' });
    assert.equal(yok.status, 0, yok.stderr);
    assert.equal(JSON.parse(yok.stdout).sonuc, 'Gözlemler');
    assert.equal(spawnSync('node', [BETIK, join(d, 'aday-1.md')], { encoding: 'utf8' }).status, 2);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test('önem tavanı: panel önemi adayın öneminden yüksek olamaz, düşürebilir (CS flooredSeverity)', () => {
  assert.equal(say('küçük', [oy('DOĞRU', 'yüksek', 'kritik')]).onem, 'küçük');
  assert.equal(say('önemli', [oy('DOĞRU', 'yüksek', 'kritik'), oy('DOĞRU', 'yüksek', 'kritik')]).onem, 'önemli');
  assert.equal(say('kritik', [oy('DOĞRU', 'yüksek', 'önemli'), oy('DOĞRU', 'yüksek', 'önemli')]).onem, 'önemli');
  assert.equal(say('kritik', [oy('DOĞRU', 'yüksek', 'kritik'), oy('DOĞRU', 'yüksek', 'kritik')]).onem, 'kritik');
});

test('oy kaydı: çıktıda oy ve DOĞRU sayısı', () => {
  const s = say('kritik', [oy('DOĞRU', 'yüksek', 'kritik'), oy('YANLIŞ ALARM', 'düşük', 'kritik'), oy('DOĞRU', 'orta', 'kritik')]);
  assert.equal(s.oy, 3);
  assert.equal(s.dogru, 2);
  const g = say('önemli', [oy('YANLIŞ ALARM', 'düşük', 'önemli'), oy('BELİRSİZ', 'düşük', 'önemli')]);
  assert.equal(g.oy, 2);
  assert.equal(g.dogru, 0);
});

test('dört soru: DOĞRU oyda biri HAYIR ise oy YANLIŞ ALARM; satır yok, soru eksik ya da şablonsa oy okunamadı (yeniden sorulur)', () => {
  assert.deepEqual(oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'kritik')), oy('DOĞRU', 'yüksek', 'kritik'));
  const hayir = oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'kritik', EVET4.replace('Kazanç: EVET', 'Kazanç: HAYIR')));
  assert.equal(hayir.karar, 'YANLIŞ ALARM');
  assert.equal(hayir.cevrildi, 'dört soru');
  assert.equal(oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'kritik', null)), null);
  assert.equal(oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'kritik', 'Var: EVET (a:1) · Üründe: EVET (a:1) · Ulaşılır: EVET (a:1)')), null);
  assert.equal(oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'kritik', 'Var: EVET|HAYIR (dosya:satır) · Üründe: EVET|HAYIR (dosya:satır) · Ulaşılır: EVET|HAYIR (dosya:satır) · Kazanç: EVET|HAYIR (dosya:satır)')), null);
  // YANLIŞ ALARM ve BELİRSİZ oylar dört soru satırı olmadan da okunur
  assert.deepEqual(oyOku(`${DOGRULAMA('BELİRSİZ', 'orta', 'önemli', null)}- **Açılamayan dosya**: config/prod.env\n`), oy('BELİRSİZ', 'orta', 'önemli'));
});

test('komut satırı: okunamayan aday ya da doğrulama dosyası nedende adıyla yazılır (Y6)', () => {
  const d = mkdtempSync(join(tmpdir(), 'oy-'));
  try {
    writeFileSync(join(d, 'aday-1.md'), '- **Önem**: kritik\n');
    writeFileSync(join(d, 'dogrulama-1-1.md'), DOGRULAMA('DOĞRU', 'yüksek', 'kritik'));
    const r = spawnSync('node', [BETIK, join(d, 'aday-1.md'), join(d, 'dogrulama-1-1.md'), join(d, 'dogrulama-1-2.md')], { encoding: 'utf8' });
    const c = JSON.parse(r.stdout);
    assert.equal(c.sonuc, 'Gözlemler');
    assert.ok(c.neden.includes('dogrulama-1-2.md'), c.neden);
    const r2 = spawnSync('node', [BETIK, join(d, 'yok.md'), join(d, 'dogrulama-1-1.md')], { encoding: 'utf8' });
    assert.ok(JSON.parse(r2.stdout).neden.includes('yok.md'), r2.stdout);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test('ÖNCEDEN VAR: DOĞRU sayılmaz; çoğunluksa neden "önceden var olan" (K1)', () => {
  const pv = oy('ÖNCEDEN VAR', 'yüksek', 'kritik');
  const d = oy('DOĞRU', 'yüksek', 'kritik');
  const iki = say('kritik', [pv, pv]);
  assert.equal(iki.sonuc, 'Gözlemler');
  assert.match(iki.neden, /^önceden var olan/);
  assert.equal(say('kritik', [d, pv]).sonuc, '3. oy gerekli');
  assert.equal(say('kritik', [d, pv, d]).sonuc, 'Bulgular');
  assert.match(say('kritik', [d, pv, pv]).neden, /^önceden var olan/);
  assert.match(say('küçük', [oy('ÖNCEDEN VAR', 'orta', 'küçük')]).neden, /^önceden var olan/);
  assert.equal(say('kritik', [pv, oy('YANLIŞ ALARM', 'düşük', 'kritik')]).sonuc, '3. oy gerekli'); // üçüncü oy "önceden var" ile "elendi"yi ayırır
});

test('ÖNCEDEN VAR: dört sorudan biri HAYIR ise YANLIŞ ALARM; dal dışındaki turda DOĞRU sayılır (K1)', () => {
  assert.equal(oyOku(DOGRULAMA('ÖNCEDEN VAR', 'yüksek', 'kritik')).karar, 'ÖNCEDEN VAR');
  assert.equal(oyOku(DOGRULAMA('ÖNCEDEN VAR', 'yüksek', 'kritik', EVET4.replace('Var: EVET', 'Var: HAYIR'))).karar, 'YANLIŞ ALARM');
  const d = mkdtempSync(join(tmpdir(), 'oy-say-'));
  try {
    writeFileSync(join(d, 'aday-1.md'), '- **Önem**: küçük\n');
    writeFileSync(join(d, 'dogrulama-1-1.md'), DOGRULAMA('ÖNCEDEN VAR', 'yüksek', 'küçük'));
    const sonuc = (kapsam) => {
      writeFileSync(join(d, 'durum.json'), JSON.stringify({ kapsam }));
      return JSON.parse(spawnSync('node', [BETIK, join(d, 'aday-1.md'), join(d, 'dogrulama-1-1.md')], { encoding: 'utf8' }).stdout).sonuc;
    };
    assert.equal(sonuc('dal'), 'Gözlemler');
    assert.equal(sonuc('tam'), 'Bulgular');
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test('önemde ayrışma: üçüncü oy sorulur, ortanca alınır; tavan yüzünden sonuç değişmeyecekse sorulmaz (G5)', () => {
  const d = (onem) => oy('DOĞRU', 'yüksek', onem);
  assert.equal(say('kritik', [d('kritik'), d('küçük')]).sonuc, '3. oy gerekli');
  assert.equal(say('kritik', [d('kritik'), d('küçük'), d('önemli')]).onem, 'önemli');
  assert.equal(say('kritik', [d('kritik'), d('küçük'), d('kritik')]).onem, 'kritik');
  assert.equal(say('kritik', [d('kritik'), d('küçük'), oy('YANLIŞ ALARM', 'düşük', 'küçük')]).onem, 'kritik'); // iki kişide yükseği
  assert.deepEqual([say('önemli', [d('kritik'), d('önemli')]).sonuc, say('önemli', [d('kritik'), d('önemli')]).onem], ['Bulgular', 'önemli']);
});

test('biçime hoşgörü: kalın soru adı, açıklamalı karar, alt madde hâlinde dört soru okunur (G2)', () => {
  const kalin = EVET4.replace(/(Var|Üründe|Ulaşılır|Kazanç):/g, '**$1**:');
  assert.equal(oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'kritik', kalin)).karar, 'DOĞRU');
  assert.equal(oyOku(DOGRULAMA('**DOĞRU** (koddan izlendi)', '**yüksek**', '`kritik`')).karar, 'DOĞRU');
  assert.equal(oyOku(DOGRULAMA('Doğru', 'Yüksek', 'Kritik')).onem, 'kritik');
  assert.equal(oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'kritik', `\n  - ${EVET4.replaceAll(' · ', '\n  - ')}`)).karar, 'DOĞRU');
  assert.equal(oyOku(DOGRULAMA('YANLIŞ ALARM', 'çok düşük', '?')).karar, 'YANLIŞ ALARM'); // ret oyunda güven/önem gerekmez
});

test('belirsiz karar okunmuş sayılmaz: "DOĞRU değil", iki karar sözcüğü, eksik soru (G2)', () => {
  for (const k of ['DOĞRU değil', 'DOĞRU (ama YANLIŞ ALARM olabilir)', 'DOĞRUDAN', 'DOĞRU | YANLIŞ ALARM'])
    assert.equal(oyOku(DOGRULAMA(k, 'yüksek', 'kritik')), null, k);
  assert.equal(oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'kritik', 'Var: EVET (a:1) · Üründe: EVET (a:1)')), null);
  assert.equal(oyOku(DOGRULAMA('DOĞRU', 'yüksek', 'kritik', EVET4.replace('Kazanç: EVET', 'Kazanç: HAYIR'))).karar, 'YANLIŞ ALARM');
});

test('BELİRSİZ oylar elenmiş sayılmaz: "karar verilemedi" (G9)', () => {
  const b = oy('BELİRSİZ', 'orta', 'kritik');
  assert.match(say('kritik', [b, b]).neden, /^karar verilemedi/);
  assert.equal(say('kritik', [oy('DOĞRU', 'yüksek', 'kritik'), b, oy('YANLIŞ ALARM', 'düşük', 'kritik')]).karar, 'karar verilemedi');
  assert.equal(say('kritik', [b, oy('YANLIŞ ALARM', 'düşük', 'kritik')]).karar, 'geçmedi');
  assert.equal(say('küçük', [b]).karar, 'karar verilemedi');
  // Kararı engelleyen açılamayan dosya: tarama tamamlanmış sayılmaz (CS: COULD_NOT_READ). Sonucu değiştirmiyorsa sayılmaz.
  assert.equal(say('kritik', [b, b]).eksik, true);
  assert.equal(say('küçük', [b]).eksik, true);
  assert.equal(say('kritik', [b, oy('YANLIŞ ALARM', 'düşük', 'kritik')]).eksik, undefined);
  assert.equal(say('kritik', []).eksik, true);
});

test('komut satırı: okunamayan oy dosyası yeniden_sor alanında (G2)', () => {
  const d = mkdtempSync(join(tmpdir(), 'oy-say-'));
  try {
    writeFileSync(join(d, 'aday-1.md'), '- **Önem**: kritik\n');
    writeFileSync(join(d, 'dogrulama-1-1.md'), DOGRULAMA('DOĞRU', 'yüksek', 'kritik'));
    writeFileSync(join(d, 'dogrulama-1-2.md'), 'yarım kaldı');
    const c = JSON.parse(spawnSync('node', [BETIK, join(d, 'aday-1.md'), join(d, 'dogrulama-1-1.md'), join(d, 'dogrulama-1-2.md')], { encoding: 'utf8' }).stdout);
    assert.deepEqual(c.yeniden_sor, [join(d, 'dogrulama-1-2.md')]);
    assert.equal(c.eksik, true);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test('(k) BELİRSİZ yalnız açılamayan dosyanın yolu yazılıysa geçerlidir; yoksa YANLIŞ ALARM sayılır (CS: turnedAway)', () => {
  const b = (ek) => oyOku(`- **Karar**: BELİRSİZ\n- **Düzeltilmiş önem**: ciddi\n${ek}`);
  assert.equal(b('- **Açılamayan dosya**: config/prod.env\n').karar, 'BELİRSİZ');
  assert.equal(b('- **Gerekçe**: `sirlar/anahtar.ts` okunamadı, izin yok.\n').karar, 'BELİRSİZ');
  for (const ek of ['', '- **Açılamayan dosya**: yok\n- **Gerekçe**: emin olamadım, çalışırken değişebilir.\n']) assert.deepEqual([b(ek).karar, b(ek).cevrildi], ['YANLIŞ ALARM', 'dosya adı yok'], ek);
});
