// baslat.mjs testleri: geçici git deposunda tur başlangıcı (dosya listesi, saatli klasör, durum.json) ve `denetle`.
// Her test kendi geçici deposunu kurar ve sonunda siler; gerçek repoya dosya yazılmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, chmodSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { turAdi, agacOzeti, turKlasoruAc, turBicimi, degisiklikGruplari } from './baslat.mjs';
import { satirIzi } from './onceki.mjs';

const BETIK = fileURLToPath(new URL('./baslat.mjs', import.meta.url));
const PROFIL = '# Profil\n\n## Gizli dosyalar\n- `sirlar/` — üretim anahtarları\n\n## Kapsam dışı\n- `ornekler/` — bilerek açıklı\n';
const RAPORLAR = '.claude/guvenlik/raporlar';

const git = (kok, ...a) => execFileSync('git', a, { cwd: kok, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const yaz = (kok, yol, icerik = 'x\n') => {
  mkdirSync(dirname(join(kok, yol)), { recursive: true });
  writeFileSync(join(kok, yol), icerik);
};
const commit = (kok, mesaj = 'c') => { git(kok, 'add', '-A'); git(kok, 'commit', '-q', '-m', mesaj); };
const geciciDizin = (t) => {
  const d = mkdtempSync(join(tmpdir(), 'gt-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
};

function depo(t, { dal = 'main', profil = true } = {}) {
  const kok = geciciDizin(t);
  git(kok, 'init', '-q', '-b', dal);
  git(kok, 'config', 'user.email', 't@t');
  git(kok, 'config', 'user.name', 't');
  git(kok, 'config', 'commit.gpgsign', 'false');
  if (profil) yaz(kok, '.claude/guvenlik/profil.md', PROFIL);
  return kok;
}

function calistir(kok, ...arglar) {
  const r = spawnSync(process.execPath, [BETIK, ...arglar], { cwd: kok, encoding: 'utf8' });
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* JSON değil */ }
  return { kod: r.status, stdout: r.stdout, stderr: r.stderr, json };
}
const oku = (kok, klasor, ad) => JSON.parse(readFileSync(join(kok, klasor, ad), 'utf8'));

test('turAdi: tarih-saat-kapsam; Türkçe harf düzleşir, / ve diğer karakterler -', () => {
  const t = new Date(2026, 11, 16, 9, 5);
  assert.equal(turAdi(t, 'src/ödeme'), '2026-12-16-0905-src-odeme');
  assert.equal(turAdi(t, 'tam'), '2026-12-16-0905-tam');
  assert.equal(turAdi(t, 'dal'), '2026-12-16-0905-dal');
  assert.equal(turAdi(t, 'Çğış/ÖŞÜ İz'), '2026-12-16-0905-Cgis-OSU-Iz');
  assert.equal(turAdi(t, '--a//b..c__d--'), '2026-12-16-0905-a-b-c-d');
  assert.equal(turAdi(t, 'src/ödeme'), '2026-12-16-0905-src-odeme'); // NFD girdi
  assert.equal(turAdi(new Date(2026, 0, 2, 23, 59), 'tam'), '2026-01-02-2359-tam');
});

test('turKlasoruAc: ad varsa -2, -3 eklenir; eski klasöre dokunulmaz', (t) => {
  const d = geciciDizin(t);
  assert.equal(turKlasoruAc(d, 'x'), 'x');
  writeFileSync(join(d, 'x', 'durum.json'), '{"eski":true}');
  assert.equal(turKlasoruAc(d, 'x'), 'x-2');
  assert.equal(turKlasoruAc(d, 'x'), 'x-3');
  assert.equal(readFileSync(join(d, 'x', 'durum.json'), 'utf8'), '{"eski":true}');
  assert.deepEqual(readdirSync(join(d, 'x-3')), []);
});

test('tam: Türkçe ve boşluklu ad aynen; izlenmeyen .env listede ve çıktıda yok, içeriği okunmaz (Focus 2, 3)', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/ödeme/ödeme formu.ts');
  yaz(kok, 'src/a.ts');
  yaz(kok, 'src/a.test.ts');
  yaz(kok, 'logo.png');
  yaz(kok, 'ornekler/acik.ts');
  yaz(kok, 'sirlar/anahtar.ts');
  commit(kok);
  yaz(kok, 'src/yeni dosya ğ.ts');
  yaz(kok, '.env', 'GIZLI_DEGER=cok-gizli-123\n');
  chmodSync(join(kok, '.env'), 0o000); // okunmaya kalkılırsa betik hata verir

  const r = calistir(kok, 'tam', 'hafif');
  assert.equal(r.kod, 0, r.stderr);
  assert.match(r.json.klasor, /^\.claude\/guvenlik\/raporlar\/\d{4}-\d{2}-\d{2}-\d{4}-tam$/);
  const d = oku(kok, r.json.klasor, 'dosyalar.json');
  assert.deepEqual(Object.keys(d), ['kaynak', 'arka_plan', 'yeni', 'silinen', 'ada_gore_klasorler', 'silinen_kaynak', 'dusulen', 'paket_klasorleri', 'kapsam_disi_maddeleri', 'gecmis_duzeltmeler', 'kayitli_gizli']);
  assert.deepEqual(d.kapsam_disi_maddeleri, ['`ornekler/` — bilerek açıklı']); // gizli dosya maddeleri yazılmaz
  assert.deepEqual(d.kaynak, ['src/a.ts', 'src/ödeme/ödeme formu.ts', 'src/yeni dosya ğ.ts']);
  assert.deepEqual(d.arka_plan, ['src/a.test.ts']);
  assert.deepEqual(d.yeni, ['src/yeni dosya ğ.ts']);
  assert.deepEqual(d.silinen, []);
  assert.deepEqual(d.dusulen, { sistem: 1, gizli: 2, kapsam_disi: 1, kaynak_degil: 1 });
  assert.deepEqual(r.json, { klasor: r.json.klasor, kaynak_sayi: 3, arka_plan_sayi: 1, yeni_sayi: 1, silinen_sayi: 0, silinen_kaynak_sayi: 0, dusulen: d.dusulen, onceki_sayi: 0,
    ana_dal: null, bicim: 'tek', parca_sayi: 1, kayitli_gizli_sayi: 1 });

  const turDosyalari = readdirSync(join(kok, r.json.klasor)).sort();
  assert.deepEqual(turDosyalari, ['.gitignore', 'dosyalar.json', 'durum.json']);
  for (const metin of [r.stdout, r.stderr, ...turDosyalari.map((f) => readFileSync(join(kok, r.json.klasor, f), 'utf8'))]) {
    assert.ok(!metin.includes('.env'), 'gizli dosya adı çıktıda');
    assert.ok(!metin.includes('cok-gizli'), 'gizli içerik çıktıda');
    if (!metin.includes('"kayitli_gizli"')) assert.ok(!metin.includes('sirlar'), 'profil gizli yolu çıktıda');
  }
  assert.deepEqual(d.kayitli_gizli, ['sirlar/anahtar.ts']); // git'e kayıtlı gizli dosya: yalnız uyarı listesinde, açılmadan
  assert.equal(readFileSync(join(kok, r.json.klasor, '.gitignore'), 'utf8'), '*\n');
});

test('tam: durum.json iskeleti', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  const r = calistir(kok, 'tam', 'derin');
  assert.equal(r.kod, 0, r.stderr);
  const s = oku(kok, r.json.klasor, 'durum.json');
  assert.deepEqual(Object.keys(s), ['tarih', 'saat', 'kapsam', 'seviye', 'bicim', 'ana_dal', 'dal_klasoru', 'commit', 'kaydedilmemis', 'agac_ozeti', 'harita', 'baglam_kisaltildi',
    'parcalar', 'isler', 'onceki', 'adaylar', 'liste', 'kok_nedenler', 'kapsam_notlari', 'rapor']);
  assert.match(s.tarih, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(s.saat, /^\d{2}:\d{2}$/);
  assert.ok(r.json.klasor.endsWith(`${s.tarih}-${s.saat.replace(':', '')}-tam`));
  assert.equal(s.kapsam, 'tam');
  assert.equal(s.seviye, 'derin');
  assert.equal(s.ana_dal, null);
  assert.equal(s.commit, git(kok, 'rev-parse', 'HEAD').trim());
  assert.match(s.agac_ozeti, /^[0-9a-f]{64}$/);
  assert.deepEqual({ ...s, tarih: 0, saat: 0, commit: 0, agac_ozeti: 0 }, {
    tarih: 0, saat: 0, kapsam: 'tam', seviye: 'derin', bicim: 'harita', ana_dal: null, dal_klasoru: null, commit: 0, kaydedilmemis: false, agac_ozeti: 0, harita: null, baglam_kisaltildi: false,
    parcalar: [], isler: [], onceki: null, adaylar: [], liste: null, kok_nedenler: null, kapsam_notlari: [], rapor: null,
  });
});

test('tam: .gitignore (*) her tur klasörüne yazılır, raporlar/ klasörüne yazılmaz (CS gibi: rapor klasörünün kendi .gitignore\'u)', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  const r1 = calistir(kok, 'tam', 'hafif');
  assert.equal(r1.kod, 0, r1.stderr);
  rmSync(join(kok, r1.json.klasor, '.gitignore')); // kullanıcı bu raporu depoda tutmak istiyor
  const r2 = calistir(kok, 'tam', 'hafif');
  assert.equal(r2.kod, 0, r2.stderr);
  assert.equal(existsSync(join(kok, r1.json.klasor, '.gitignore')), false); // silinen geri yazılmaz
  assert.equal(readFileSync(join(kok, r2.json.klasor, '.gitignore'), 'utf8'), '*\n');
  assert.equal(existsSync(join(kok, RAPORLAR, '.gitignore')), false);
  assert.deepEqual(git(kok, 'status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean).sort(),
    [`?? ${r1.json.klasor}/dosyalar.json`, `?? ${r1.json.klasor}/durum.json`]);
});

test('tam: paket_klasorleri = kök dışındaki package.json klasörleri (arka plan, kapsam dışı, gizli hariç; M12)', (t) => {
  const kok = depo(t);
  for (const y of ['package.json', 'web/package.json', 'paketler/ödeme/package.json', 'test/fixtures/package.json', 'ornekler/package.json',
    'sirlar/package.json', 'web/src/a.ts'])
    yaz(kok, y, '{}\n');
  commit(kok);
  yaz(kok, 'yeni-paket/package.json', '{}\n');
  const r = calistir(kok, 'tam', 'hafif');
  assert.equal(r.kod, 0, r.stderr);
  assert.deepEqual(oku(kok, r.json.klasor, 'dosyalar.json').paket_klasorleri, ['paketler/ödeme', 'web', 'yeni-paket']);
  const w = calistir(kok, 'web', 'hafif');
  assert.deepEqual(oku(kok, w.json.klasor, 'dosyalar.json').paket_klasorleri, ['web']); // klasör turunda da kök dışı
});

test('tam: çalışma ağacında silinen izlenen dosya kaynakta değil, silinen listesinde', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  yaz(kok, 'b.ts');
  yaz(kok, 'sirlar/eski.ts');
  commit(kok);
  rmSync(join(kok, 'b.ts'));
  rmSync(join(kok, 'sirlar/eski.ts'));
  const r = calistir(kok, 'tam', 'hafif');
  assert.equal(r.kod, 0, r.stderr);
  const d = oku(kok, r.json.klasor, 'dosyalar.json');
  assert.deepEqual(d.kaynak, ['a.ts']);
  assert.deepEqual(d.silinen, ['b.ts']); // gizli silinen adı yazılmaz
  assert.equal(r.json.silinen_sayi, 1);
});

test('aynı kapsamla iki çağrı iki ayrı klasör açar, eskisine dokunmaz (Focus 1)', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  const r1 = calistir(kok, 'tam', 'hafif');
  const r2 = calistir(kok, 'tam', 'derin');
  assert.equal(r1.kod, 0, r1.stderr);
  assert.equal(r2.kod, 0, r2.stderr);
  assert.notEqual(r1.json.klasor, r2.json.klasor);
  if (r2.json.klasor.startsWith(r1.json.klasor)) assert.equal(r2.json.klasor, `${r1.json.klasor}-2`); // aynı dakika
  assert.equal(oku(kok, r1.json.klasor, 'durum.json').seviye, 'hafif');
  assert.equal(oku(kok, r2.json.klasor, 'durum.json').seviye, 'derin');
});

