import { test } from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, writeFileSync, readFileSync, symlinkSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { gizle } from './gizle.mjs';
import { SIR_KALIPLARI } from './gizle.mjs';

const G = '[GİZLENDİ]';
const BETIK = join(dirname(fileURLToPath(import.meta.url)), 'gizle.mjs');

test('AWS anahtarı gizlenir', () => {
  const r = gizle('anahtar: AKIA' + 'ABCDEFGH12345678' + ' son');
  assert.deepEqual(r, { metin: `anahtar: ${G} son`, sayi: 1 });
});

test('özel anahtar bloğu tek gizleme olur', () => {
  const blok = '-----BEGIN PRIVATE KEY-----\nMIIabc\ndef123\n-----END PRIVATE KEY-----';
  const r = gizle(`önce\n${blok}\nsonra`);
  assert.deepEqual(r, { metin: `önce\n${G}\nsonra`, sayi: 1 });
});

test('END olmayan özel anahtar metin sonuna kadar gizlenir', () => {
  const r = gizle('a\n-----BEGIN RSA PRIVATE KEY-----\nabc\ndef');
  assert.deepEqual(r, { metin: `a\n${G}`, sayi: 1 });
});

test('sk_live anahtarı', () => {
  const r = gizle('k=sk_live_' + 'a'.repeat(24));
  assert.deepEqual(r, { metin: `k=${G}`, sayi: 1 });
});

test('JWT', () => {
  const jwt = 'eyJ' + 'a'.repeat(40) + '.eyJ' + 'b'.repeat(40) + '.' + 'c'.repeat(30);
  assert.ok(jwt.length >= 100);
  const r = gizle(`token ${jwt}`);
  assert.deepEqual(r, { metin: `token ${G}`, sayi: 1 });
});

test('bağlantı dizesinde yalnız parola gizlenir', () => {
  const r = gizle('postgresql://kullanici:SIFRE123@db.ornek.com:5432/x');
  assert.deepEqual(r, { metin: `postgresql://kullanici:${G}@db.ornek.com:5432/x`, sayi: 1 });
});

test('sırsız metin değişmez', () => {
  const m = 'Bulgu: src/a.ts:12 içinde sorun';
  assert.deepEqual(gizle(m), { metin: m, sayi: 0 });
});

test('dosya.ts:12 konum metni bozulmaz', () => {
  const r = gizle('dosya.ts:12 ve https://ornek.com/yol:80');
  assert.equal(r.metin, 'dosya.ts:12 ve https://ornek.com/yol:80');
  assert.equal(r.sayi, 0);
});

test('birden çok sır hepsi gizlenir', () => {
  const m = 'a AKIA' + 'ABCDEFGH12345678' + ' b sk_live_' + 'x'.repeat(24)
    + ' c postgres://u:PAROLA@h/db d AKIA' + 'ZZZZZZZZZZZZZZZZ';
  const r = gizle(m);
  assert.equal(r.sayi, 4);
  assert.equal(r.metin, `a ${G} b ${G} c postgres://u:${G}@h/db d ${G}`);
});

test('CLI dosyayı yerinde günceller', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gizle-'));
  const dosya = join(dir, 'rapor.txt');
  writeFileSync(dosya, 'x AKIA' + 'ABCDEFGH12345678' + ' y');
  const p = spawnSync('node', [BETIK, dosya], { encoding: 'utf8' });
  assert.equal(p.status, 0);
  assert.equal(p.stdout.trim(), '1');
  assert.equal(readFileSync(dosya, 'utf8'), `x ${G} y`);
});

test('CLI olmayan dosyada exit 1', () => {
  const p = spawnSync('node', [BETIK, join(tmpdir(), 'yok-dosya-xyz.txt')], { encoding: 'utf8' });
  assert.equal(p.status, 1);
  assert.ok(p.stderr.length > 0);
});

test('CLI argümansız exit 1', () => {
  const p = spawnSync('node', [BETIK], { encoding: 'utf8' });
  assert.equal(p.status, 1);
});

test('CLI symlink üzerinden çağrılınca da gizler', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gizle-'));
  const baglanti = join(dir, 'gizle-link.mjs');
  symlinkSync(BETIK, baglanti);
  const dosya = join(dir, 'r.txt');
  writeFileSync(dosya, 'x AKIA' + 'ABCDEFGH12345678' + ' y');
  const p = spawnSync('node', [baglanti, dosya], { encoding: 'utf8' });
  assert.equal(p.status, 0);
  assert.equal(p.stdout.trim(), '1');
  assert.equal(readFileSync(dosya, 'utf8'), `x ${G} y`);
});

test('boş kullanıcılı bağlantı parolası gizlenir', () => {
  assert.deepEqual(gizle('redis://:pw123@h:6379'), { metin: `redis://:${G}@h:6379`, sayi: 1 });
});

test('parolada @ olsa da son @ e kadar gizlenir', () => {
  assert.deepEqual(gizle('pg://u:pa@ss@h/db'), { metin: `pg://u:${G}@h/db`, sayi: 1 });
});

test('parolada / olsa da gizlenir', () => {
  assert.deepEqual(gizle('pg://u:pa/ss@h/db'), { metin: `pg://u:${G}@h/db`, sayi: 1 });
});

test('bilinen yanlış pozitif: https://host:8080/a@b (güvenli yön), @ sonrası kalır', () => {
  assert.deepEqual(gizle('https://host:8080/a@b'), { metin: `https://host:${G}@b`, sayi: 1 });
});

