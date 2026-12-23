// onceki.mjs testleri: satır izi, iz arama, konum, önceki raporu bulma ve taşınacak bulgular.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { satirIzi, izBul, konumAyir, konumuGuncelle, oncekiRaporBul, tasinacaklar } from './onceki.mjs';

const KOD = 'import db from "db";\n\nexport function bul(q) {\n  return db.query("SELECT " + q);\n}\n';

test('satirIzi: 3 satırlık pencere; boşluk farkına dayanıklı, kod değişince farklı; aralık dışı null', () => {
  const iz = satirIzi(KOD, 4);
  assert.match(iz, /^[0-9a-f]{64}$/);
  assert.equal(satirIzi(KOD.replace('  return db.query', '\treturn   db.query'), 4), iz);
  assert.notEqual(satirIzi(KOD.replace('"SELECT "', '"SELECT * "'), 4), iz);
  assert.notEqual(satirIzi(KOD.replace('export function bul(q)', 'export function bul(q, r)'), 4), iz); // komşu satır da sayılır
  assert.equal(satirIzi(KOD, 0), null);
  assert.equal(satirIzi(KOD, 99), null);
  assert.equal(satirIzi(KOD.replace(/\n/g, '\r\n'), 4), iz); // CRLF
});

test('satirIzi: pencerede sır varsa null (iz sırrın özetini taşımasın)', () => {
  const sirli = 'const a = 1;\nconst anahtar = "AKIAIOSFODNN7EXAMPLE";\nconst b = 2;\n';
  assert.equal(satirIzi(sirli, 2), null);
  assert.equal(satirIzi(sirli, 1), null); // komşu satırda da
  assert.notEqual(satirIzi(sirli + 'x\ny\nz\n', 6), null);
});

test('izBul: üstüne satır eklenince yeni satırı bulur; iki yerde varsa ikisi; yoksa boş', () => {
  const iz = satirIzi(KOD, 4);
  assert.deepEqual(izBul(KOD, iz), [4]);
  assert.deepEqual(izBul('// yeni\n// satırlar\n' + KOD, iz), [6]);
  assert.deepEqual(izBul(KOD + '\n' + KOD, iz), [4, 10]);
  assert.deepEqual(izBul(KOD.replace('"SELECT "', '"SELECT * "'), iz), []);
  assert.deepEqual(izBul(KOD, null), []);
});

test('konumAyir ve konumuGuncelle', () => {
  assert.deepEqual(konumAyir('src/a.ts:12'), { dosya: 'src/a.ts', satir: 12 });
  assert.deepEqual(konumAyir('src/ödeme formu.ts:12-15'), { dosya: 'src/ödeme formu.ts', satir: 12 });
  assert.deepEqual(konumAyir('`src/a.ts:7`, src/b.ts:3'), { dosya: 'src/a.ts', satir: 7 });
  for (const k of ['konum yok', 'src/a.ts', '/etc/passwd:1', '../a.ts:3', 'src/../a.ts:3', 'a.ts:0', ''])
    assert.equal(konumAyir(k), null, k);
  const m = '### Başlık\n- **Önem**: kritik\n- **Konum (dosya:satır)**: src/a.ts:4\n- **Etki**: x\n';
  assert.equal(konumuGuncelle(m, 'src/a.ts', 6), m.replace('src/a.ts:4', 'src/a.ts:6'));
});