test('klasör: yalnız o klasör, izlenmeyenler dahil; tur adı Türkçe düzleşir', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/ödeme/ödeme formu.ts');
  yaz(kok, 'src/ödemeler/x.ts');
  yaz(kok, 'src/diger.ts');
  commit(kok);
  yaz(kok, 'src/ödeme/yeni.ts');
  yaz(kok, 'src/diger-yeni.ts');
  for (const arg of ['src/ödeme', 'src/ödeme/', './src/ödeme']) {
    const r = calistir(kok, arg, 'hafif');
    assert.equal(r.kod, 0, r.stderr);
    assert.match(r.json.klasor, /-src-odeme(-\d+)?$/);
    const d = oku(kok, r.json.klasor, 'dosyalar.json');
    assert.deepEqual(d.kaynak, ['src/ödeme/ödeme formu.ts', 'src/ödeme/yeni.ts'], arg);
    assert.deepEqual(d.yeni, ['src/ödeme/yeni.ts']);
    assert.equal(oku(kok, r.json.klasor, 'durum.json').kapsam, 'src/ödeme');
  }
});

test('klasör: glob karakterli klasör adı desen değil, aynen aranır', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/a*b/k.ts');
  yaz(kok, 'src/axb/k.ts');
  yaz(kok, 'src/ab'); // git glob'u `src/a*b` bunu da alırdı
  commit(kok);
  const r = calistir(kok, 'src/a*b', 'hafif');
  assert.equal(r.kod, 0, r.stderr);
  assert.deepEqual(oku(kok, r.json.klasor, 'dosyalar.json').kaynak, ['src/a*b/k.ts']);
});

