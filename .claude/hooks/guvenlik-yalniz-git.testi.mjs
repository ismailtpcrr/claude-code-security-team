// guvenlik-yalniz-git.mjs testleri (komutlar çalıştırılmaz, yalnız metin denetlenir)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { izinliMi } from './guvenlik-yalniz-git.mjs';

const yol = fileURLToPath(new URL('./guvenlik-yalniz-git.mjs', import.meta.url));
const calistir = (girdi) => spawnSync('node', [yol], { input: girdi, encoding: 'utf8' });
const bash = (c) => JSON.stringify({ tool_name: 'Bash', tool_input: { command: c } });

test('izinli: salt okunur git diff/log/show/status', () => {
  for (const c of ['git diff --name-only master...HEAD', 'git log --oneline -5', 'git show HEAD:src/a.ts', 'git status --porcelain',
    'git diff --stat master...HEAD -- src/', 'git log --format=%h -3', "git log --format='%h %s' -2", 'git diff HEAD~1 -- src/a.ts'])
    assert.equal(izinliMi(c), true, c);
});

test('yasak: git dışı ve yazan git komutları', () => {
  for (const c of ['rm x', 'touch x', 'git commit -m x', 'git push', 'git checkout .', 'git add .',
    'git -c core.pager=sh diff', 'git -C /tmp diff', 'GIT_EXTERNAL_DIFF=sh git diff', 'git', 'git diffx', ''])
    assert.equal(izinliMi(c), false, c);
});

test('yasak: zincir, yönlendirme, boru, alt kabuk', () => {
  for (const c of ['git diff > a.txt', 'git log; rm x', 'git status && touch x', 'git diff | sh', 'echo $(cat .env)',
    'git log || rm x', 'git diff < a', 'git show `id`', 'git diff $(id)', 'git log\nrm x', 'git diff &', 'git log ${HOME}', 'git diff a\\>b'])
    assert.equal(izinliMi(c), false, JSON.stringify(c));
});

test('yasak: dosya yazan / dış komut çalıştıran / depo dışını okuyan git seçenekleri', () => {
  for (const c of ['git diff --output=a.txt', 'git log --output a.txt', 'git diff --outp=a.txt', 'git diff "--output"=a.txt',
    'git diff --ext-diff', 'git show --textconv HEAD:a', 'git diff --no-index /a /b'])
    assert.equal(izinliMi(c), false, c);
});

test('izinli: git ls-files ve git grep (P2Ö)', () => {
  for (const c of ['git ls-files', 'git ls-files src/', 'git ls-files --cached -- src', 'git grep -l service_role', 'git grep -i -e foo -- yok/a.ts', 'git grep --count foo'])
    assert.equal(izinliMi(c), true, c);
});

test('yasak: ls-files/grep tehlikeli seçenekleri', () => {
  for (const c of ['git ls-files -o', 'git ls-files --others', 'git ls-files --oth', 'git ls-files -oi', 'git ls-files --others --exclude-standard',
    'git grep -O foo', 'git grep -Osh foo', 'git grep -nO foo', 'git grep --open-files-in-pager=sh foo', 'git grep --open foo', 'git grep --untracked foo',
    'git grep --no-exclude-standard foo', 'git grep --no-index foo', 'git grep "--untracked" foo'])
    assert.equal(izinliMi(c), false, c);
});

test('ek alt komutlar: rev-parse serbest, symbolic-ref yalnız okuma biçimi', () => {
  const ek = ['rev-parse', 'symbolic-ref'];
  for (const c of ['git rev-parse HEAD', 'git symbolic-ref refs/remotes/origin/HEAD', 'git symbolic-ref --short refs/remotes/origin/HEAD', 'git symbolic-ref -q HEAD'])
    assert.equal(izinliMi(c, ek), true, c);
  for (const c of ['git symbolic-ref HEAD refs/heads/x', 'git symbolic-ref -d HEAD', 'git symbolic-ref --delete HEAD', 'git symbolic-ref -m x HEAD', 'git symbolic-ref', 'git symbolic-ref --short'])
    assert.equal(izinliMi(c, ek), false, c);
  assert.equal(izinliMi('git rev-parse HEAD'), false, 'varsayılanda rev-parse yok');
});

test('yasak: dize olmayan girdi', () => {
  for (const c of [undefined, null, 42, ['git', 'diff']]) assert.equal(izinliMi(c), false, String(c));
});

test('CLI: izinli komut exit 0, yasak komut exit 2 + sebep', () => {
  assert.equal(calistir(bash('git status --porcelain')).status, 0);
  const r = calistir(bash('touch x'));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /yalnız git diff\/log\/show\/status\/ls-files\/grep/);
});