const geciciDizin = (t) => {
  const d = mkdtempSync(join(tmpdir(), 'onceki-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
};
const tur = (ust, ad, { kapsam = 'tam', rapor = true, kayitlar = [], bozuk = false } = {}) => {
  mkdirSync(join(ust, ad), { recursive: true });
  writeFileSync(join(ust, ad, 'durum.json'), JSON.stringify({ kapsam, rapor: rapor ? 'rapor.md' : null }));
  if (rapor) writeFileSync(join(ust, ad, 'rapor.md'), '# Rapor\n');
  writeFileSync(join(ust, ad, 'bulgular.json'), bozuk ? '{bozuk' : JSON.stringify(kayitlar));
};

test('oncekiRaporBul: aynı kapsamın en yeni bitmiş raporu; bitmemiş, başka kapsam, bozuk, bağ atlanır; yoksa null', (t) => {
  const ust = geciciDizin(t);
  assert.equal(oncekiRaporBul(join(ust, 'yok'), 'tam'), null);
  tur(ust, '2026-12-10-0900-tam', { kayitlar: [{ no: 1 }] });
  tur(ust, '2026-12-11-0900-tam', { kayitlar: [{ no: 2 }] });
  tur(ust, '2026-12-11-0900-tam-10', { bozuk: true });
  tur(ust, '2026-12-11-0900-tam-2', { kayitlar: [{ no: 3 }] });
  tur(ust, '2026-12-12-0900-tam', { rapor: false, kayitlar: [{ no: 4 }] });
  tur(ust, '2026-12-13-0900-src', { kapsam: 'src', kayitlar: [{ no: 5 }] });
  symlinkSync(join(ust, '2026-12-10-0900-tam'), join(ust, '2026-12-14-0900-tam'));
  assert.deepEqual(oncekiRaporBul(ust, 'tam'), { ad: '2026-12-11-0900-tam-2', kayitlar: [{ no: 3 }] });
  assert.deepEqual(oncekiRaporBul(ust, 'src'), { ad: '2026-12-13-0900-src', kayitlar: [{ no: 5 }] });
  assert.equal(oncekiRaporBul(ust, 'web'), null);
});

test('tasinacaklar: yalnız izinli dosya okunur; tek eşleşme yeni satırla taşınır; değişen, iki eşleşmeli, izsiz taşınmaz', () => {
  const okunan = [];
  const dosyalar = { 'src/a.ts': '// eklendi\n' + KOD, 'src/b.ts': KOD + KOD, 'src/c.ts': KOD.replace('"SELECT "', '"SELECT * "') };
  const oku = (y) => { okunan.push(y); return dosyalar[y] ?? null; };
  const iz = satirIzi(KOD, 4);
  const kayitlar = [
    { no: 1, dosya: 'src/a.ts', satir: 4, iz },
    { no: 2, dosya: 'src/b.ts', satir: 4, iz },
    { no: 3, dosya: 'src/c.ts', satir: 4, iz },
    { no: 4, dosya: '.env', satir: 1, iz },
    { no: 5, dosya: 'src/a.ts', satir: 4, iz: null },
    { no: 6, dosya: 'src/yok.ts', satir: 4, iz },
    'bozuk',
  ];
  const t = tasinacaklar(kayitlar, oku, new Set(['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/yok.ts']));
  assert.deepEqual(t.map((x) => [x.kayit.no, x.satir]), [[1, 5]]);
  assert.ok(!okunan.includes('.env'));
});

test('oncekiRaporBul: eksik tur atlanır, taraması tam olan alınır (G3)', () => {
  const ust = mkdtempSync(join(tmpdir(), 'on-'));
  try {
    const kur = (ad, b) => {
      mkdirSync(join(ust, ad));
      writeFileSync(join(ust, ad, 'durum.json'), '{"kapsam":"tam"}');
      writeFileSync(join(ust, ad, 'rapor.md'), 'x');
      writeFileSync(join(ust, ad, 'bulgular.json'), JSON.stringify(b));
    };
    kur('2026-12-01-0900-tam', { tam: true, kayitlar: [{ no: 1 }] });
    kur('2026-12-02-0900-tam', { tam: false, kayitlar: [] });
    assert.deepEqual(oncekiRaporBul(ust, 'tam'), { ad: '2026-12-01-0900-tam', kayitlar: [{ no: 1 }] });
  } finally {
    rmSync(ust, { recursive: true, force: true });
  }
});
