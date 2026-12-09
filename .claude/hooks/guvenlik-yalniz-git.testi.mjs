// guvenlik-yalniz-git.mjs testleri (komutlar çalıştırılmaz, yalnız metin denetlenir)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { izinliMi } from './guvenlik-yalniz-git.mjs';

const yol = fileURLToPath(new URL('./guvenlik-yalniz-git.mjs', import.meta.url));
const calistir = (girdi) => spawnSync('node', [yol], { input: girdi, encoding: 'utf8' });
const bash = (c) => JSON.stringify({ tool_name: 'Bash', tool_input: { command: c } });

test('izinli: salt okunur git diff/log/show/status', () => {
  for (const c of ['git diff master...HEAD', 'git log --oneline -5', 'git show HEAD:src/a.ts', 'git status --porcelain',
    'git diff --stat master...HEAD -- src/', 'git log --format=%h -3', "git log --format='%h %s' -2", 'git diff HEAD~1'])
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
  for (const c of ['git ls-files', 'git ls-files src/', 'git ls-files --cached -- src', 'git grep -n service_role', 'git grep -i -e foo -- src', 'git grep --count foo'])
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

test('9d: kaydedilmemiş değişiklik komutları serbest, eklenmemiş dosyayı okutan biçimler yasak', () => {
  for (const c of ['git diff --merge-base master', 'git diff --name-only --merge-base master', 'git diff --merge-base master -- src/', 'git status --porcelain'])
    assert.equal(izinliMi(c), true, c);
  for (const c of ['git ls-files -o', 'git ls-files --others', 'git diff --no-index /a /b', 'git diff --merge-base master --no-index /a /b', 'git grep --untracked foo', 'git grep --no-index foo'])
    assert.equal(izinliMi(c), false, c);
});

test('9d: status --ignored (yok sayılan/gizli dosya adlarını listeler) yasak; düz status serbest', () => {
  for (const c of ['git status --ignored', 'git status --porcelain --ignored', 'git status --ign', 'git status --porcelain=v2 --ignored=matching', 'git status -uall --ignored'])
    assert.equal(izinliMi(c), false, c);
  for (const c of ['git status', 'git status --porcelain', 'git status -uall', 'git status -s'])
    assert.equal(izinliMi(c), true, c);
});
