// kapsam-say.mjs testleri: bölüm okuma, okunan dosyalar, okunmayan/parçasız hesabı ve komut satırı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bolumler, okunanlar, kapsamSay, turGirdileri } from './kapsam-say.mjs';

test('bolumler: düzey 2 bölümleri ### alt başlıklarıyla birlikte, kod bloğundaki ## başlık sayılmaz', () => {
  const metin = [
    '# Başlık',
    'Kapsam: tam',
    '',
    '## Adaylar',
    '### Bir',
    '- **Önem**: kritik',
    '```',
    '## kod içinde',
    '```',
    '',
    '## Kapsam',
    '### İncelenmeyen',
    '- src/a.ts: okunmadı',
    '',
  ].join('\n');
  const b = bolumler(metin);
  assert.deepEqual([...b.keys()], ['Adaylar', 'Kapsam']);
  assert.match(b.get('Adaylar'), /^### Bir\n/);
  assert.match(b.get('Adaylar'), /## kod içinde/);
  assert.equal(b.get('Kapsam'), '### İncelenmeyen\n- src/a.ts: okunmadı');
  const alt = bolumler(b.get('Kapsam'), 3);
  assert.equal(alt.get('İncelenmeyen'), '- src/a.ts: okunmadı');
  assert.equal(bolumler('düz metin').size, 0);
});

test('okunanlar: bölüm varsa yollar (ters tırnak atılır), yoksa null', () => {
  const metin = '# İş\n\n## Adaylar\nAday yok.\n\n## Okunan dosyalar\n- `src/ödeme/ödeme formu.ts`\n- src/api/a.ts\n- ./src/b.ts:10-40\n\n## Gözlemler\n- x — y\n';
  assert.deepEqual(okunanlar(metin), ['src/ödeme/ödeme formu.ts', 'src/api/a.ts', 'src/b.ts']);
  assert.equal(okunanlar('# İş\n\n## Adaylar\nAday yok.\n'), null);
  assert.deepEqual(okunanlar('## Okunan dosyalar\n- yok\n'), []);
  // NFD gelen ad NFC'ye çevrilir
  assert.deepEqual(okunanlar('## Okunan dosyalar\n- ' + 'ödeme.ts'.normalize('NFD') + '\n'), ['ödeme.ts']);
});

test('kapsamSay: parçasız dosyalar; parcalar null ise boş', () => {
  const kaynak = ['a.ts', 'b.ts', 'c.ts'];
  const r = kapsamSay({ kaynak, parcalar: [{ ad: 'p1', dosyalar: ['a.ts'] }, { ad: 'p2', dosyalar: ['c.ts'] }], ciktilar: [] });
  assert.deepEqual(r.parcasiz, ['b.ts']);
  assert.deepEqual(kapsamSay({ kaynak, parcalar: null, ciktilar: [] }).parcasiz, []);
  // dosyalar alanı olmayan parça = tüm kaynak
  assert.deepEqual(kapsamSay({ kaynak, parcalar: [{ ad: 'tek' }], ciktilar: [] }).parcasiz, []);
});

test('kapsamSay: iki ajanın birleşik okuması; okunmayan kaynak sırasıyla', () => {
  const r = kapsamSay({
    kaynak: ['a.ts', 'b.ts', 'c.ts', 'd.ts'],
    parcalar: null,
    ciktilar: [
      { ad: 'is-1', verilen: ['d.ts', 'a.ts', 'b.ts'], okunan: ['a.ts'] },
      { ad: 'liste', verilen: ['a.ts', 'b.ts', 'c.ts', 'd.ts'], okunan: ['c.ts', 'baska.ts'] },
    ],
  });
  assert.deepEqual(r.okunmayan, ['b.ts', 'd.ts']);
  assert.deepEqual(r.okuma_listesi_yok, []);
});

test('kapsamSay: okuma listesi bildirmeyen ajanın dosyaları okunmadı sayılır (Focus 4)', () => {
  const r = kapsamSay({
    kaynak: ['a.ts', 'b.ts', 'c.ts'],
    parcalar: [{ ad: 'p1', dosyalar: ['a.ts', 'b.ts'] }, { ad: 'p2', dosyalar: ['c.ts'] }],
    ciktilar: [
      { ad: 'is-1', verilen: ['a.ts', 'b.ts'], okunan: null },
      { ad: 'is-2', verilen: ['c.ts'], okunan: ['c.ts'] },
    ],
  });
  assert.deepEqual(r.okunmayan, ['a.ts', 'b.ts']);
  assert.deepEqual(r.okuma_listesi_yok, ['is-1']);
  assert.deepEqual(r.parcasiz, []);
});

// ---- komut satırı ----

const BETIK = fileURLToPath(new URL('./kapsam-say.mjs', import.meta.url));
const TUR = '.claude/guvenlik/raporlar/2026-12-16-0905-tam';

function kur(durumEk = {}, dosyalarEk = {}) {
  const kok = mkdtempSync(join(tmpdir(), 'gt-'));
  const klasor = join(kok, TUR);
  mkdirSync(klasor, { recursive: true });
  const durum = {
    tarih: '2026-12-16', saat: '0905', kapsam: 'tam', seviye: 'derin', ana_dal: null, commit: 'abc', agac_ozeti: 'ozet',
    harita: 'harita.md', baglam_kisaltildi: false,
    parcalar: [{ ad: 'api', dosyalar: ['src/api/a.ts', 'src/ödeme/ödeme formu.ts'] }, { ad: 'web', dosyalar: ['src/web/b.ts'] }],
    isler: [{ no: 1, parca: 'api', dosya: 'is-1.md', durum: 'bitti' }, { no: 2, parca: 'web', dosya: 'is-2.md', durum: 'bitti' }],
    adaylar: [], liste: { dosya: 'liste.md', durum: 'bitti' }, kapsam_notlari: [], rapor: null,
    ...durumEk,
  };
  const dosyalar = {
    kaynak: ['src/api/a.ts', 'src/ödeme/ödeme formu.ts', 'src/web/b.ts', 'src/yalniz.ts'],
    arka_plan: ['src/a.test.ts'], yeni: [], silinen: [], dusulen: { sistem: 1, gizli: 1, kapsam_disi: 0, kaynak_degil: 2 },
    ...dosyalarEk,
  };
  writeFileSync(join(klasor, 'durum.json'), JSON.stringify(durum));
  writeFileSync(join(klasor, 'dosyalar.json'), JSON.stringify(dosyalar));
  writeFileSync(join(klasor, 'is-1.md'), '# İş\n\n## Adaylar\nAday yok.\n\n## Okunan dosyalar\n- src/api/a.ts\n');
  writeFileSync(join(klasor, 'is-2.md'), '# İş\n\n## Adaylar\nAday yok.\n');
  // Listenin okuduğu dosya ana incelemenin hesabını değiştirmez: src/web/b.ts yine okunmadı sayılır.
  writeFileSync(join(klasor, 'liste.md'), '# Son liste denetimi\n\n## Okunan dosyalar\n- src/yalniz.ts\n- src/web/b.ts\n');
  return { kok, klasor };
}

const calistir = (kok, ...arg) => spawnSync('node', [BETIK, ...arg], { cwd: kok, encoding: 'utf8' });

test('komut satırı: durum.json, dosyalar.json ve iş çıktılarından hesaplar; liste sayılmaz', () => {
  const { kok } = kur();
  try {
    const r = calistir(kok, TUR);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), {
      parcasiz: ['src/yalniz.ts'],
      okunmayan: ['src/ödeme/ödeme formu.ts', 'src/web/b.ts'],
      okuma_listesi_yok: ['is-2'],
    });
    assert.equal(calistir(kok, TUR + '/').status, 0);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('komut satırı: dosyalar alanı olmayan parça tüm kaynak; liste yoksa sayılmaz; dosyası olmayan iş okuma listesi yok', () => {
  const { kok } = kur({
    parcalar: [{ ad: 'tek', tanim: '-' }],
    isler: [{ no: 1, parca: 'tek', dosya: 'is-1.md', durum: 'bitti' }, { no: 2, parca: 'tek', dosya: 'is-9.md', durum: 'bekliyor' }],
    liste: null,
  });
  try {
    const r = calistir(kok, TUR);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), {
      parcasiz: [],
      okunmayan: ['src/ödeme/ödeme formu.ts', 'src/web/b.ts', 'src/yalniz.ts'],
      okuma_listesi_yok: ['is-2'],
    });
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('komut satırı: tur klasörü dışına çıkan yol ve sembolik bağ okunmaz (okuma listesi yok sayılır)', () => {
  const { kok, klasor } = kur({
    isler: [{ no: 1, parca: 'api', dosya: 'is-1.md', durum: 'bitti' }, { no: 2, parca: 'web', dosya: '../../../../disari.md', durum: 'bitti' }],
  });
  try {
    // Dışarıdaki dosya okunsaydı is-1 ve is-2 okuma listesi vermiş olurdu.
    const disari = '## Okunan dosyalar\n- src/api/a.ts\n- src/ödeme/ödeme formu.ts\n- src/web/b.ts\n';
    writeFileSync(join(kok, 'disari.md'), disari);
    rmSync(join(klasor, 'is-1.md'));
    symlinkSync(join(kok, 'disari.md'), join(klasor, 'is-1.md'));
    const r = calistir(kok, TUR);
    assert.equal(r.status, 0, r.stderr);
    const j = JSON.parse(r.stdout);
    assert.deepEqual(j.okuma_listesi_yok, ['is-1', 'is-2']);
    assert.deepEqual(j.okunmayan, ['src/api/a.ts', 'src/ödeme/ödeme formu.ts', 'src/web/b.ts']);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('komut satırı: kullanım hatası 2, işlem hatası 1', () => {
  const { kok, klasor } = kur();
  try {
    assert.equal(calistir(kok).status, 2);
    assert.match(calistir(kok).stderr, /Kullanım/);
    for (const kotu of ['src', '../x', '/tmp', '.claude/guvenlik/raporlar', '.claude/guvenlik/raporlar/', '.claude/guvenlik/raporlar/../profil.md',
      '.claude/guvenlik/raporlar/a/b', '.claude/guvenlik/raporlar/..', join(kok, TUR)]) {
      assert.equal(calistir(kok, kotu).status, 2, kotu);
    }
    assert.equal(calistir(kok, TUR, 'fazla').status, 2);
    assert.equal(calistir(kok, '.claude/guvenlik/raporlar/olmayan').status, 1);
    rmSync(join(klasor, 'durum.json'));
    const r = calistir(kok, TUR);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /durum\.json/);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('okunanlar: mutlak yol ve sondaki açıklama eşleşmeyi bozmaz; hiç iş yoksa bütün kaynak okunmamıştır (G3)', () => {
  const m = '## Okunan dosyalar\n- /proj/src/a.ts\n- src/b.ts (tamamı)\n- src/c.ts — 1-40. satırlar\n- `src/(grup)/d.ts`\n- src/e (1).ts\n';
  assert.deepEqual(okunanlar(m, '/proj'), ['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/(grup)/d.ts', 'src/e (1).ts']);
  assert.deepEqual(kapsamSay({ kaynak: ['a', 'b'], parcalar: null, ciktilar: [] }).okunmayan, ['a', 'b']);
});

test('turGirdileri: `dal`da değişen arka plan dosyası okunmalıdır ve gruptadır; `tam`da sayılmaz', () => {
  const d = mkdtempSync(join(tmpdir(), 'ks-'));
  try {
    writeFileSync(join(d, 'dosyalar.json'), JSON.stringify({ kaynak: ['a.ts'], arka_plan: ['a.test.ts'] }));
    writeFileSync(join(d, 'is-1.md'), '## Adaylar\nAday yok.\n\n## Okunan dosyalar\n- a.ts\n');
    const hesap = (kapsam) => {
      writeFileSync(join(d, 'durum.json'), JSON.stringify({ kapsam, parcalar: [{ ad: 'g', dosyalar: ['a.ts'], arka_plan: ['a.test.ts'] }], isler: [{ no: 1, parca: 'g', dosya: 'is-1.md' }] }));
      return turGirdileri(d).kapsam;
    };
    assert.deepEqual(hesap('dal'), { parcasiz: [], okunmayan: ['a.test.ts'], okuma_listesi_yok: [] });
    assert.deepEqual(hesap('tam'), { parcasiz: [], okunmayan: [], okuma_listesi_yok: [] });
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('(S2) bolumler: bütünü kod çiti içine alınmış yanıtın bölümleri okunur; içteki çit yine korunur', () => {
  const b = bolumler('```markdown\n# İş\n\n## Okunan dosyalar\n- a.ts\n\n## Gözlemler\n- x\n```\n');
  assert.deepEqual([...b], [['Okunan dosyalar', '- a.ts'], ['Gözlemler', '- x']]);
  assert.equal(bolumler('## A\n```\n## B\n```\nson').size, 1);
});