test('dal: commit sonrası değişiklik, kaydedilmemiş değişiklik ve izlenmeyen dosya; silinen ayrı', (t) => {
  const kok = depo(t);
  for (const f of ['a.ts', 'b.ts', 'd.ts', 'e.ts', 'sirlar/eski.ts']) yaz(kok, f);
  commit(kok, 'ilk');
  git(kok, 'checkout', '-q', '-b', 'ozellik');
  yaz(kok, 'a.ts', 'degisti\n');
  git(kok, 'rm', '-q', 'b.ts', 'sirlar/eski.ts');
  commit(kok, 'ikinci');
  yaz(kok, 'd.ts', 'kaydedilmemis\n');
  yaz(kok, 'c.ts');

  const r = calistir(kok, 'dal', 'hafif');
  assert.equal(r.kod, 0, r.stderr);
  assert.match(r.json.klasor, /-dal$/);
  const d = oku(kok, r.json.klasor, 'dosyalar.json');
  assert.deepEqual(d.kaynak, ['a.ts', 'd.ts', 'c.ts']);
  assert.deepEqual(d.yeni, ['c.ts']);
  assert.deepEqual(d.silinen, ['b.ts']);
  assert.equal(r.json.silinen_sayi, 1);
  const s = oku(kok, r.json.klasor, 'durum.json');
  assert.equal(s.kapsam, 'dal');
  assert.equal(s.ana_dal, 'main');
});

test('dal: ana dal origin/HEAD\'den bulunur; argümanla verilebilir', (t) => {
  const kok = depo(t, { dal: 'gelistirme' });
  yaz(kok, 'a.ts');
  commit(kok);
  const ilk = git(kok, 'rev-parse', 'HEAD').trim();
  git(kok, 'update-ref', 'refs/remotes/origin/ana', ilk);
  git(kok, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/ana');
  yaz(kok, 'b.ts');
  commit(kok);
  const r = calistir(kok, 'dal', 'hafif');
  assert.equal(r.kod, 0, r.stderr);
  assert.equal(oku(kok, r.json.klasor, 'durum.json').ana_dal, 'origin/ana');
  assert.deepEqual(oku(kok, r.json.klasor, 'dosyalar.json').kaynak, ['b.ts']);

  // Dalın izlediği uzak dal (kendi itilmiş kopyası değil) önce gelir; kendi kopyasıysa atlanır (CS: change_base.py sırası).
  git(kok, 'remote', 'add', 'origin', 'https://ornek.invalid/x.git');
  git(kok, 'update-ref', 'refs/remotes/origin/develop', ilk);
  git(kok, 'config', 'branch.gelistirme.remote', 'origin');
  git(kok, 'config', 'branch.gelistirme.merge', 'refs/heads/develop');
  git(kok, 'config', 'push.default', 'current');
  const ust = calistir(kok, 'dal', 'hafif');
  assert.deepEqual([ust.kod, ust.json?.ana_dal], [0, 'origin/develop'], ust.stderr);
  git(kok, 'update-ref', 'refs/remotes/origin/gelistirme', git(kok, 'rev-parse', 'HEAD').trim());
  git(kok, 'config', 'branch.gelistirme.merge', 'refs/heads/gelistirme');
  assert.equal(calistir(kok, 'dal', 'hafif').json.ana_dal, 'origin/ana');

  git(kok, 'branch', 'eski', ilk);
  const r2 = calistir(kok, 'dal', 'derin', 'eski');
  assert.equal(r2.kod, 0, r2.stderr);
  assert.equal(oku(kok, r2.json.klasor, 'durum.json').ana_dal, 'eski');
});

test('dal: ana dal bulunamazsa çıkış 3, hiçbir şey yazılmaz; geçersiz ana dal biçimi çıkış 2', (t) => {
  const kok = depo(t, { dal: 'gelistirme' });
  yaz(kok, 'a.ts');
  commit(kok);
  const r = calistir(kok, 'dal', 'hafif');
  assert.equal(r.kod, 3);
  assert.match(r.stderr, /ana dal bulunamadı/);
  assert.equal(calistir(kok, 'dal', 'hafif', 'yok-boyle').kod, 3);
  assert.equal(existsSync(join(kok, RAPORLAR)), false);
  for (const ana of ['--output=x', '-x', 'a b', 'a;b', 'a..b', 'a:b'])
    assert.equal(calistir(kok, 'dal', 'hafif', ana).kod, 2, ana);
});

test('profil yoksa çıkış 4, hiçbir şey yazılmaz', (t) => {
  const kok = depo(t, { profil: false });
  yaz(kok, 'a.ts');
  commit(kok);
  const r = calistir(kok, 'tam', 'hafif');
  assert.equal(r.kod, 4);
  assert.match(r.stderr, /profil yok/);
  assert.equal(existsSync(join(kok, RAPORLAR)), false);
});

test('kullanım hataları çıkış 2: argüman, klasör, proje kökü', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/a.ts');
  commit(kok);
  for (const a of [[], ['tam'], ['tam', 'orta'], ['tam', 'hafif', 'main'], ['dal', 'hafif', 'main', 'fazla'], ['../x', 'hafif'],
    ['src/../src', 'hafif'], ['/tmp', 'hafif'], ['src\\a', 'hafif'], ['yok-klasor', 'hafif'], ['src/a.ts', 'hafif'], ['.', 'hafif'],
    ['./', 'hafif'], ['denetle'], ['denetle', 'x', 'y'], ['denetle', 'src'], ['denetle', `${RAPORLAR}/../../x`], ['denetle', RAPORLAR],
    ['denetle', '/tmp/x'], ['devam', 'x'], ['devam', 'hafif']])
    assert.equal(calistir(kok, ...a).kod, 2, a.join(' '));
  const altKlasor = spawnSync(process.execPath, [BETIK, 'tam', 'hafif'], { cwd: join(kok, 'src'), encoding: 'utf8' });
  assert.equal(altKlasor.status, 2);
  const depoDegil = spawnSync(process.execPath, [BETIK, 'tam', 'hafif'], { cwd: geciciDizin(t), encoding: 'utf8' });
  assert.equal(depoDegil.status, 2);
  assert.equal(existsSync(join(kok, RAPORLAR)), false);
});

test('klasör: depo içindeki sembolik bağ klasör sayılmaz', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/a.ts');
  commit(kok);
  symlinkSync(join(kok, 'src'), join(kok, 'bag'));
  assert.equal(calistir(kok, 'bag', 'hafif').kod, 2);
});

test('denetle: değişiklik yok → ayni; izlenen dosya değişince çalışma ağacı; commit sonrası commit değişti', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/a.ts', '1\n');
  commit(kok);
  yaz(kok, 'src/yeni.ts', 'y1\n');
  const r = calistir(kok, 'tam', 'hafif');
  assert.equal(r.kod, 0, r.stderr);
  const denetle = () => { const d = calistir(kok, 'denetle', r.json.klasor); assert.equal(d.kod, 0, d.stderr); return d.json; };

  assert.deepEqual(denetle(), { ayni: true, neden: null });
  writeFileSync(join(kok, r.json.klasor, 'is-1.md'), 'tur dosyası'); // raporlar altı yok sayılır
  assert.deepEqual(calistir(kok, 'denetle', `${r.json.klasor}/`).json, { ayni: true, neden: null });

  yaz(kok, 'src/yeni.ts', 'y2\n');
  assert.deepEqual(denetle(), { ayni: false, neden: 'çalışma ağacı değişti' });
  yaz(kok, 'src/yeni.ts', 'y1\n');
  assert.deepEqual(denetle(), { ayni: true, neden: null });

  yaz(kok, 'src/a.ts', '2\n');
  assert.deepEqual(denetle(), { ayni: false, neden: 'çalışma ağacı değişti' });
  commit(kok);
  assert.deepEqual(denetle(), { ayni: false, neden: 'commit değişti' });
});