test('CLI: bozuk JSON ve eksik komut güvenlik için engellenir (exit 2)', () => {
  for (const girdi of ['{bozuk', '', '{}', JSON.stringify({ tool_input: {} })]) {
    const r = calistir(girdi);
    assert.equal(r.status, 2, girdi);
    assert.ok(r.stderr.length > 0, girdi);
  }
});

test('kaydedilmemiş değişiklik komutları serbest, eklenmemiş dosyayı okutan biçimler yasak', () => {
  for (const c of ['git diff --merge-base master -- yok/a.ts', 'git diff --name-only --merge-base master', 'git status --porcelain'])
    assert.equal(izinliMi(c), true, c);
  for (const c of ['git ls-files -o', 'git ls-files --others', 'git diff --no-index /a /b', 'git diff --merge-base master --no-index /a /b', 'git grep --untracked foo', 'git grep --no-index foo'])
    assert.equal(izinliMi(c), false, c);
});

test('status --ignored (yok sayılan/gizli dosya adlarını listeler) yasak; düz status serbest', () => {
  for (const c of ['git status --ignored', 'git status --porcelain --ignored', 'git status --ign', 'git status --porcelain=v2 --ignored=matching', 'git status -uall --ignored'])
    assert.equal(izinliMi(c), false, c);
  for (const c of ['git status', 'git status --porcelain', 'git status -uall', 'git status -s'])
    assert.equal(izinliMi(c), true, c);
});

test('gizli dosya: argümanında gizli dosya yolu geçen git komutu yasak', () => {
  for (const c of ['git show HEAD:.env', 'git show HEAD:config/prod.env', 'git diff -- secrets/a.pem', 'git log -p -- id_rsa',
    'git grep x -- .env.local', 'git show :.env', 'git show HEAD~1:certs/b.KEY', 'git log -p -- app/firebase-credentials.json',
    'git diff HEAD -- "deploy/service-account-prod.json"', 'git grep -e foo HEAD -- keys/k.p8', 'git show HEAD:a/b/store.jks',
    'git grep -f .env', 'git grep -f.env x', 'git grep --file=a/.env', 'git grep -nf .env', 'git ls-files .env'])
    assert.equal(izinliMi(c), false, c);
});

test('gizli dosya: arama kalıbı ve normal yollar serbest', () => {
  for (const c of ['git show HEAD:src/a.ts', 'git grep -l process.env', 'git grep -n -e process.env -- yok/a.ts', 'git grep -il .pem',
    'git diff master...HEAD -- src/a.ts', 'git log --format=%h -3', 'git show HEAD:src/env.ts', 'git show HEAD:docs/keys.md', 'git diff -- src/environment.ts'])
    assert.equal(izinliMi(c), true, c);
});

test('gizli dosya desenleri settings.json okuma yasak listesiyle aynı', () => {
  const ayar = JSON.parse(readFileSync(new URL('../settings.json', import.meta.url), 'utf8'));
  const desenler = ayar.permissions.deny.filter((d) => d.startsWith('Read(**/')).map((d) => d.slice('Read(**/'.length, -1));
  assert.ok(desenler.length >= 16, 'liste okunamadı');
  for (const d of desenler) {
    const ornek = d.replaceAll('*', 'x');
    assert.equal(izinliMi(`git show HEAD:dizin/${ornek}`), false, ornek);
  }
});

test('kabuk açılımı: tırnaksız süslü parantez, joker ve parantez yasak; tek tırnak içinde düz karakterdir', () => {
  for (const c of ['git diff {--output=x,HEAD}', 'git show HEAD:.e{nv,x}', 'git grep {-Oid,foo}', 'git diff -- src/*.ts', 'git diff -- src/[id].ts',
    'git diff -- "src/$id.ts"', "git diff -- 'src/a.ts", 'git log ~/x', 'git log #x', "git diff '--output=x' HEAD -- a.ts"])
    assert.equal(izinliMi(c), false, c);
  for (const c of ["git diff main -- 'src/$id.ts'", "git show HEAD:'app/(grup)/[id]/page.tsx'", "git diff main -- 'src/ödeme formu.ts'", "git grep -l 'a|b'"])
    assert.equal(izinliMi(c), true, c);
});

test('içerik basan komut yalnız adı verilen dosyalar için (izlenen .env içeriği basılmasın)', () => {
  const kok = fileURLToPath(new URL('..', import.meta.url));
  for (const c of ['git show HEAD', 'git show abc123 -- .', 'git show abc123 -- hooks', 'git show abc123 -- yok/', 'git diff main', 'git diff --stat -p main',
    'git log -p -3', 'git log -L1,3:.env', 'git grep -n sifre', 'git grep sifre HEAD', "git diff main -- '*.ts'", "git diff main -- ':(glob)**'", 'git show HEAD:', "git diff -- '.e[n]v'"])
    assert.equal(izinliMi(c, [], kok), false, c);
  for (const c of ['git show abc123 -- hooks/guvenlik-yalniz-git.mjs', 'git show --stat abc123', 'git show HEAD:hooks/a.mjs', 'git log -p -3 -- src/a.ts', 'git grep -l sifre', 'git diff main -- silinmis/a.ts'])
    assert.equal(izinliMi(c, [], kok), true, c);
});