test('SIR_KALIPLARI içindeki her kalıp sahte örnekle gizlenir', () => {
  const ornekler = [
    'AKIA' + 'ABCDEFGH12345678',
    '-----BEGIN PRIVATE KEY-----',
    'sk_live_' + 'q'.repeat(24),
    'eyJ' + 'a'.repeat(12) + '.eyJ' + 'b'.repeat(12) + '.' + 'c'.repeat(12),
    'ghp_' + 'A1'.repeat(18),
    'AIza' + 'Zz9_-'.repeat(7),
    'xoxb-' + '1234567890',
    'postgresql://kullanici:SIFRE123@host',
    'sb_secret_' + 'Ab1_'.repeat(8),
    'github_pat_' + 'A1b2_'.repeat(6),
    'sk_test_' + 'q'.repeat(20),
    'sk-ant-' + 'api03-' + 'x'.repeat(20),
    'dbPassword = "Ankara1923"',
    'DB_PASSWORD=Ankara1923x',
  ];
  assert.equal(SIR_KALIPLARI.length, ornekler.length, 'yeni kalıp için örnek ekle');
  SIR_KALIPLARI.forEach((k, i) => {
    assert.ok(k.test(ornekler[i]), `örnek ${i} kalıba uymuyor`);
    const r = gizle(`a ${ornekler[i]} b`);
    assert.equal(r.sayi, 1, `kalıp ${i}`);
    assert.equal(r.metin.includes(ornekler[i].replace(/"$/, '').slice(-8)), false, `kalıp ${i} sızdı`);
  });
});

test('idempotent: ikinci çalıştırmada sayi 0', () => {
  const ilk = gizle('postgresql://u:SIFRE@h/db AKIA' + 'ABCDEFGH12345678');
  assert.equal(ilk.sayi, 2);
  assert.deepEqual(gizle(ilk.metin), { metin: ilk.metin, sayi: 0 });
});

test('CLI yazma hatasında kısa mesaj ve exit 1', { skip: process.getuid?.() === 0 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'gizle-'));
  const dosya = join(dir, 'ro.txt');
  writeFileSync(dosya, 'x AKIA' + 'ABCDEFGH12345678');
  chmodSync(dosya, 0o444);
  const p = spawnSync('node', [BETIK, dosya], { encoding: 'utf8' });
  assert.equal(p.status, 1);
  assert.ok(p.stderr.length > 0 && !p.stderr.includes('    at '));
});

test('koda düz yazılmış parola gizlenir (JSON içinde kaçışlı hâli de); yer tutucu ve sıradan metin kalır (G8)', () => {
  assert.equal(gizle('  silinen: dbPassword = "Ankara1923"').metin, `  silinen: dbPassword = "${G}"`);
  assert.equal(gizle('{"metin":"const sifre = \\"Ankara1923\\""}').metin, `{"metin":"const sifre = \\"${G}\\""}`);
  assert.equal(gizle("apiKey: 'abcdef123456'").metin, `apiKey: '${G}'`);
  for (const m of ['password: "${DB_PASS}"', "token = '<token>'", 'const token = req.headers.authorization', 'API_KEY=process.env.API_KEY',
    'şifre: "en az sekiz karakter"', 'parola denetimi src/a.ts:12', 'SESSION_TOKEN=$TOKEN'])
    assert.equal(gizle(m).sayi, 0, m);
});

test('(S1) kapanış satırı olmayan anahtar başlığı arkasındaki metni silmez; anahtar satırları yine gizlenir', () => {
  const B = '-----BEGIN RSA ' + 'PRIVATE KEY-----';
  const gövde = 'MIIEpAIBAAKCAQEA'.padEnd(64, 'x');
  assert.equal(gizle(`- **Alıntı**: \`${B}\`\n- **Etki**: anahtar sızar\n\n### İkinci aday\n- **Önem**: kritik\n`).metin,
    `- **Alıntı**: \`${G}\`\n- **Etki**: anahtar sızar\n\n### İkinci aday\n- **Önem**: kritik\n`);
  assert.equal(gizle(`önce\n${B}\n${gövde}\n${gövde}\nkisaSon==\n\nKalan cümle burada.\n`).metin, `önce\n${G}\n\nKalan cümle burada.\n`);
  // Başlık ile çok sonraki bir kapanış satırı arasında düz metin varsa o metin de kalır.
  assert.ok(gizle(`${B} görüldü\n- bir iki üç\n- dört beş altı\n- yedi sekiz\n-----END RSA PRIVATE KEY-----\n`).metin.includes('- dört beş altı'));
  // Satır başı ekleri (silinen satır, satır numarası, tırnak) anahtarı açıkta bırakmaz.
  for (const on of ['  silinen: ', '12: ', '"', '> ', '+']) assert.ok(!gizle(`${on}${B}\n${on}${gövde}\n${on}${gövde}\nbitti işte\n`).metin.includes('MIIE'), on);
});

test('(S1) JSON içindeki anahtar gizlenince JSON bozulmaz ve öteki kayıtlar kalır', () => {
  const B = '-----BEGIN ' + 'PRIVATE KEY-----';
  const gövde = 'MIIEvQIBADANBgkq'.padEnd(64, 'y');
  for (const [ad, deger] of Object.entries({ başlık: `${B} depoda`, kesik: `${B}\n${gövde}\n${gövde}`, tam: `${B}\n${gövde}\n-----END PRIVATE KEY-----\n`, kaçışlı: `"${B}\\n${gövde}\\n" + x` })) {
    const r = gizle(JSON.stringify({ kayitlar: [{ baslik: deger, no: 1 }, { baslik: 'ikinci', no: 2 }] }, null, 2));
    const v = JSON.parse(r.metin);
    assert.deepEqual(v.kayitlar[1], { baslik: 'ikinci', no: 2 }, ad);
    assert.ok(r.sayi > 0 && !r.metin.includes('MIIE'), ad);
  }
});