test('denetle: izlenmeyen klasöre yeni dosya eklenince çalışma ağacı değişti', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  yaz(kok, 'yeni-klasor/a.ts');
  const r = calistir(kok, 'tam', 'hafif');
  assert.deepEqual(calistir(kok, 'denetle', r.json.klasor).json, { ayni: true, neden: null });
  yaz(kok, 'yeni-klasor/b.ts');
  assert.deepEqual(calistir(kok, 'denetle', r.json.klasor).json, { ayni: false, neden: 'çalışma ağacı değişti' });
});

test('denetle: tur klasörünün .gitignore\'u silinse de tur dosyaları özeti değiştirmez', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  const r = calistir(kok, 'tam', 'hafif');
  rmSync(join(kok, r.json.klasor, '.gitignore'));
  writeFileSync(join(kok, r.json.klasor, 'aday-1.md'), 'x');
  assert.deepEqual(calistir(kok, 'denetle', r.json.klasor).json, { ayni: true, neden: null });
});

test('denetle: durum.json yoksa çıkış 1', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  assert.equal(calistir(kok, 'denetle', `${RAPORLAR}/2026-12-16-0905-tam`).kod, 1);
});

test('agacOzeti: normal dosya içeriği özete girer; izlenen gizli dosyanın içeriği girmez', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts', '1\n');
  yaz(kok, 'sunucu.pem', 'A\n');
  yaz(kok, 'sirlar/k.ts', 'A\n');
  commit(kok);
  const temiz = agacOzeti(kok, []);
  assert.match(temiz, /^[0-9a-f]{64}$/);
  assert.equal(agacOzeti(kok, []), temiz);

  yaz(kok, 'sunucu.pem', 'B\n');
  const o1 = agacOzeti(kok, []);
  assert.notEqual(o1, temiz); // durum satırı değişti
  yaz(kok, 'sunucu.pem', 'C\n');
  assert.equal(agacOzeti(kok, []), o1); // gizli dosyanın içeriği okunmadı

  yaz(kok, 'sirlar/k.ts', 'B\n');
  const o2 = agacOzeti(kok, [], ['sirlar/']);
  yaz(kok, 'sirlar/k.ts', 'C\n');
  assert.equal(agacOzeti(kok, [], ['sirlar/']), o2); // profil gizli deseni de

  yaz(kok, 'a.ts', '2\n');
  const o3 = agacOzeti(kok, []);
  yaz(kok, 'a.ts', '3\n');
  assert.notEqual(agacOzeti(kok, []), o3); // normal dosyanın içeriği özette
});

test('agacOzeti: yeni dosya içeriği özete girer; yeni listesindeki gizli ad ve bağın hedefi okunmaz', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  yaz(kok, 'n.ts', '1\n');
  const y1 = agacOzeti(kok, ['n.ts']);
  yaz(kok, 'n.ts', '2\n');
  assert.notEqual(agacOzeti(kok, ['n.ts']), y1);

  yaz(kok, '.env', 'A=1\n');
  symlinkSync('.env', join(kok, 'bag.ts'));
  const g1 = agacOzeti(kok, ['n.ts']);
  assert.equal(agacOzeti(kok, ['n.ts', '.env', '../x', '/etc/hosts', '.claude/guvenlik/profil.md']), g1); // atlanır, okunmaz
  const b1 = agacOzeti(kok, ['n.ts', 'bag.ts']);
  yaz(kok, '.env', 'A=2\n');
  assert.equal(agacOzeti(kok, ['n.ts', 'bag.ts']), b1); // bağın hedefi değil, bağın kendisi
  chmodSync(join(kok, '.env'), 0o000);
  assert.equal(agacOzeti(kok, ['n.ts', '.env']), g1);
});

// --- devam: en yeni bitmemiş tur + denetle ---
const turYaz = (kok, ad, durum) => {
  mkdirSync(join(kok, RAPORLAR, ad), { recursive: true });
  writeFileSync(join(kok, RAPORLAR, ad, 'durum.json'), typeof durum === 'string' ? durum : JSON.stringify(durum));
};

test('devam: tur yoksa klasor null, çıkış 0; raporlar klasörü yoksa da', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  assert.deepEqual(calistir(kok, 'devam').json, { klasor: null, ayni: false, neden: 'bitmemiş tur yok' });
  turYaz(kok, '2026-12-16-0905-tam', { rapor: 'rapor.md' });
  turYaz(kok, '2026-12-16-0906-tam', { rapor: null }); // rapor.md yazılmış, alan güncellenmemiş: yine bitmiş sayılır
  writeFileSync(join(kok, RAPORLAR, '2026-12-16-0906-tam', 'rapor.md'), '# Rapor\n');
  writeFileSync(join(kok, RAPORLAR, '2026-12-16-0906-tam', 'bulgular.json'), '{"tam":true,"kayitlar":[]}');
  const r = calistir(kok, 'devam');
  assert.equal(r.kod, 0, r.stderr);
  assert.deepEqual(r.json, { klasor: null, ayni: false, neden: 'bitmemiş tur yok' });
});

test('devam: en yeni bitmemiş tur seçilir (ad sırası, -10 > -2); bitmiş, bozuk durum.json, bağ ve dosya atlanır', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  const eski = calistir(kok, 'tam', 'hafif');
  assert.equal(eski.kod, 0, eski.stderr);
  const ad = eski.json.klasor.slice(RAPORLAR.length + 1);
  // aynı dakikada açılmış daha yeni turlar: -2 bitmemiş, -10 bitmemiş ama durum.json bozuk, -11 bitmiş
  for (const ek of ['-2', '-10']) {
    mkdirSync(join(kok, RAPORLAR, ad + ek));
    for (const f of ['durum.json', 'dosyalar.json']) writeFileSync(join(kok, RAPORLAR, ad + ek, f), readFileSync(join(kok, eski.json.klasor, f)));
  }
  writeFileSync(join(kok, RAPORLAR, `${ad}-10`, 'durum.json'), '{bozuk');
  turYaz(kok, `${ad}-11`, { rapor: 'rapor.md' });
  turYaz(kok, '9999-12-31-2359-dosya', {}); // klasör değil dosya olacak
  rmSync(join(kok, RAPORLAR, '9999-12-31-2359-dosya'), { recursive: true });
  writeFileSync(join(kok, RAPORLAR, '9999-12-31-2359-dosya'), '{}');
  symlinkSync(join(kok, eski.json.klasor), join(kok, RAPORLAR, '9999-12-31-2359-bag'));
  const r = calistir(kok, 'devam');
  assert.equal(r.kod, 0, r.stderr);
  assert.deepEqual(r.json, { klasor: `${eski.json.klasor}-2`, ayni: true, neden: null });
});

