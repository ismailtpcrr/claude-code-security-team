// guvenlik-koruma.mjs testleri (gerçek gizli dosya kullanılmaz, sahte yollar)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { openSync, mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { denetle, gitleaksStagedTara, SIR_KALIPLARI } from './guvenlik-koruma.mjs';

const VAR = { profilVar: true, stagedFark: () => '' };
const YOK = { profilVar: false, stagedFark: () => '' };
const oku = (p) => ({ tool_name: 'Read', tool_input: { file_path: p } });
const bash = (c) => ({ tool_name: 'Bash', tool_input: { command: c } });
const commit = (fark) => denetle(bash('git commit -m x'), { profilVar: true, stagedFark: () => fark });

test('profil yok: gizli dosya ve commit sırrı koruması yine çalışır, canlı kurallar yok', () => {
  assert.equal(denetle(oku('/p/.env'), YOK).engel, true);
  assert.equal(denetle(bash('cat .env'), YOK).engel, true);
  assert.equal(denetle(oku('/p/src/a.ts'), YOK).engel, false);
  assert.equal(denetle(bash('npm run db:migrate'), YOK).engel, false);
  assert.equal(denetle(bash('curl https://abc.supabase.co/x'), YOK).engel, false);
  const sirli = '+++ b/src/a.ts\n+const k = "AKIA' + 'ABCDEFGHIJKLMNOP";\n';
  assert.equal(denetle(bash('git commit -m x'), { profilVar: false, stagedFark: () => sirli, calismaFark: () => '' }).engel, true);
});

test('profil var: gizli dosya okuma engellenir', () => {
  for (const p of ['/p/.env', '/p/supabase/.env', '/p/.env.local', '/p/a/server.pem', '/p/id_rsa', '/p/credentials.json', '/p/service-account-x.json'])
    assert.equal(denetle(oku(p), VAR).engel, true, p);
});

test('güvenli dosyalar serbest', () => {
  assert.equal(denetle(oku('/p/.env.example'), VAR).engel, false);
  assert.equal(denetle(oku('/p/src/env.ts'), VAR).engel, false);
});

test('Write/Edit .env engellenir', () => {
  assert.equal(denetle({ tool_name: 'Write', tool_input: { file_path: '/p/.env' } }, VAR).engel, true);
  assert.equal(denetle({ tool_name: 'Edit', tool_input: { file_path: '/p/.env' } }, VAR).engel, true);
});

test('Grep gizli dosyayı hedefleyemez', () => {
  assert.equal(denetle({ tool_name: 'Grep', tool_input: { pattern: 'KEY', path: '/p/.env' } }, VAR).engel, true);
  assert.equal(denetle({ tool_name: 'Grep', tool_input: { pattern: 'KEY', glob: '.env*' } }, VAR).engel, true);
  assert.equal(denetle({ tool_name: 'Grep', tool_input: { pattern: 'x', path: '/p/src' } }, VAR).engel, false);
});

test('Bash: .env erişimi', () => {
  for (const c of ['cat .env', 'cat ./supabase/../.env', 'cp supabase/.env /tmp/x', 'source .env', 'grep KEY .env.local', `node -e "require('fs').readFileSync('.env')"`])
    assert.equal(denetle(bash(c), VAR).engel, true, c);
  for (const c of ['cat .env.example', 'npm run db:migrate', 'ls -la'])
    assert.equal(denetle(bash(c), VAR).engel, false, c);
});

test('Bash: canlı veritabanı istekleri (yerel olmayan psql genel kural; profil boş)', () => {
  assert.equal(denetle(bash('curl https://abc.supabase.co/rest/v1/items'), VAR).engel, false); // sabit supabase kuralı yok
  assert.equal(denetle(bash('psql "postgresql://u@aws-0-eu.pooler.supabase.com:5432/postgres"'), VAR).engel, true);
  assert.equal(denetle(bash('curl http://127.0.0.1:54321/rest/v1/'), VAR).engel, false);
});

test('git commit: sır içeren fark engellenir, değer sebepte geçmez', () => {
  const r = commit('+++ b/src/x.ts\n+const k = "AKIAABCDEFGHIJKLMNOP"');
  assert.equal(r.engel, true);
  assert.ok(!r.sebep.includes('AKIA'));
  assert.ok(r.sebep.includes('src/x.ts'));
});

test('git commit: diğer sır türleri', () => {
  const jwt = 'eyJ' + 'a'.repeat(40) + '.eyJ' + 'service_role'.padEnd(40, 'b') + '.' + 'c'.repeat(30);
  assert.ok(jwt.length >= 100);
  for (const f of ['+-----BEGIN PRIVATE KEY-----', '+x = "sk_live_' + 'a1'.repeat(12) + '"', '+t = "' + jwt + '"'])
    assert.equal(commit('+++ b/a.ts\n' + f).engel, true, f.slice(0, 20));
});

test('git commit: sırsız fark serbest', () => {
  assert.equal(commit('+++ b/a.ts\n+const a = 1;').engel, false);
});

const SIRLI = '+++ b/a.ts\n+const k = "AKIAABCDEFGHIJKLMNOP"';
const calisma = (komut, staged, calismaFark) => denetle(bash(komut), { profilVar: true, stagedFark: () => staged, calismaFark: () => calismaFark });

test('git add ve commit zincirlenirse engellenir', () => {
  const r = calisma('git add a.ts && git commit -m x', '', '');
  assert.equal(r.engel, true);
  assert.match(r.sebep, /ayrı komut/);
});

test('git commit -am: çalışma ağacı farkı taranır', () => {
  const r = calisma('git commit -am x', '', SIRLI);
  assert.equal(r.engel, true);
  assert.ok(!r.sebep.includes('AKIA'));
});

test('git -C dizin commit: seçenek değerleri atlanır', () => {
  assert.equal(calisma('git -C /x commit -m y', SIRLI, '').engel, true);
  assert.equal(calisma('git -c user.name=a commit -m y', SIRLI, '').engel, true);
  assert.equal(calisma('git --git-dir=/x/.git commit -m y', SIRLI, '').engel, true);
});

test('git commit: iki fark da temizse serbest', () => {
  assert.equal(calisma('git commit -m x', '+++ b/a.ts\n+ok', '+++ b/a.ts\n+ok').engel, false);
});

test('SIR_KALIPLARI RegExp dizisi', () => {
  assert.ok(Array.isArray(SIR_KALIPLARI) && SIR_KALIPLARI.length > 0);
  assert.ok(SIR_KALIPLARI.every((k) => k instanceof RegExp));
});