test('git -C: yalnız proje kökünü gösterirse serbest, öteki kurallar aynen geçerli', () => {
  const kok = mkdtempSync(join(tmpdir(), 'yg-'));
  try {
    mkdirSync(join(kok, 'alt'));
    writeFileSync(join(kok, 'a.ts'), 'x\n');
    symlinkSync(tmpdir(), join(kok, 'bag'));
    const d = (c, cwd = kok) => izinliMi(c, [], cwd, kok);
    for (const c of [`git -C ${kok} show abc123 -- a.ts`, `git -C '${kok}' log --oneline -5`, `git -C ${kok}/ status`, 'git -C . diff -- a.ts',
      `git -C ${kok}/alt/.. ls-files`])
      assert.equal(d(c), true, c);
    // Kabuk alt klasördeyken de -C kökü gösterir; yollar kökten çözülür.
    assert.equal(d(`git -C ${kok} diff -- a.ts`, join(kok, 'alt')), true);
    assert.equal(d(`git -C ${kok} diff -- alt`, join(kok, 'alt')), false, 'klasör yine yasak');
    assert.equal(d('git -C . diff -- a.ts', join(kok, 'alt')), false, '. burada kök değil');
    for (const c of ['git -C /tmp log', `git -C ${kok}/.. log`, `git -C ${kok}/alt log`, `git -C ${kok}/bag log`, `git -C ${kok}/yok log`,
      `git -C ${kok} -C /tmp log`, `git -C ${kok} -c core.pager=sh log`, `git -C${kok} log`, 'git -C', `git -C ${kok}`,
      `git -C ${kok} show HEAD:.env`, `git -C ${kok} show abc123`, `git -C ${kok} diff -- alt`, `git -C ${kok} commit -m x`,
      `git -C ${kok} diff --output=x -- a.ts`, `git -C ${kok} ls-files -o`, `git -C ${kok} log; rm x`, `git --git-dir=/tmp/.git log`])
      assert.equal(d(c), false, c);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('CLI: git -C proje kökünü CLAUDE_PROJECT_DIR ile tanır', () => {
  const kok = mkdtempSync(join(tmpdir(), 'yg-'));
  try {
    const env = { ...process.env, CLAUDE_PROJECT_DIR: kok };
    const c = (komut) => spawnSync('node', [yol], { input: bash(komut), encoding: 'utf8', env }).status;
    assert.equal(c(`git -C ${kok} log --oneline -3`), 0);
    assert.equal(c('git -C /tmp log --oneline -3'), 2);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test('(S7) profilde gizli yazılan dosyanın içeriği git ile de okunamaz; profil okunamıyorsa engellenir', () => {
  const kok = mkdtempSync(join(tmpdir(), 'git-'));
  try {
    mkdirSync(join(kok, '.claude/guvenlik'), { recursive: true });
    const dene = (c, cwd = kok) => spawnSync('node', [yol], { input: bash(c), cwd, env: { ...process.env, CLAUDE_PROJECT_DIR: kok }, encoding: 'utf8' }).status;
    assert.equal(dene('git show HEAD:sirlar/prod.txt'), 0, 'profil yok');
    writeFileSync(join(kok, '.claude/guvenlik/profil.md'), '# P\n\n## Gizli dosyalar\n- `sirlar/` — anahtarlar\n- `*.gizli`\n\n## Kapsam dışı\n- `ornek/`\n');
    mkdirSync(join(kok, 'web'));
    for (const c of ['git show HEAD:sirlar/prod.txt', 'git diff main -- sirlar/prod.txt', 'git grep -n x -- a/b.gizli', "git log -p -- 'sirlar/prod.txt'", 'git show HEAD:sirlar', 'git show HEAD:./sirlar/prod.txt'])
      assert.equal(dene(c), 2, c);
    assert.equal(dene('git diff main -- ../sirlar/prod.txt', join(kok, 'web')), 2, 'alt klasörden');
    for (const c of ['git show HEAD:src/a.ts', 'git diff main -- ornek/a.ts', 'git grep -l sirlar', 'git diff --name-only main']) assert.equal(dene(c), 0, c);
    rmSync(join(kok, '.claude/guvenlik/profil.md'));
    mkdirSync(join(kok, '.claude/guvenlik/profil.md'));
    assert.equal(dene('git show HEAD:src/a.ts'), 2, 'profil okunamıyor');
  } finally { rmSync(kok, { recursive: true, force: true }); }
});