test('devam: kod değiştiyse ayni false ve neden', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts', '1\n');
  commit(kok);
  const b = calistir(kok, 'tam', 'hafif');
  yaz(kok, 'a.ts', '2\n');
  assert.deepEqual(calistir(kok, 'devam').json, { klasor: b.json.klasor, ayni: false, neden: 'çalışma ağacı değişti' });
  commit(kok);
  assert.deepEqual(calistir(kok, 'devam').json, { klasor: b.json.klasor, ayni: false, neden: 'commit değişti' });
});

test('tam: projenin .claude/ dosyaları kaynak, bizimkiler düşülür; belgeler arka plan (N1, N2)', (t) => {
  const kok = depo(t);
  for (const y of ['src/a.ts', 'README.md', 'docs/kurulum.txt', '.claude/agents/odeme.md', '.claude/settings.json',
    '.claude/agents/guvenlik-inceleyici.md', '.claude/skills/guvenlik-turu/SKILL.md'])
    yaz(kok, y);
  commit(kok);
  const r = calistir(kok, 'tam', 'hafif');
  assert.equal(r.kod, 0, r.stderr);
  const d = oku(kok, r.json.klasor, 'dosyalar.json');
  assert.deepEqual(d.kaynak, ['.claude/agents/odeme.md', '.claude/settings.json', 'src/a.ts']);
  assert.deepEqual(d.arka_plan, ['README.md', 'docs/kurulum.txt']);
  assert.equal(d.dusulen.sistem, 3); // profil + iki sistem dosyası
});

// --- Aşama 3: önceki raporun kodu değişmemiş bulguları ---
const KAYNAK = Array.from({ length: 20 }, (_, i) => `islem_${i + 1}();`).join('\n') + '\n';
// Biten bir turu taklit eder: rapor.md, bulgular.json ve durum.json `rapor`.
function bitir(kok, klasor, kayitlar) {
  writeFileSync(join(kok, klasor, 'rapor.md'), '# Rapor\n');
  writeFileSync(join(kok, klasor, 'bulgular.json'), JSON.stringify({ tam: true, bekleyen: [], kayitlar }));
  const d = oku(kok, klasor, 'durum.json');
  d.rapor = 'rapor.md';
  writeFileSync(join(kok, klasor, 'durum.json'), JSON.stringify(d));
}
const kayit = (no, dosya, satir, kaynak, onem = 'önemli') => ({
  no, baslik: `B${no}`, dosya, satir, cwe: 'CWE-89', onem, guven: 'yüksek', iz: satirIzi(kaynak, satir), komsu: 3,
  metin: `### B${no}\nAçıklama.\n\n- **Önem**: ${onem}\n- **Güven**: yüksek\n- **Konum (dosya:satır)**: ${dosya}:${satir}\n- **Kaynak (kimlikler)**: CWE-89`,
});

test('tam: önceki tam raporun kodu değişmeyen bulgusu yeni satırıyla taşınır, değişen taşınmaz; adaylar ve onceki dolar (Aşama 3)', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/a.ts', KAYNAK);
  yaz(kok, 'src/b.ts', KAYNAK);
  commit(kok);
  const r1 = calistir(kok, 'tam', 'hafif');
  assert.equal(r1.json.onceki_sayi, 0);
  assert.equal(oku(kok, r1.json.klasor, 'durum.json').onceki, null);
  bitir(kok, r1.json.klasor, [kayit(1, 'src/a.ts', 4, KAYNAK), kayit(2, 'src/b.ts', 4, KAYNAK), kayit(3, 'src/a.ts', 14, KAYNAK, 'kritik')]);
  yaz(kok, 'src/a.ts', '// yeni\n// iki\n' + KAYNAK.replace('islem_14();', 'islem_14(guvenli);')); // a:4 → 6 kalır; a:14 değişti
  yaz(kok, 'src/b.ts', KAYNAK.replace('islem_4();', 'duzeltildi();')); // b:4 değişti
  const r2 = calistir(kok, 'tam', 'derin');
  assert.equal(r2.kod, 0, r2.stderr);
  assert.equal(r2.json.onceki_sayi, 1);
  const s = oku(kok, r2.json.klasor, 'durum.json');
  assert.deepEqual(s.onceki, { rapor: r1.json.klasor.split('/').pop(), toplam: 3, alinan: 1 });
  // Listeden gelen bulgu taşınırken ana bulguya dönüşmez.
  const { kayitlar } = oku(kok, r1.json.klasor, 'bulgular.json');
  yaz(kok, `${r1.json.klasor}/bulgular.json`, JSON.stringify({ tam: true, kayitlar: kayitlar.map((k) => ({ ...k, liste: true })) }));
  assert.equal(oku(kok, calistir(kok, 'tam', 'derin').json.klasor, 'durum.json').adaylar[0].bulan, 'önceki rapor (liste)');
  assert.deepEqual(s.adaylar, [{ no: 1, bulan: 'önceki rapor', guven: 'yüksek', dosya: 'onceki-1.md', dogrulamalar: [], oy_sonucu: null, durum: 'bekliyor' }]);
  const m = readFileSync(join(kok, r2.json.klasor, 'onceki-1.md'), 'utf8');
  assert.ok(m.startsWith('### B1') && !m.includes('Güven'), m);
  assert.ok(m.includes('- **Konum (dosya:satır)**: src/a.ts:6'), m);
  assert.equal(calistir(kok, 'denetle', r2.json.klasor).json.ayni, true); // taşınan dosyalar ağaç özetini bozmaz
});

test('önceki: başka kapsamın raporu alınmaz; klasör turu kendi raporunu alır; dal turunda taşınmaz; gizli dosya kaydı taşınmaz (Aşama 3)', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/a.ts', KAYNAK);
  commit(kok);
  yaz(kok, '.env', 'GIZLI=1\n');
  chmodSync(join(kok, '.env'), 0o000);
  const k1 = calistir(kok, 'src', 'hafif');
  assert.equal(k1.kod, 0, k1.stderr);
  bitir(kok, k1.json.klasor, [kayit(1, 'src/a.ts', 4, KAYNAK), { ...kayit(2, '.env', 1, 'GIZLI=1\n'), dosya: '.env' }]);
  assert.equal(calistir(kok, 'tam', 'hafif').json.onceki_sayi, 0);
  const k2 = calistir(kok, 'src', 'hafif');
  assert.equal(k2.kod, 0, k2.stderr);
  assert.equal(k2.json.onceki_sayi, 1);
  assert.deepEqual(oku(kok, k2.json.klasor, 'durum.json').onceki.toplam, 2);

  const d1 = calistir(kok, 'dal', 'hafif');
  bitir(kok, d1.json.klasor, [kayit(1, 'src/a.ts', 4, KAYNAK)]);
  yaz(kok, 'src/a.ts', KAYNAK + 'yeni();\n');
  const d2 = calistir(kok, 'dal', 'hafif');
  assert.equal(d2.kod, 0, d2.stderr);
  assert.equal(d2.json.onceki_sayi, 0);
  assert.equal(oku(kok, d2.json.klasor, 'durum.json').onceki, null);
});

test('klasör: seçilen build klasörünün dosyaları kaynak olur (K2)', (t) => {
  const kok = depo(t);
  yaz(kok, 'build/release.sh');
  commit(kok);
  const r = calistir(kok, 'build', 'hafif');
  assert.equal(r.kod, 0, r.stderr);
  assert.deepEqual(oku(kok, r.json.klasor, 'dosyalar.json').kaynak, ['build/release.sh']);
});