test('CLI: bozuk JSON exit 2', () => {
  const yol = fileURLToPath(new URL('./guvenlik-koruma.mjs', import.meta.url));
  const r = spawnSync('node', [yol], { input: '{bozuk', encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /güvenlik için engellendi/);
});

test('git show HEAD:<gizli dosya> engellenir (":" ayracı)', () => {
  const nokta = '.';
  for (const c of [`git show HEAD:${nokta}env`, `git show HEAD:${nokta}env.local`, 'git show main:id_rsa', 'git show HEAD:credentials.json', `git cat-file -p HEAD:supabase/${nokta}env`])
    assert.equal(denetle(bash(c), VAR).engel, true, c);
  assert.equal(denetle(bash(`git show HEAD:${nokta}env.example`), VAR).engel, false);
  assert.equal(denetle(bash('git show HEAD:src/app.ts'), VAR).engel, false);
});

test('profildeki gizli dosya desenleri: .p8 .jks .keystore', () => {
  for (const p of ['/p/AuthKey_ABC.p8', '/p/release.jks', '/p/app.keystore', '/p/A.P8'])
    assert.equal(denetle(oku(p), VAR).engel, true, p);
  for (const c of ['cat AuthKey_ABC.p8', 'cp release.jks /tmp/x', 'git show HEAD:app.keystore'])
    assert.equal(denetle(bash(c), VAR).engel, true, c);
  assert.equal(denetle(oku('/p/src/p8.ts'), VAR).engel, false);
});

test('git commit: DB bağlantı dizesi parolası ve Supabase gizli anahtarı', () => {
  for (const f of ['+DB=postgresql://u:PAROLA123@db.ornek.com:5432/x', '+k = "sb_secret_' + 'Ab1_'.repeat(8) + '"', '+r=redis://:pw123@h:6379'])
    assert.equal(commit('+++ b/a.ts\n' + f).engel, true, f.slice(0, 20));
});

test('git commit: yer tutucu parolalar ve sb_secret_... örneği serbest', () => {
  for (const f of ['+DB=postgresql://postgres:[YOUR-PASSWORD]@db.x.com/postgres', '+K=sb_secret_...', '+DB=postgresql://u:${DB_PAROLA}@h/x', '+U=https://host:8080/yol'])
    assert.equal(commit('+++ b/a.ts\n' + f).engel, false, f);
});

test('Grep: joker içeren glob ile gizli dosya hedeflenemez', () => {
  const nokta = '.';
  const grep = (glob) => denetle({ tool_name: 'Grep', tool_input: { pattern: 'x', glob } }, VAR).engel;
  for (const g of [`**/*${nokta}env`, `*${nokta}env`, `*${nokta}env.*`, '*env*', '**/*.pem', '*.{pem,key}', 'id_rsa*', '**/*.p8', '**/credentials.json'])
    assert.equal(grep(g), true, g);
  for (const g of ['**/*.ts', 'src/**/env.ts', '*.md', `*${nokta}env.example`])
    assert.equal(grep(g), false, g);
});

test('CLI: stdin okuma hatası güvenlik için engellenir (exit 2)', () => {
  const yol = fileURLToPath(new URL('./guvenlik-koruma.mjs', import.meta.url));
  const r = spawnSync('node', [yol], { stdio: [openSync(fileURLToPath(new URL('.', import.meta.url)), 'r'), 'pipe', 'pipe'], encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /güvenlik için engellendi/);
});

test('SIR_KALIPLARI: global olmayan kalıp art arda aynı sonucu verir (lastIndex durumu yok)', () => {
  const k = SIR_KALIPLARI.find((r) => r.test('postgresql://u:PAROLA@h'));
  assert.ok(k);
  assert.equal(k.flags.includes('g'), false);
  for (let i = 0; i < 3; i++) assert.equal(k.test('postgresql://u:PAROLA@h'), true, `deneme ${i}`);
});

// --- Özyinelemeli arama: komut metninde gizli ad geçmese de ağaçtaki gizli dosya engellenir ---
const NOKTA = '.';
// Temiz (boş) geçici klasör: gizli dosyasız cwd olarak kullanılır (gerçek / köküne tarama yapılmasın).
const TEMIZ = mkdtempSync(join(tmpdir(), 'gk-temiz-'));
after(() => rmSync(TEMIZ, { recursive: true, force: true }));
const DEGER = 'GIZLI_DEGER_12345';
const ENV = `${NOKTA}env`;
const PEM = `key${NOKTA}pem`;
// Geçici ağaç kurar (gizli adlı dosyalar yalnız burada, test kodu içinde oluşur), iş bitince siler.
function agacta(dosyalar, is) {
  const kok = mkdtempSync(join(tmpdir(), 'gk-ozyin-'));
  try {
    for (const [yol, icerik] of Object.entries(dosyalar)) {
      mkdirSync(join(kok, yol, '..'), { recursive: true });
      writeFileSync(join(kok, yol), icerik);
    }
    return is(kok);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
}
const calistir = (komut, cwd, ek = {}) => denetle({ tool_name: 'Bash', tool_input: { command: komut }, cwd }, { ...VAR, ...ek });

test('özyinelemeli arama: klasörde gizli dosya varsa engellenir, mesajda ad var değer yok', () => {
  agacta({ [ENV]: DEGER, 'a.txt': 'x' }, (d) => {
    for (const c of [`grep -r x ${d}`, `grep -rc x ${d}`, `grep -Rin x ${d}`, `grep --recursive x ${d}`, `grep -d recurse x ${d}`,
      `egrep -r x ${d}`, `rg x ${d}`, `ag x ${d}`, `ack x ${d}`, `find ${d} -type f -exec cat {} +`, `find ${d} -type f -exec cat {} \\;`,
      `find ${d} | xargs grep x`, `grep -r "a|b" '${d}'`]) {
      const r = calistir(c, TEMIZ);
      assert.equal(r.engel, true, c);
      assert.ok(r.sebep.includes(ENV), c);
      assert.ok(!r.sebep.includes(DEGER), c);
      assert.match(r.sebep, /git grep/, c);
    }
  });
});

test('özyinelemeli arama: yalnız örnek dosyalar varsa hepsi serbest', () => {
  agacta({ [`${ENV}.example`]: DEGER, 'a.txt': 'x' }, (d) => {
    for (const c of [`grep -r x ${d}`, `grep -Rin x ${d}`, `rg x ${d}`, `find ${d} -type f -exec cat {} +`, `find ${d} | xargs grep x`, `find ${d} -name a.txt`])
      assert.equal(calistir(c, TEMIZ).engel, false, c);
  });
});

test('özyinelemeli arama: derindeki gizli dosya (a/b/anahtar) engellenir', () => {
  agacta({ [`a/b/${PEM}`]: DEGER, 'a/c.txt': 'x' }, (d) => {
    const r = calistir(`grep -r x ${d}`, TEMIZ);
    assert.equal(r.engel, true);
    assert.ok(r.sebep.includes(PEM));
  });
});

test('özyinelemeli arama: klasör argümanı yoksa cwd taranır', () => {
  agacta({ [ENV]: DEGER }, (d) => {
    for (const c of ['grep -r x', 'rg x', 'grep -rn x .', 'find . -exec cat {} +', 'git grep --no-index x'])
      assert.equal(calistir(c, d).engel, true, c);
  });
});

test('özyinelemesiz grep ve normal git grep serbest', () => {
  agacta({ [ENV]: DEGER, 'a.txt': 'x' }, (d) => {
    for (const c of [`grep x ${d}/a.txt`, 'grep x a.txt', 'git grep x', 'git grep -n x -- src', 'find . -name a.txt', 'ls -la'])
      assert.equal(calistir(c, d).engel, false, c);
    for (const [c, cwd] of [['git grep --no-index x', d], ['git grep --untracked x', d], ['git grep --no-exclude-standard x', d], [`git -C ${d} grep --no-index x`, TEMIZ]]) {
      const r = calistir(c, cwd);
      assert.equal(r.engel, true, c);
      assert.ok(r.sebep.includes(ENV), `${c}: ${r.sebep}`);
    }
  });
});

test('sembolik bağ klasörü: grep -r izlemez (serbest), grep -R izler (engel)', () => {
  agacta({ [`gercek/${ENV}`]: DEGER, 'a.txt': 'x' }, (d) => {
    mkdirSync(join(d, 'proje'));
    symlinkSync(join(d, 'gercek'), join(d, 'proje', 'bag'));
    assert.equal(calistir(`grep -r x ${join(d, 'proje')}`, TEMIZ).engel, false);
    assert.equal(calistir(`rg x ${join(d, 'proje')}`, TEMIZ).engel, false);
    for (const c of [`grep -R x ${join(d, 'proje')}`, `grep --dereference-recursive x ${join(d, 'proje')}`, `rg -L x ${join(d, 'proje')}`, `find -L ${join(d, 'proje')} -exec cat {} +`])
      assert.equal(calistir(c, TEMIZ).engel, true, c);
  });
});

test('sembolik bağ döngüsü sonsuz döngüye girmez', () => {
  agacta({ 'a/x.txt': 'x' }, (d) => {
    symlinkSync(d, join(d, 'a', 'dongu'));
    assert.equal(calistir(`grep -R x ${d}`, TEMIZ).engel, false);
  });
});

test('tarama sınırı aşılırsa engellenir (fail-closed)', () => {
  const dosyalar = {};
  for (let i = 0; i < 10; i++) dosyalar[`f${i}.txt`] = 'x';
  agacta(dosyalar, (d) => {
    const r = calistir(`grep -r x ${d}`, TEMIZ, { taramaSiniri: 5 });
    assert.equal(r.engel, true);
    assert.match(r.sebep, /çok büyük/);
    assert.equal(calistir(`grep -r x ${d}`, TEMIZ, { taramaSiniri: 50 }).engel, false);
  });
});

test('profil yokken de gizli dosyalı klasörde özyinelemeli arama engellenir', () => {
  agacta({ [ENV]: DEGER }, (d) => {
    assert.equal(denetle({ tool_name: 'Bash', tool_input: { command: `grep -r x ${d}` }, cwd: TEMIZ }, YOK).engel, true);
  });
});

// --- Düzeltme turu 1 ---
test('C1: desen var olan klasör/dosya adı olsa da cwd taranır', () => {
  agacta({ [ENV]: DEGER, 'src/a.txt': 'x', f0: 'x' }, (d) => {
    for (const c of ['grep -rv src', 'grep -rv f0', 'grep -r -f f0', 'rg -uu -v src', 'rg src', 'grep -rn f0 src'])
      assert.equal(calistir(c, d).engel, true, c);
  });
});

test('I1: cd ile değişen dizin izlenir; çözülemeyen cd engellenir', () => {
  agacta({ [ENV]: DEGER }, (d) => {
    for (const c of [`cd ${d} && grep -r x .`, `cd ${d} && grep -r x`, `cd ${d}; rg x`, `pushd ${d} && grep -r x`])
      assert.equal(calistir(c, TEMIZ).engel, true, c);
    for (const c of ['cd $HOME/x && grep -r x', 'cd ~kisi && grep -r x', 'cd /yok/boyle/dizin && grep -r x'])
      assert.equal(calistir(c, TEMIZ).engel, true, c);
    assert.equal(calistir(`cd ${TEMIZ} && grep -r x .`, d).engel, true); // başlangıç cwd'si (d) de taranır (sıra takibi yok)
    assert.equal(calistir('cd /yok/boyle/dizin && ls', TEMIZ).engel, false); // özyinelemeli komut yoksa cd önemsiz
  });
});

test('I2: grep uzun seçenek kısaltmaları ve boşlukla verilen değer', () => {
  agacta({ [ENV]: DEGER }, (d) => {
    for (const c of [`grep --recur x ${d}`, `grep --rec x ${d}`, `grep --derefer x ${d}`, `grep --directories recurse x ${d}`, `grep --dir=recurse x ${d}`, `grep -d rec x ${d}`])
      assert.equal(calistir(c, TEMIZ).engel, true, c);
    assert.equal(calistir(`grep --regexp=x ${TEMIZ}/a.txt`, TEMIZ).engel, false);
    assert.equal(calistir(`grep --directories skip x ${TEMIZ}/a.txt`, TEMIZ).engel, false);
  });
});

test('I3: seçenekli ve listede olmayan sarmalayıcılar', () => {
  agacta({ [ENV]: DEGER }, (d) => {
    for (const c of [`timeout 5 grep -r x ${d}`, `timeout -k 2 5 grep -r x ${d}`, `env -i grep -r x ${d}`, `env A=1 -u B grep -r x ${d}`, `nice -n 5 grep -r x ${d}`,
      `sudo -u root grep -r x ${d}`, `xargs grep -r x`, `echo ${d} | xargs grep -r x`, `stdbuf -oL grep -r x ${d}`, `ionice -c 3 grep -r x ${d}`, `caffeinate -i rg x ${d}`, `command grep -r x ${d}`])
      assert.equal(calistir(c, TEMIZ).engel, true, c);
    assert.equal(calistir(`timeout 5 grep x ${TEMIZ}/a.txt`, TEMIZ).engel, false);
  });
});

test('I4/M6: çözülemeyen yol token ya da bitişik yönlendirme sessizce yok sayılmaz', () => {
  agacta({ [ENV]: DEGER, f0: 'x', 'alt/b.txt': 'x' }, (d) => {
    for (const c of ['grep -r x f0 */', 'grep -r x $HOME/proje', 'grep -r x ~kisi/proje', 'grep -r x alt/[a-z]*', 'grep -r x "$KLASOR"']) {
      const r = calistir(c, TEMIZ === d ? d : TEMIZ);
      assert.equal(r.engel, true, c);
    }
    assert.equal(calistir(`grep -r x ${d}>/dev/null`, TEMIZ).engel, true);
    assert.equal(calistir(`grep -r x ${d} 2>&1`, TEMIZ).engel, true);
    assert.equal(calistir(`grep -r x ${TEMIZ}>/dev/null`, TEMIZ).engel, false);
    assert.equal(calistir(`grep -r x ${TEMIZ} 2>&1`, TEMIZ).engel, false);
    assert.equal(calistir(`grep -r 'a.*b$' "foo$" ${TEMIZ}`, TEMIZ).engel, false); // tırnaklı joker/$ kabuk açılımı değil
  });
});

test('M3: ug ve ugrep özyinelemeli arama sayılır', () => {
  agacta({ [ENV]: DEGER }, (d) => {
    for (const c of [`ug -r x ${d}`, `ugrep -r x ${d}`, `ugrep -R x ${d}`, `ug -rn x ${d}`])
      assert.equal(calistir(c, TEMIZ).engel, true, c);
    assert.equal(calistir(`ugrep x ${TEMIZ}/a.txt`, TEMIZ).engel, false);
  });
});

test('M1: find ... | sort | xargs zincirinin başka halkasındaki xargs da yakalanır', () => {
  agacta({ [ENV]: DEGER }, (d) => {
    assert.equal(calistir(`find ${d} -type f | sort | xargs cat`, TEMIZ).engel, true);
  });
});

// --- Düzeltme turu 2 ---
test('N1: alt kabuk, popd, boru hattı ve builtin/command cd ile cwd kaçırılamaz', () => {
  agacta({ [ENV]: DEGER }, (d) => {
    for (const c of [`(cd ${TEMIZ}) && grep -r x .`, `(cd ${TEMIZ} && ls); grep -r x .`, `pushd ${TEMIZ} && popd && grep -r x .`,
      `cd ${TEMIZ} | cat; grep -r x .`, `builtin cd ${TEMIZ}; grep -r x .`, `command cd ${TEMIZ}; grep -r x .`])
      assert.equal(calistir(c, d).engel, true, c); // başlangıç cwd'si (d) her zaman taranır
    for (const c of [`builtin cd ${d} && grep -r x .`, `command cd ${d} && grep -r x .`, `cd ${TEMIZ} && cd ${d} && grep -r x .`])
      assert.equal(calistir(c, TEMIZ).engel, true, c);
    assert.equal(calistir(`cd ${TEMIZ} && grep -r x .`, TEMIZ).engel, false);
  });
});

test('N1: göreli cd hedefleri önceki hedeflere göre çözülür (temiz ağaçta engel yok)', () => {
  agacta({ 'x/t.txt': 'x', 'x/s/u.txt': 'x' }, (d) => {
    assert.equal(calistir('cd s && cd .. && grep -r x .', join(d, 'x')).engel, false);
    assert.equal(calistir('cd s && popd && grep -r x .', join(d, 'x')).engel, false);
  });
});

test('M-a: tırnaksız { } açılımı belirsiz sayılır', () => {
  assert.equal(calistir(`grep -r x {${TEMIZ},/yok}`, TEMIZ).engel, true);
  assert.equal(calistir(`grep -r 'a{2}' ${TEMIZ}`, TEMIZ).engel, false);
});

test('M-b: git -C tabanı da belirsizlik denetiminden geçer', () => {
  for (const c of ['git -C $D grep --no-index x', 'git -C ~kisi grep --no-index x', 'git -C "$D" grep --no-index x'])
    assert.equal(calistir(c, TEMIZ).engel, true, c);
  assert.equal(calistir(`git -C ${TEMIZ} grep --no-index x`, TEMIZ).engel, false);
});

// --- Düzeltme turu 3 ---
test('kabuk anahtar sözcükleri komut adı sayılmaz (for/while/if/{ }/!)', () => {
  agacta({ [ENV]: DEGER }, (d) => {
    for (const c of [`for x in a; do grep -r x ${d}; done`, `while true; do rg x ${d}; done`, `if true; then grep -r x ${d}; fi`,
      `if false; then :; elif true; then grep -r x ${d}; else :; fi`, `until false; do grep -r x ${d}; done`,
      `{ grep -r x ${d}; }`, `! grep -r x ${d}`])
      assert.equal(calistir(c, TEMIZ).engel, true, c);
    for (const c of [`{ cd ${d}; }; grep -r x .`, `if true; then cd ${d}; fi; grep -r x .`, `for x in a; do cd ${d}; done; grep -r x .`])
      assert.equal(calistir(c, TEMIZ).engel, true, c);
    assert.equal(calistir(`for x in a; do grep -r x ${TEMIZ}; done`, TEMIZ).engel, false);
  });
});

// --- Görev 9b: canlı koruma profilden okunur; not metni komut sayılmaz ---
const PROFIL = ['## Canlı adresler (yasak)', '- adres: *.ornek-canli.com', 'Kanıt: x', '', '## Yasak komutlar', '- komut: npm run db:migrate', ''].join('\n');
const pb = (c, profilMetni = PROFIL, ek = {}) => denetle(bash(c), { ...VAR, profilMetni, ...ek });

test('9b: profildeki adres ağ/kod aracıyla birlikte engellenir; git grep ve not komutları serbest', () => {
  for (const c of ['curl https://x.ornek-canli.com', 'sudo curl https://x.ornek-canli.com/a', 'cd a && curl https://x.ornek-canli.com',
    `node -e "fetch('https://a.ornek-canli.com')"`, 'timeout 5 wget https://x.ornek-canli.com', 'psql -h db.ornek-canli.com', 'bash -c "curl https://x.ornek-canli.com"',
    'find . -name a -exec curl https://x.ornek-canli.com {} \\;'])
    assert.equal(pb(c).engel, true, c);
  for (const c of ['git grep ornek-canli', 'echo https://x.ornek-canli.com', `printf 'https://x.ornek-canli.com'`, 'ls ornek-canli.com', 'curl https://ornek.org'])
    assert.equal(pb(c).engel, false, c);
});

test('9b: profildeki komut zincirin her yerinde, sarmalayıcı ve ek argümanla engellenir; benzerleri serbest', () => {
  for (const c of ['npm run db:migrate', 'cd a && npm run db:migrate -- --x', 'timeout 5 npm run db:migrate', 'env A=1 npm run db:migrate', 'ls; npm run "db:migrate"',
    'false || npm run db:migrate --verbose'])
    assert.equal(pb(c).engel, true, c);
  for (const c of ['npm test', 'npm run db:migrate2', 'npm run db:migrat', 'npm run bank:review', 'echo npm run db:migrate', 'git grep db:migrate'])
    assert.equal(pb(c).engel, false, c);
});

test('9b: bölüm yok, boş veya "- yok" ise canlı kuralı engellemez; sabit supabase kuralı yok', () => {
  for (const m of [null, '', '## Ad ve amaç\nx', '## Canlı adresler (yasak)\n- yok\n\n## Yasak komutlar\n- yok\n', '## Canlı adresler (yasak)\n- adres: *.baska.com\n'])
    for (const c of ['curl https://abc.supabase.co/x', 'npm run db:migrate', 'node --env-file=x a.mjs'])
      assert.equal(pb(c, m).engel, false, `${m} :: ${c}`);
});

test('9b: yerel olmayan psql her profilde engel, yerel serbest', () => {
  for (const m of [null, PROFIL]) {
    assert.equal(pb('psql "postgresql://u@db.baska.com:5432/x"', m).engel, true);
    assert.equal(pb('psql postgresql://u@localhost:54322/x', m).engel, false);
  }
});

test('9b: profil ayrıştırma hatası Bash için engeller (fail-closed); Edit profili düzeltmeyi engellemez', () => {
  const kotu = ['## Canlı adresler (yasak)\n- adres: *.*.x.com', '## Canlı adresler (yasak)\n- adres:', '## Canlı adresler (yasak)\n- adres: https://x.com',
    '## Yasak komutlar\n- komut: `npm run x`', '## Yasak komutlar\n- adres: a.com', '## Canlı adresler (yasak)\n- komut: npm run x', '## Yasak komutlar\n- yok\n- komut: npm x',
    '## Yasak komutlar\n- Komut: npm run x', '## Canlı adresler (yasak)\n* adres: a.com', '## Yasak komutlar\n- komut: a\n## Yasak komutlar\n- komut: b'];
  for (const m of kotu) {
    const r = pb('ls', m);
    assert.equal(r.engel, true, m);
    assert.match(r.sebep, /profil/i, m);
  }
  assert.equal(denetle({ tool_name: 'Edit', tool_input: { file_path: '/p/.claude/guvenlik/profil.md' } }, { ...VAR, profilMetni: kotu[0] }).engel, false);
});

test('9b: not metni: tek tırnaklı echo/printf ve tırnaklı heredoc içindeki gizli ad serbest', () => {
  for (const c of [`printf '${ENV} dosyasi\\n'`, `echo 'cat ${ENV}'`, `echo -n 'a' 'key${NOKTA}pem'`,
    `cat <<'EOF'\nnot: ${ENV} ve id_rsa\nEOF`, `cat > n.md <<'EOF'\n${ENV}\nEOF`, `cat <<-"X"\n\t${ENV}\n\tX`])
    assert.equal(pb(c).engel, false, c);
});

test('9b: not metni istisnaları: $(...)/ters tırnak, çift tırnak, yönlendirme hedefi, kodu çalıştıran boru/heredoc engel kalır', () => {
  for (const c of [`printf "$(cat ${ENV})"`, `printf '%s' "$(cat ${ENV})"`, `echo '$(cat ${ENV})'`, `echo 'a\`cat ${ENV}\`'`, `echo "${ENV}"`,
    `echo x > '${ENV}'`, `printf 'a' >> '${ENV}'`, `echo 'cat ${ENV}' | sh`, `echo 'cat ${ENV}' | tr a b | bash`, `bash <<'EOF'\ncat ${ENV}\nEOF`,
    `cat <<'EOF' | sh\ncat ${ENV}\nEOF`, `cat <<EOF\n${ENV}\nEOF`, `cat <<'EOF'\n$(cat x)\n${ENV}\nEOF`, `echo 'a'; cat ${ENV}`, `cat <<'EOF'\nx\n${ENV}`, `bash <<< 'cat ${ENV}'`, `echo x <<< '${ENV}'`])
    assert.equal(pb(c).engel, true, c);
});

test('9b: not metni özyinelemeli arama denetimini de atlatır; gerçek arama engel kalır', () => {
  agacta({ [ENV]: DEGER, 'a.txt': 'x' }, (d) => {
    assert.equal(calistir(`echo 'grep -r x ${d}'`, TEMIZ, { profilMetni: PROFIL }).engel, false);
    assert.equal(calistir(`cat <<'EOF'\ngrep -r x ${d}\nEOF`, TEMIZ, { profilMetni: PROFIL }).engel, false);
    assert.equal(calistir(`echo 'a'; grep -r x ${d}`, TEMIZ, { profilMetni: PROFIL }).engel, true);
  });
});

test('9b: canlı denetimi ve commit taraması not ayıklamasından etkilenmez', () => {
  assert.equal(pb(`printf 'x' && curl https://x.ornek-canli.com`).engel, true);
  assert.equal(pb(`echo 'ok'; npm run db:migrate`).engel, true);
  assert.equal(pb(`cat <<'EOF'\nx\nEOF\ncurl https://x.ornek-canli.com`).engel, true);
  assert.equal(pb(`git add a && git commit -m 'x'`).engel, true);
  assert.equal(pb(`printf 'AKIA' && git commit -m x`, PROFIL, { stagedFark: () => '+++ b/a.ts\n+k="AKIAABCDEFGHIJKLMNOP"' }).engel, true);
});

test('9b: CLI profili her çağrıda dosyadan okur; bozuk profilde Bash engellenir', () => {
  const kok = mkdtempSync(join(tmpdir(), 'gk-cli-'));
  try {
    mkdirSync(join(kok, '.claude', 'guvenlik'), { recursive: true });
    const yol = fileURLToPath(new URL('./guvenlik-koruma.mjs', import.meta.url));
    const calis = (komut) => spawnSync('node', [yol], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: komut }, cwd: kok }), env: { ...process.env, CLAUDE_PROJECT_DIR: kok }, encoding: 'utf8' });
    const profilYaz = (m) => writeFileSync(join(kok, '.claude', 'guvenlik', 'profil.md'), m);
    assert.equal(calis('ls').status, 0); // profilsiz: hook etkin değil
    profilYaz(PROFIL);
    assert.equal(calis('ls').status, 0); // profilli, zararsız komut
    assert.equal(calis('npm run db:migrate').status, 2);
    assert.equal(calis('npm test').status, 0);
    profilYaz('## Yasak komutlar\n- yok\n');
    assert.equal(calis('npm run db:migrate').status, 0);
    profilYaz('## Yasak komutlar\n- komut:\n');
    assert.equal(calis('ls').status, 2);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// --- 9b düzeltme turu 1 ---
test('9b-D1 (I1): ayıklama yalnız tek başına echo/printf veya tek dosyaya cat heredoc iken; kaçış biçimleri engel', () => {
  for (const c of [`cat $(echo '${ENV}')`, `cat \`printf '${ENV}'\``, `echo '${ENV}' | while read f; do cat "$f"; done`,
    `echo $'it\\'s' ; cat ${ENV} ; echo 'x'`, `echo x #'\ncat ${ENV}\necho 'y'`, `ls && echo '${ENV}' && ls`, `echo 'a' && cat ${ENV}`,
    `echo '${ENV}' > $(cat x)`, `(echo 'a'); cat ${ENV}`, `echo 'a' 2>&1; cat ${ENV}`, `printf 'x' > a.sh && sh a.sh; cat ${ENV}`,
    `cat <<'EOF' > n.md\nx\nEOF\ncat ${ENV}`, `cat <<'EOF' > ${ENV}\nx\nEOF`, `cat > ${ENV} <<'EOF'\nx\nEOF`, `echo 'a' > '${ENV}'`,
    `echo 'a' > "$(echo ${ENV})"`, `printf '%s' a $(cat ${ENV})`, `echo 'a'\ncat ${ENV}`])
    assert.equal(pb(c).engel, true, c);
});

test('9b-D1: serbest kalan biçimler (tek echo/printf, dosyaya yönlendirme, tek heredoc)', () => {
  for (const c of [`echo '${ENV} not'`, `printf '%s\\n' '${ENV}' 'id_rsa'`, `echo 'cat ${ENV}' >> not.md`, `printf '${ENV}' > not.txt`,
    `cat > not.md <<'EOF'\n${ENV}\nEOF`, `cat <<'EOF' >> not.md\n${ENV}\nEOF\n`, `cat <<'EOF'\n${ENV}\nEOF`, `cat <<-"X"\n\t${ENV}\n\tX`])
    assert.equal(pb(c).engel, false, c);
});

test('9b-D2 (I2): npm/yarn/pnpm eş biçimleri profildeki `npm run X` komutunu atlatamaz', () => {
  for (const c of ['npm run-script db:migrate', 'npm rum db:migrate', 'npm urn db:migrate', 'npm run --silent db:migrate', 'npm -s run db:migrate', 'npm --prefix . run db:migrate',
    'npm --prefix=. run-script db:migrate -- --x', 'yarn db:migrate', 'yarn run db:migrate', 'pnpm db:migrate', 'pnpm run db:migrate', 'pnpm --filter x run db:migrate', 'cd a && yarn -s db:migrate',
    'npm run -w x db:migrate'])
    assert.equal(pb(c).engel, true, c);
  for (const c of ['npm run-script db:migrate2', 'yarn db:migrate2', 'pnpm run test', 'npm --prefix . run test', 'npm run --silent test', 'yarn install'])
    assert.equal(pb(c).engel, false, c);
});

test('9b-D3 (M1): başlık var ama içeriği anlaşılamıyorsa engel; tanınmayan başlık altındaki girdi engel; başlık yoksa serbest', () => {
  for (const m of ['## Canlı adresler (yasak)\n?\n', '## Canlı adresler (yasak)\nYok.\n', '## Yasak komutlar\n', '## Yasak komutlar\n\n## Test komutları\nx',
    '## Canlı Adresler (yasak)\n- adres: a.com\n', '### Canlı adresler (yasak)\n- adres: a.com\n', '## Canlı adresler\n- adres: a.com\n'])
    assert.equal(pb('ls', m).engel, true, m);
  assert.equal(pb('ls', '## Ad ve amaç\nx\n').engel, false);
  assert.equal(pb('curl https://x.a.com', '## Canlı adresler (yasak)\n```\n# yorum\n```\n- adres: *.a.com\n').engel, true);
});

test('9b-D6 (M6): profil okunamıyorsa Bash engellenir, profil dosyasını Edit/Write ile düzeltmek engellenmez', () => {
  const kok = mkdtempSync(join(tmpdir(), 'gk-cli2-'));
  try {
    mkdirSync(join(kok, '.claude', 'guvenlik', 'profil.md'), { recursive: true }); // dosya yerine klasör: okunamaz
    const yol = fileURLToPath(new URL('./guvenlik-koruma.mjs', import.meta.url));
    const calis = (girdi) => spawnSync('node', [yol], { input: JSON.stringify({ cwd: kok, ...girdi }), env: { ...process.env, CLAUDE_PROJECT_DIR: kok }, encoding: 'utf8' });
    assert.equal(calis({ tool_name: 'Bash', tool_input: { command: 'ls' } }).status, 2);
    const pf = join(kok, '.claude', 'guvenlik', 'profil.md');
    assert.equal(calis({ tool_name: 'Edit', tool_input: { file_path: pf } }).status, 0);
    assert.equal(calis({ tool_name: 'Write', tool_input: { file_path: pf } }).status, 0);
    assert.equal(calis({ tool_name: 'Read', tool_input: { file_path: join(kok, `${NOKTA}env`) } }).status, 2); // gizli dosya koruması sürer
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// --- 9b düzeltme turu 2 ---
const KOK2 = join(tmpdir(), 'gk-kok2');
const PROFIL2 = ['## Canlı adresler (yasak)', '- yok', '', '## Yasak komutlar', '- komut: node supabase/migrate.mjs', '- komut: node scripts/check-backend.mjs', ''].join('\n');
const pk = (c, cwd = KOK2) => denetle({ tool_name: 'Bash', tool_input: { command: c }, cwd }, { ...VAR, profilMetni: PROFIL2, kok: KOK2 });

test('9b-N1: yasak `node <betik>` yol biçimi, çalıştırıcı ve cd ile atlatılamaz', () => {
  const M = `${KOK2}/supabase/migrate.mjs`;
  for (const c of ['node supabase/migrate.mjs', 'node ./supabase/migrate.mjs', `node ${M}`, `cd /tmp && node ${M}`, 'cd supabase && node migrate.mjs', 'node supabase//migrate.mjs',
    'node scripts/../supabase/migrate.mjs', 'node --env-file=x supabase/migrate.mjs', 'node -r dotenv/config scripts/check-backend.mjs', 'npx tsx scripts/check-backend.mjs',
    'bun scripts/check-backend.mjs', 'deno run scripts/check-backend.mjs', 'cd scripts && ls; node check-backend.mjs', 'timeout 5 node "./supabase/migrate.mjs"', 'node --import x supabase/migrate.mjs --y',
    'cd .. && cd gk-kok2 && node ./scripts/check-backend.mjs'])
    assert.equal(pk(c).engel, true, c);
  for (const c of ['node scripts/other.mjs', 'node --test x.mjs', 'cat supabase/migrate.mjs', 'node migrate.mjs', 'cd other && node migrate.mjs', 'node supabase/migrate2.mjs', 'git grep migrate.mjs', 'npm test'])
    assert.equal(pk(c).engel, false, c);
  assert.equal(pk('node migrate.mjs', `${KOK2}/supabase`).engel, true); // cwd alt klasör
});

test('9b-K1: bitişik yönlendirme ve ayraçlarla gizli dosya adı yakalanır; örnek dosya serbest', () => {
  for (const c of [`cat <${ENV}`, `ls >${ENV}`, `printf x >id_rsa`, `cat <<'X' >${ENV}\nx\nX`, `cat;${ENV}`, `(cat ${ENV})`, `cat<${ENV}`, `x|${ENV}`, `cat <key${NOKTA}pem`, `echo x >>${ENV}.local`])
    assert.equal(pb(c).engel, true, c);
  for (const c of [`cat <${ENV}.example`, `ls >${ENV}.example`, `cat<${ENV}.sample`])
    assert.equal(pb(c).engel, false, c);
});

// --- Task 13 düzeltmeleri (I1, I2, M1, M10) ---
// Ad parçaları sabitle kurulur: bu dosyanın kendisi gizli ad taramasına takılmasın.
const BUYUK = `${NOKTA}ENV`;

test('T13-I1: büyük/küçük harf farkıyla gizli dosya adı atlatılamaz (macOS harf duyarsız)', () => {
  for (const p of [`/p/supabase/${BUYUK}`, `/p/${NOKTA}Env`, `/p/${BUYUK}.Local`, '/p/ID_RSA', '/p/Id_Ed25519'])
    assert.equal(denetle(oku(p), VAR).engel, true, p);
  for (const c of [`cat supabase/${BUYUK}`, `cat ${NOKTA}Env`, `cat ${BUYUK}.LOCAL`, 'cat ID_RSA'])
    assert.equal(denetle(bash(c), VAR).engel, true, c);
  assert.equal(denetle(oku(`/p/${BUYUK}.EXAMPLE`), VAR).engel, false);
  assert.equal(denetle(bash(`cat ${BUYUK}.Example`), VAR).engel, false);
});

test('T13-I2: adı .env ile biten dosyalar (prod.env, yerel.env) korunur; örnek ekleri serbest', () => {
  for (const p of ['/p/config/prod.env', '/p/app.env', '/p/.claude/guvenlik/yerel.env', '/p/Yerel.ENV', '/p/prod.env.local'])
    assert.equal(denetle(oku(p), VAR).engel, true, p);
  for (const p of ['/p/prod.env.example', '/p/x.env.sample', '/p/y.env.template', '/p/z.env.dist', '/p/src/env.ts', '/p/environment.ts'])
    assert.equal(denetle(oku(p), VAR).engel, false, p);
  for (const c of ['cat prod.env', 'cat config/app.env', 'grep URL .claude/guvenlik/yerel.env', 'cp yerel.env /tmp/x', 'source prod.env', 'cat "config/app.env"', 'cat a-b.env.local'])
    assert.equal(denetle(bash(c), VAR).engel, true, c);
  for (const c of ['cat prod.env.example', 'cat config/app.env.sample', 'node .claude/guvenlik/yerel/baslat.mjs', 'node .claude/guvenlik/yerel/durdur.mjs',
    'grep -n process.env src/a.ts', 'node -e "console.log(process.env.HOME)"', 'grep import.meta.env.X src/a.ts', 'ls environment', 'git status'])
    assert.equal(denetle(bash(c), VAR).engel, false, c);
});

test('T13-M1: credentials*.json ve id_rsa* joker anlamıyla', () => {
  for (const p of ['/p/credentials-prod.json', '/p/google-credentials.json', '/p/id_rsa_work', '/p/id_ed25519_x', '/p/id_ecdsa.bak'])
    assert.equal(denetle(oku(p), VAR).engel, true, p);
  assert.equal(denetle(oku('/p/id_rsa.pub'), VAR).engel, false);
  for (const c of ['cat credentials-prod.json', 'cat a/google-credentials.json', 'cat id_rsa_work', 'cat ~/.ssh/id_ed25519_x'])
    assert.equal(denetle(bash(c), VAR).engel, true, c);
  assert.equal(denetle(bash('cat id_rsa.pub'), VAR).engel, false);
});

test('T13-M10: commit taraması sarmalayıcı, alt kabuk ve küme içinde de çalışır', () => {
  const SIR = '+++ b/a.ts\n+k="AKIAABCDEFGHIJKLMNOP"';
  for (const c of ['(git commit -m x)', 'sudo git commit -m x', '{ git commit -m x; }', 'env A=1 git commit -m x', 'echo a; (git -C /x commit -m x)', 'time git commit -m x'])
    assert.equal(calisma(c, SIR, '').engel, true, c);
  assert.equal(calisma('(git add a && git commit -m x)', '', '').engel, true); // add+commit kuralı da sürer
  for (const c of ['git status', 'echo "git commit" ', 'git log --oneline'])
    assert.equal(calisma(c, SIR, '').engel, false, c);
});

// Task 12: staged sır taraması gitleaks varsa ona devredilir (enjekte edilen sahte sonuçla; gerçek depo değişmez)
const gl = (g, ek = {}) => denetle(bash('git commit -m x'), { profilVar: true, stagedFark: () => '', calismaFark: () => '', gitleaksStaged: () => g, ...ek });
const JSON_SIR = JSON.stringify([{ RuleID: 'generic-api-key', File: 'src/a.ts', StartLine: 3, Secret: 'REDACTED', Match: 'REDACTED' }]);

test('gitleaks: çıkış 0 temiz ve yerleşik tarama da temiz ise commit serbest', () => {
  assert.equal(gl({ durum: 0, cikti: '[]' }).engel, false);
});

test('gitleaks 0 ama yerleşik tarama sır bulursa engellenir (gitleaks ek katman)', () => {
  assert.equal(gl({ durum: 0, cikti: '[]' }, { stagedFark: () => SIRLI }).engel, true);
});

test('gitleaks: çıkış 1 sızıntı, yalnız dosya/satır/kural adıyla engellenir', () => {
  const r = gl({ durum: 1, cikti: JSON_SIR });
  assert.equal(r.engel, true);
  assert.match(r.sebep, /src\/a\.ts:3/);
  assert.match(r.sebep, /generic-api-key/);
  assert.ok(!r.sebep.includes('REDACTED'));
});

test('gitleaks: çıkış 1 ama çıktı çözülemezse yine engellenir', () => {
  assert.equal(gl({ durum: 1, cikti: 'bozuk' }).engel, true);
});

test('gitleaks: başka çıkış kodu veya hata fail-closed engeller', () => {
  for (const g of [{ durum: 2, cikti: '' }, { durum: null, cikti: '' }, { hata: true }, { durum: 126, cikti: '' }])
    assert.equal(gl(g).engel, true, JSON.stringify(g));
});

test('gitleaks yok: yerleşik tarama aynen sürer', () => {
  assert.equal(gl({ yok: true }, { stagedFark: () => SIRLI }).engel, true);
  assert.equal(gl({ yok: true }, { stagedFark: () => '+++ b/a.ts\n+const a = 1;' }).engel, false);
  assert.equal(gl(undefined, { stagedFark: () => SIRLI }).engel, true);
});

test('gitleaks temiz olsa da commit -a çalışma ağacı farkı yerleşik taramadan geçer', () => {
  const r = denetle(bash('git commit -am x'), { profilVar: true, stagedFark: () => '', calismaFark: () => SIRLI, gitleaksStaged: () => ({ durum: 0, cikti: '[]' }) });
  assert.equal(r.engel, true);
});

test('gitleaksStagedTara: sahte çalıştırıcı; ENOENT = yok, diğer hata = hata, çıkış kodu aktarılır', () => {
  const sonuc = (o) => () => o;
  assert.deepEqual(gitleaksStagedTara('/k', sonuc({ error: Object.assign(new Error('x'), { code: 'ENOENT' }) })), { yok: true });
  assert.deepEqual(gitleaksStagedTara('/k', sonuc({ error: Object.assign(new Error('x'), { code: 'EACCES' }) })), { hata: true });
  assert.deepEqual(gitleaksStagedTara('/k', sonuc({ status: 1, stdout: '[]' })), { durum: 1, cikti: '[]' });
  assert.deepEqual(gitleaksStagedTara('/k', sonuc({ status: null, signal: 'SIGKILL', stdout: '' })), { durum: null, cikti: '' });
  let cagri;
  gitleaksStagedTara('/k', (kom, args, opt) => { cagri = { kom, args, opt }; return { status: 0, stdout: '[]' }; });
  assert.equal(cagri.kom, 'gitleaks');
  for (const a of ['git', '--staged', '--redact', '--no-banner', '--ignore-gitleaks-allow', '--timeout', '--config', '--gitleaks-ignore-path'])
    assert.ok(cagri.args.includes(a), a);
  assert.equal(cagri.opt.env.GIT_WORK_TREE, '/k');
  assert.notEqual(cagri.opt.cwd, '/k');
  assert.ok(cagri.opt.timeout > 0);
});

test('gitleaksStagedTara: geçici gerçek depoda (varsa) sızıntı bulur, temizde geçer', { skip: spawnSync('gitleaks', ['version']).error ? 'gitleaks yok' : false }, () => {
  const d = mkdtempSync(join(tmpdir(), 'gk-gl-'));
  const git = (...a) => spawnSync('git', a, { cwd: d });
  git('init', '-q');
  writeFileSync(join(d, 'a.txt'), 'x=1\n');
  git('add', 'a.txt');
  assert.equal(gitleaksStagedTara(d).durum, 0);
  writeFileSync(join(d, 'd.txt'), `api_key = "${'Xk9fQ2mZp7LwR4vT8sNb3YhUj6Ad1GcE'}"\n`);
  git('add', 'd.txt');
  const g = gitleaksStagedTara(d);
  assert.equal(g.durum, 1);
  assert.ok(!g.cikti.includes('Xk9fQ2mZp7LwR4vT8sNb3YhUj6Ad1GcE'));
  rmSync(d, { recursive: true, force: true });
});

test('gitleaksStagedTara: satır içi gitleaks:allow, depo .gitleaksignore ve .gitleaks.toml allowlist sızıntıyı susturamaz', { skip: spawnSync('gitleaks', ['version']).error ? 'gitleaks yok' : false }, () => {
  const d = mkdtempSync(join(tmpdir(), 'gk-gl2-'));
  const git = (...a) => spawnSync('git', a, { cwd: d });
  git('init', '-q');
  writeFileSync(join(d, 'd.txt'), 'api_key = "Xk9fQ2mZp7LwR4vT8sNb3YhUj6Ad1GcE" // gitleaks:allow\n');
  git('add', 'd.txt');
  assert.equal(gitleaksStagedTara(d).durum, 1, 'gitleaks:allow');
  writeFileSync(join(d, '.gitleaksignore'), 'd.txt:generic-api-key:1\n');
  assert.equal(gitleaksStagedTara(d).durum, 1, '.gitleaksignore');
  writeFileSync(join(d, '.gitleaks.toml'), "[allowlist]\npaths = ['''d\\.txt''']\n");
  assert.equal(gitleaksStagedTara(d).durum, 1, '.gitleaks.toml');
  rmSync(d, { recursive: true, force: true });
});