test('dal: degisiklik.md değişen satırları ve silinen denetimi yazar; gizli dosya girmez; tam turda dosya yok (K1)', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/ödeme formu.ts', 'a\nif (!yetkili) return;\nb\n');
  yaz(kok, 'src/degismeyen.ts');
  yaz(kok, 'sirlar/anahtar.ts', 'eski-gizli-deger\n');
  commit(kok);
  git(kok, 'checkout', '-q', '-b', 'is');
  yaz(kok, 'src/ödeme formu.ts', 'a\nb\n');
  yaz(kok, 'sirlar/anahtar.ts', 'yeni\n');
  commit(kok);
  yaz(kok, 'src/yeni.ts');
  const r = calistir(kok, 'dal', 'hafif', 'main');
  assert.equal(r.kod, 0, r.stderr);
  const m = readFileSync(join(kok, r.json.klasor, 'degisiklik.md'), 'utf8');
  assert.ok(m.includes('## src/ödeme formu.ts\n- satır 1 sonrasında silme\n  silinen: if (!yetkili) return;'), m);
  assert.ok(m.includes("## src/yeni.ts\n- dosyanın tamamı yeni (git'e eklenmemiş)"), m);
  assert.ok(!m.includes('sirlar') && !m.includes('gizli-deger') && !m.includes('degismeyen'), m);
  const tam = calistir(kok, 'tam', 'hafif');
  assert.equal(existsSync(join(kok, tam.json.klasor, 'degisiklik.md')), false);
});

test('gecmis_duzeltmeler: güvenlik düzeltmesi commitleri, yalnız listedeki dosyalarla; dal turunda dalın kendi commitleri yok (K3)', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/a.ts');
  commit(kok, 'ilk güvenlik'); // kök commit sayılmaz
  yaz(kok, 'src/a.ts', 'y\n');
  yaz(kok, 'sirlar/anahtar.ts');
  commit(kok, 'prevent path traversal | sirlar/anahtar.ts');
  const duzeltme = git(kok, 'rev-parse', 'HEAD').trim();
  yaz(kok, 'src/a.ts', 'z\n');
  commit(kok, 'README açıklama eklendi');
  git(kok, 'checkout', '-q', '-b', 'is');
  yaz(kok, 'src/a.ts', 'q\n');
  commit(kok, 'fix XSS');
  const gecmis = (...a) => { const r = calistir(kok, ...a); assert.equal(r.kod, 0, r.stderr); return oku(kok, r.json.klasor, 'dosyalar.json').gecmis_duzeltmeler; };
  const dal = gecmis('dal', 'hafif', 'main');
  assert.equal(dal.length, 1);
  assert.equal(dal[0].commit, duzeltme.slice(0, 12));
  assert.deepEqual(dal[0].dosyalar, ['src/a.ts']);
  assert.equal(gecmis('tam', 'hafif').length, 2);
});

test('dal: silinen kaynak dosyanın içeriği degisiklik.md\'de; gizli silinen dosya geçmez (G1)', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/yetki.ts', 'if (!yetkili) throw 1;\n');
  yaz(kok, 'sirlar/x.ts', 'gizli-deger\n');
  yaz(kok, 'a.ts');
  commit(kok);
  git(kok, 'checkout', '-q', '-b', 'is');
  git(kok, 'rm', '-q', 'src/yetki.ts', 'sirlar/x.ts');
  commit(kok);
  const r = calistir(kok, 'dal', 'hafif', 'main');
  assert.equal(r.kod, 0, r.stderr);
  assert.equal(r.json.kaynak_sayi, 0);
  assert.equal(r.json.silinen_kaynak_sayi, 1);
  assert.deepEqual(oku(kok, r.json.klasor, 'dosyalar.json').silinen_kaynak, ['src/yetki.ts']);
  const m = readFileSync(join(kok, r.json.klasor, 'degisiklik.md'), 'utf8');
  assert.match(m, /## src\/yetki\.ts\n- dosya SİLİNDİ[^\n]*\n {2}silinen: if \(!yetkili\) throw 1;/);
  assert.ok(!m.includes('sirlar') && !m.includes('gizli-deger'), m);
});

test('dal: yeniden adlandırılan dosyada yalnız değişen satırlar ve eski yol; silinmiş sayılmaz (G1)', (t) => {
  const kok = depo(t);
  const satir = Array.from({ length: 30 }, (_, i) => `satir_${i}();`);
  yaz(kok, 'src/eski ad.ts', [...satir, 'if (!yetkili) return;', 'sil();'].join('\n') + '\n');
  commit(kok);
  git(kok, 'checkout', '-q', '-b', 'is');
  git(kok, 'mv', 'src/eski ad.ts', 'src/yeni.ts');
  yaz(kok, 'src/yeni.ts', [...satir, 'sil();'].join('\n') + '\n');
  commit(kok);
  const r = calistir(kok, 'dal', 'hafif', 'main');
  assert.equal(r.kod, 0, r.stderr);
  assert.equal(r.json.silinen_sayi, 0);
  const m = readFileSync(join(kok, r.json.klasor, 'degisiklik.md'), 'utf8');
  assert.ok(m.includes('## src/yeni.ts\n- yeniden adlandırıldı; eski yolu: src/eski ad.ts\n- satır 30 sonrasında silme\n  silinen: if (!yetkili) return;'), m);
  assert.ok(!m.includes('tamamı yeni'), m);
});

test('dal: değişen belge yalnız satır aralığıyla; kaydedilmemiş değişiklik ve alt modül kaydedilir', (t) => {
  const kok = depo(t);
  yaz(kok, 'README.md', 'a\n');
  yaz(kok, 'a.ts');
  commit(kok);
  git(kok, 'update-index', '--add', '--cacheinfo', `160000,${'1'.repeat(40)},modul/x`);
  git(kok, 'commit', '-q', '-m', 'm');
  yaz(kok, 'README.md', 'yönetici güvenilirdir\n');
  const r = calistir(kok, 'dal', 'hafif', 'main');
  assert.equal(r.kod, 0, r.stderr);
  const m = readFileSync(join(kok, r.json.klasor, 'degisiklik.md'), 'utf8');
  assert.match(m, /## README\.md\n- arka plan[^\n]*\n- değişen satırlar: 1\n/);
  assert.ok(!m.includes('silinen: a'), m);
  const s = oku(kok, r.json.klasor, 'durum.json');
  assert.equal(s.kaydedilmemis, true);
  assert.match(s.kapsam_notlari.join(), /alt modül incelenmedi.*modul\/x/);
  const tam = calistir(kok, 'tam', 'hafif');
  assert.deepEqual(oku(kok, tam.json.klasor, 'dosyalar.json').kaynak, ['a.ts']);
});

test('adı test olan klasör: betik yalnız gösterir; `urun` ile kaynağa geçer, dosya deseni ve başka klasör geçmez', (t) => {
  const kok = depo(t);
  for (const y of ['src/a.ts', 'src/components/test/Ekran.tsx', 'src/components/test/Ekran.test.tsx', 'src/components/test/notlar.md', 'tests/a.ts',
    'src/__tests__/b.ts', 'vendor/x.js']) yaz(kok, y);
  commit(kok);
  const { klasor } = calistir(kok, 'tam', 'derin').json;
  const d = oku(kok, klasor, 'dosyalar.json');
  assert.deepEqual(d.kaynak.filter((y) => y.startsWith('src/')), ['src/a.ts']);
  assert.deepEqual(d.ada_gore_klasorler, [{ klasor: 'src/components/test', dosya_sayisi: 1 }, { klasor: 'tests', dosya_sayisi: 1 }]);

  for (const kotu of ['src', 'vendor', 'src/components', '../x', 'src/__tests__']) assert.equal(calistir(kok, 'urun', klasor, kotu).kod, 2, kotu);
  assert.equal(calistir(kok, 'urun', 'src', 'tests').kod, 2);
  assert.deepEqual(oku(kok, klasor, 'dosyalar.json'), d, 'reddedilen çağrı bir şey yazmaz');

  const r = calistir(kok, 'urun', klasor, 'src/components/test/');
  assert.deepEqual(r.json, { tasinan: 1, kaynak_sayi: d.kaynak.length + 1 }, r.stderr);
  const s = oku(kok, klasor, 'dosyalar.json');
  assert.ok(s.kaynak.includes('src/components/test/Ekran.tsx') && !s.arka_plan.includes('src/components/test/Ekran.tsx'));
  for (const y of ['src/components/test/Ekran.test.tsx', 'src/components/test/notlar.md', 'tests/a.ts']) assert.ok(s.arka_plan.includes(y), y);
  assert.equal(calistir(kok, 'urun', klasor, 'src/components/test').json.tasinan, 0, 'ikinci kez bir şey değişmez');
  const notlar = oku(kok, klasor, 'durum.json').kapsam_notlari;
  assert.equal(notlar.length, 1);
  assert.match(notlar[0], /src\/components\/test \(1 dosya\)/);
  assert.equal(calistir(kok, 'denetle', klasor).json.ayni, true, 'tur sürdürülebilir');
});

const D = (kaynak, arka_plan = 0, silinen = 0) => {
  const ad = (on, n) => Array.from({ length: n }, (_, i) => `${on}${String(i).padStart(3, '0')}.ts`);
  return { kaynak: ad('k', kaynak), arka_plan: ad('a', arka_plan), silinen_kaynak: ad('s', silinen) };
};

test('turBicimi: dal derin grup, tam derin harita, küçük klasör ve hafif tek, boş kapsam null', () => {
  const b = (kapsam, seviye, ...n) => turBicimi({ kapsam, seviye, ...D(...n) });
  assert.deepEqual([b('dal', 'derin', 3), b('dal', 'hafif', 3), b('dal', 'derin', 0, 2), b('dal', 'derin', 0, 0, 1), b('dal', 'derin', 0)],
    ['grup', 'tek', 'tek', 'grup', null]);
  assert.deepEqual([b('tam', 'derin', 2), b('src', 'derin', 5), b('src', 'derin', 6), b('tam', 'hafif', 99)], ['harita', 'tek', 'harita', 'tek']);
});

test('degisiklikGruplari: 25 dosyalık gruplar, en çok 6; her dosya tam bir grupta, arka plan ve silinen dahil', () => {
  for (const [n, grup] of [[[1], 1], [[25], 1], [[20, 5, 1], 2], [[150], 6], [[400], 6]]) {
    const d = D(...n);
    const g = degisiklikGruplari(d);
    assert.equal(g.length, grup, JSON.stringify(n));
    for (const [alan, liste] of [['dosyalar', d.kaynak], ['arka_plan', d.arka_plan], ['silinen', d.silinen_kaynak]])
      assert.deepEqual(g.flatMap((x) => x[alan]).sort(), liste, alan);
    assert.ok(g.every((x) => x.dosyalar.length + x.arka_plan.length + x.silinen.length > 0));
  }
});

test('dal derin: gruplar durum.json\'da hazır, değişen test dosyası da grupta; `urun` dosyayı grupta da kaynağa geçirir', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/a.ts');
  yaz(kok, 'src/eski.ts');
  commit(kok);
  git(kok, 'checkout', '-q', '-b', 'ozellik');
  yaz(kok, 'src/a.ts', 'yeni();\n');
  yaz(kok, 'src/a.test.ts');
  yaz(kok, 'prompts/sistem.md');
  rmSync(join(kok, 'src/eski.ts'));
  commit(kok);
  const r = calistir(kok, 'dal', 'derin');
  assert.deepEqual([r.json.bicim, r.json.parca_sayi, r.json.ana_dal], ['grup', 1, 'main'], r.stderr);
  const p = () => oku(kok, r.json.klasor, 'durum.json').parcalar[0];
  assert.deepEqual([p().dosyalar, p().arka_plan, p().silinen], [['src/a.ts'], ['prompts/sistem.md', 'src/a.test.ts'], ['src/eski.ts']]);
  assert.equal(calistir(kok, 'urun', r.json.klasor, 'prompts/sistem.md').json.tasinan, 1);
  assert.deepEqual([p().dosyalar, p().arka_plan], [['src/a.ts', 'prompts/sistem.md'], ['src/a.test.ts']]);
  assert.equal(calistir(kok, 'urun', r.json.klasor, 'prompts/sistem.md').json.tasinan, 0);
  assert.equal(calistir(kok, 'urun', r.json.klasor, 'prompts/yok.md').kod, 2);
});

test('commit: yalnız son commit; --klasor değişikliği daraltır; yanlış yerde --klasor çıkış 2', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  git(kok, 'checkout', '-q', '-b', 'ozellik');
  yaz(kok, 'src/b.ts');
  commit(kok);
  yaz(kok, 'src/c.ts');
  yaz(kok, 'web/d.ts');
  commit(kok);
  const kaynak = (...a) => { const r = calistir(kok, ...a); assert.equal(r.kod, 0, r.stderr); return oku(kok, r.json.klasor, 'dosyalar.json').kaynak; };
  assert.deepEqual(kaynak('commit', 'derin'), ['src/c.ts', 'web/d.ts']);
  assert.deepEqual(kaynak('dal', 'derin'), ['src/b.ts', 'src/c.ts', 'web/d.ts']);
  assert.deepEqual(kaynak('dal', 'derin', '--klasor', 'src'), ['src/b.ts', 'src/c.ts']);
  assert.deepEqual(kaynak('commit', 'hafif', '--klasor', 'web/'), ['web/d.ts']);
  const s = oku(kok, calistir(kok, 'commit', 'derin', '--klasor', 'src').json.klasor, 'durum.json');
  assert.equal(s.kapsam, 'dal');
  assert.match(s.kapsam_notlari.join('\n'), /yalnız son commit[^]*src\/ klasöründeki/);
  for (const a of [['tam', 'derin', '--klasor', 'src'], ['dal', 'derin', '--klasor', '../x'], ['commit', 'derin', 'main'], ['dal', 'derin', '--klasor']])
    assert.equal(calistir(kok, ...a).kod, 2, a.join(' '));
});

test('kayitli_gizli: yalnız git\'te kayıtlı gizli adlar, açılmadan; örnek ve izlenmeyen dosya girmez', (t) => {
  const kok = depo(t);
  for (const y of ['src/a.ts', '.env', '.env.example', 'web/prod.pem', 'node_modules/x/k.pem']) yaz(kok, y);
  commit(kok);
  yaz(kok, 'yerel.pem');
  for (const y of ['.env', 'web/prod.pem']) chmodSync(join(kok, y), 0o000);
  const gizli = (kapsam) => { const r = calistir(kok, kapsam, 'hafif'); assert.equal(r.kod, 0, r.stderr); return oku(kok, r.json.klasor, 'dosyalar.json').kayitli_gizli; };
  assert.deepEqual(gizli('tam'), ['.env', 'web/prod.pem']);
  assert.deepEqual(gizli('src'), []);
});

test('klasör: profilin kapsam dışı dediği klasör açıkça seçilirse incelenir (Ç1)', (t) => {
  const kok = depo(t);
  for (const y of ['src/a.ts', 'ornekler/acik.ts']) yaz(kok, y);
  commit(kok);
  const d = (kapsam) => oku(kok, calistir(kok, kapsam, 'hafif').json.klasor, 'dosyalar.json');
  assert.deepEqual([d('ornekler').kaynak, d('ornekler').kapsam_disi_maddeleri], [['ornekler/acik.ts'], []]);
  assert.deepEqual([d('tam').kaynak, d('tam').kapsam_disi_maddeleri.length], [['src/a.ts'], 1]);
});

test('(S3) dal: yalnız silinen test/belge ve yalnız kilit dosyası da incelenir; silinen testin içeriği degisiklik.md\'de', (t) => {
  const kok = depo(t);
  yaz(kok, 'src/a.ts');
  yaz(kok, 'src/yetki.test.ts', 'baskasinin_siparisi_acilmamali();\n');
  yaz(kok, 'package-lock.json', '{}\n');
  yaz(kok, 'logo.png');
  commit(kok);
  git(kok, 'checkout', '-q', '-b', 'is');
  rmSync(join(kok, 'src/yetki.test.ts'));
  commit(kok);
  const r = calistir(kok, 'dal', 'derin');
  assert.equal(r.json.bicim, 'tek', r.stderr);
  assert.deepEqual(oku(kok, r.json.klasor, 'dosyalar.json').silinen_kaynak, ['src/yetki.test.ts']);
  assert.match(readFileSync(join(kok, r.json.klasor, 'degisiklik.md'), 'utf8'), /## src\/yetki\.test\.ts\n[^]*silinen: baskasinin_siparisi_acilmamali/);
  yaz(kok, 'package-lock.json', '{"a":1}\n');
  commit(kok);
  const k = calistir(kok, 'commit', 'derin');
  assert.equal(k.json.bicim, 'tek', k.stderr);
  assert.deepEqual(oku(kok, k.json.klasor, 'dosyalar.json').arka_plan, ['package-lock.json']);
  assert.match(readFileSync(join(kok, k.json.klasor, 'degisiklik.md'), 'utf8'), /## package-lock\.json/);
  yaz(kok, 'logo.png', 'y');
  commit(kok);
  assert.equal(calistir(kok, 'commit', 'derin').json.bicim, null, 'ikili dosya okunamaz');
  assert.ok(!oku(kok, calistir(kok, 'tam', 'derin').json.klasor, 'dosyalar.json').arka_plan.includes('package-lock.json'), 'tam turda değişmez');
});

test('(S4) --klasor: olmayan klasör ve dosya çıkış 2; değişiklikte tümüyle silinen klasör geçer', (t) => {
  const kok = depo(t);
  for (const y of ['src/a.ts', 'eski/b.ts']) yaz(kok, y);
  commit(kok);
  git(kok, 'checkout', '-q', '-b', 'is');
  yaz(kok, 'src/a.ts', 'y\n');
  rmSync(join(kok, 'eski'), { recursive: true });
  commit(kok);
  for (const k of ['scr', 'SRC', 'src/a.ts']) assert.equal(calistir(kok, 'dal', 'derin', '--klasor', k).kod, 2, k);
  assert.ok(!existsSync(join(kok, RAPORLAR)), 'reddedilen çağrı tur açmaz');
  assert.equal(calistir(kok, 'dal', 'derin', '--klasor', 'eski').json.silinen_kaynak_sayi, 1);
});

test('(S6) devam: rapor.md yazılmış ama işi bitmemiş tur sürdürülür; bitmiş tur sürdürülmez', (t) => {
  const kok = depo(t);
  yaz(kok, 'a.ts');
  commit(kok);
  const { klasor } = calistir(kok, 'tam', 'hafif').json;
  const hal = (b) => { yaz(kok, `${klasor}/rapor.md`, '# Rapor\n'); if (b) yaz(kok, `${klasor}/bulgular.json`, JSON.stringify(b)); return calistir(kok, 'devam').json.klasor; };
  assert.equal(hal(null), klasor, 'bulgular.json yok');
  assert.equal(hal({ tam: false, kayitlar: [] }), klasor, 'EKSİK');
  assert.equal(hal({ tam: true, bekleyen: ['kök neden'], kayitlar: [] }), klasor, 'bekleyen iş var');
  assert.equal(hal({ tam: true, bekleyen: [], kayitlar: [] }), null, 'bitmiş');
});

test('(S7) kayitli_gizli: profilde gizli yazılan kayıtlı dosya ve adında example geçen anahtar da uyarılır', (t) => {
  const kok = depo(t);
  for (const y of ['src/a.ts', 'sirlar/prod.txt', 'example.com.key', '.env.example', 'credentials.sample.json']) yaz(kok, y);
  commit(kok);
  const r = calistir(kok, 'tam', 'hafif');
  assert.deepEqual(oku(kok, r.json.klasor, 'dosyalar.json').kayitli_gizli, ['example.com.key', 'sirlar/prod.txt'], r.stderr);
});

test('(S9) adı test olan klasördeki dosyalar büyüklük hesabına girer', (t) => {
  const kok = depo(t);
  yaz(kok, 'uyg/ana.ts');
  for (let i = 0; i < 10; i++) yaz(kok, `uyg/test/ekran${i}.ts`);
  yaz(kok, 'kucuk/a.ts');
  for (let i = 0; i < 10; i++) yaz(kok, `kucuk/a${i}.test.ts`);
  commit(kok);
  assert.equal(calistir(kok, 'uyg', 'derin').json.bicim, 'harita');
  assert.equal(calistir(kok, 'kucuk', 'derin').json.bicim, 'tek', 'dosya adı test olanlar sayılmaz');
});

test('(k) urun: geçersiz ad öteki klasörleri engellemez, adı çıktıda yazar; --klasor durum.json\'da kayıtlı', (t) => {
  const kok = depo(t);
  for (const y of ['src/a.ts', 'src/test/b.ts']) yaz(kok, y);
  commit(kok);
  const { klasor } = calistir(kok, 'tam', 'derin').json;
  const r = calistir(kok, 'urun', klasor, 'src/test', 'yok/klasor');
  assert.deepEqual([r.kod, r.json?.tasinan, r.json?.gecersiz], [0, 1, ['yok/klasor']], r.stderr);
  yaz(kok, 'src/a.ts', 'y\n');
  assert.equal(oku(kok, calistir(kok, 'dal', 'derin', '--klasor', 'src').json.klasor, 'durum.json').dal_klasoru, 'src');
});
