// guvenlik-tur-kapisi.mjs testleri (komutlar çalıştırılmaz, yalnız metin/yol denetlenir)
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { denetle } from './guvenlik-tur-kapisi.mjs';

const KOK = '/proj';
const bash = (c) => ({ tool_name: 'Bash', tool_input: { command: c } });
const yaz = (arac, p) => ({ tool_name: arac, tool_input: { file_path: p } });
const izin = (g) => denetle(g, KOK).engel === false;

const yol = fileURLToPath(new URL('./guvenlik-tur-kapisi.mjs', import.meta.url));
const calistir = (girdi, env = {}) => spawnSync('node', [yol], { input: girdi, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: KOK, ...env } });

test('Bash izinli: salt okur git, gizle.mjs, npm audit --json', () => {
  for (const c of ['git diff --name-only master...HEAD', 'git log --name-only --grep=security --grep=auth -i', 'git show HEAD:src/a.ts', 'git status --porcelain',
    'git ls-files', 'git ls-files src', 'git grep -l -w -e foo -e bar', 'git rev-parse HEAD', 'git symbolic-ref refs/remotes/origin/HEAD',
    'node .claude/skills/guvenlik-turu/scripts/gizle.mjs .claude/guvenlik/raporlar/2026-12-05-tam.md',
    'node .claude/skills/guvenlik-turu/scripts/gizle.mjs .claude/guvenlik/raporlar/2026-12-05-tam-calisma/is-1.md',
    'npm audit --json'])
    assert.equal(izin(bash(c)), true, c);
});

test('Bash yasak: proje komutları, yazan git, veritabanı araçları', () => {
  for (const c of ['npm run check:backend', 'npm test', 'npm audit', 'npm audit --json --fix', 'npm audit fix', 'psql postgresql://u@h/db',
    'npx supabase db push --linked', 'npx supabase link', 'git commit -m x', 'git push', 'git add .', 'git ls-files -o', 'git grep -O foo',
    'git symbolic-ref HEAD refs/heads/x', 'git diff --output=a', 'git diff > a', 'git log; rm x', 'rm x', 'ls', 'cat a', 'node x.mjs', ''])
    assert.equal(izin(bash(c)), false, c);
});

test('Bash yasak: gizle.mjs yalnız raporlar altındaki dosya için', () => {
  for (const c of ['node .claude/skills/guvenlik-turu/scripts/gizle.mjs src/a.ts', 'node .claude/skills/guvenlik-turu/scripts/gizle.mjs',
    'node .claude/skills/guvenlik-turu/scripts/gizle.mjs .claude/guvenlik/raporlar/../../../src/a.ts', 'node .claude/skills/guvenlik-turu/scripts/gizle.mjs /etc/passwd',
    'node .claude/skills/guvenlik-turu/scripts/gizle.mjs .claude/guvenlik/raporlar/a.md b.md', 'node .claude/skills/guvenlik-turu/scripts/gizle.mjs .claude/guvenlik/profil.md',
    'node --eval=x .claude/skills/guvenlik-turu/scripts/gizle.mjs .claude/guvenlik/raporlar/a.md', 'node .claude/skills/guvenlik-turu/scripts/gizle.mjs .claude/guvenlik/raporlar/a.md > x',
    'node .claude/skills/guvenlik-turu/scripts/gizle.mjs .claude/guvenlik/raporlar/a.md; rm x'])
    assert.equal(izin(bash(c)), false, c);
});

test('oy-say.mjs: yalnız raporlar altındaki 2-4 dosyayla', () => {
  const B = 'node .claude/skills/guvenlik-turu/scripts/oy-say.mjs';
  const R = '.claude/guvenlik/raporlar/2026-12-15-dal-calisma';
  for (const c of [`${B} ${R}/aday-1.md ${R}/dogrulama-1-1.md`, `${B} ${R}/aday-1.md ${R}/dogrulama-1-1.md ${R}/dogrulama-1-2.md`,
    `${B} ${R}/aday-1.md ${R}/dogrulama-1-1.md ${R}/dogrulama-1-2.md ${R}/dogrulama-1-3.md`])
    assert.equal(izin(bash(c)), true, c);
  for (const c of [B, `${B} ${R}/aday-1.md`, `${B} src/a.ts ${R}/dogrulama-1-1.md`, `${B} ${R}/aday-1.md ${R}/../../../../.env`,
    `${B} ${R}/aday-1.md ${R}/d1.md ${R}/d2.md ${R}/d3.md ${R}/d4.md`, `${B} ${R}/aday-1.md ${R}/d1.md > x`, `${B} ${R}/aday-1.md /etc/passwd`])
    assert.equal(izin(bash(c)), false, c);
});

test('Write: raporlar klasörünün .gitignore dosyası yazılabilir (raporlar commit\'e girmesin)', () => {
  assert.equal(izin(yaz('Write', '/proj/.claude/guvenlik/raporlar/.gitignore')), true);
  assert.equal(izin(yaz('Write', '/proj/.gitignore')), false);
});

test('Write/Edit/MultiEdit yalnız raporlar altı ve profil.md', () => {
  for (const arac of ['Write', 'Edit', 'MultiEdit']) {
    for (const p of ['/proj/.claude/guvenlik/raporlar/a.md', '/proj/.claude/guvenlik/raporlar/x-calisma/is-1.md', '/proj/.claude/guvenlik/profil.md',
      '.claude/guvenlik/raporlar/a.md', '.claude/guvenlik/profil.md'])
      assert.equal(izin(yaz(arac, p)), true, `${arac} ${p}`);
    for (const p of ['/proj/src/a.ts', '/proj/.claude/settings.json', '/proj/.claude/hooks/guvenlik-tur-kapisi.mjs', '/proj/.claude/guvenlik/baska.md',
      '/proj/.claude/guvenlik/raporlar/../../../src/a.ts', '/proj/.claude/guvenlik/raporlar', '/proj/.claude/guvenlik/raporlar-x/a.md', '/proj/.claude/guvenlik/profil.md.bak',
      '/etc/passwd', '../x.md', '', undefined, null])
      assert.equal(izin(yaz(arac, p)), false, `${arac} ${p}`);
  }
});

test('NotebookEdit ve dize olmayan girdiler engellenir', () => {
  assert.equal(izin({ tool_name: 'NotebookEdit', tool_input: { notebook_path: '/proj/.claude/guvenlik/raporlar/a.ipynb' } }), false);
  assert.equal(izin({ tool_name: 'Bash', tool_input: {} }), false);
  assert.equal(izin({ tool_name: 'Bash' }), false);
  assert.equal(izin({}), false);
});

test('eşleşmeyen araçlar (Read, Grep, Glob) hook tarafından engellenmez', () => {
  for (const a of ['Read', 'Grep', 'Glob']) assert.equal(izin({ tool_name: a, tool_input: {} }), true, a);
});

test('CLI: izinli exit 0, yasak exit 2 + sebep', () => {
  assert.equal(calistir(JSON.stringify(bash('git status --porcelain'))).status, 0);
  const r = calistir(JSON.stringify(bash('npm run check:backend')));
  assert.equal(r.status, 2);
  assert.ok(r.stderr.length > 0);
  assert.equal(calistir(JSON.stringify(yaz('Write', '/proj/.claude/guvenlik/raporlar/a.md'))).status, 0);
  assert.equal(calistir(JSON.stringify(yaz('Write', '/proj/src/a.ts'))).status, 2);
});

test('CLI: bozuk JSON, boş girdi ve eksik araç adı güvenlik için engellenir (exit 2)', () => {
  for (const girdi of ['{bozuk', '', '{}', JSON.stringify({ tool_input: {} })]) {
    const r = calistir(girdi);
    assert.equal(r.status, 2, girdi);
    assert.ok(r.stderr.length > 0, girdi);
  }
});

test('Agent/Task: yalnız beş güvenlik ajanı; başka ad reddedilir', () => {
  for (const arac of ['Agent', 'Task']) {
    for (const t of ['guvenlik-tanici', 'guvenlik-harita', 'guvenlik-inceleyici', 'guvenlik-dogrulayici', 'guvenlik-liste'])
      assert.equal(izin({ tool_name: arac, tool_input: { subagent_type: t } }), true, `${arac} ${t}`);
    for (const t of ['general-purpose', 'Explore', '', undefined, null, 'guvenlik-x', 'guvenlik-yok', 'guvenlik-uyum'])
      assert.equal(izin({ tool_name: arac, tool_input: { subagent_type: t } }), false, `${arac} ${t}`);
    assert.equal(izin({ tool_name: arac, tool_input: {} }), false, `${arac} boş`);
  }
});

test('tur kapısı merge-base farkını ve porcelain durumunu serbest bırakır, eklenmemiş dosya yollarını yasaklar', () => {
  for (const c of ['git diff --merge-base master -- yok/a.ts', 'git diff --name-only --merge-base master', 'git status --porcelain'])
    assert.equal(izin(bash(c)), true, c);
  for (const c of ['git ls-files -o', 'git ls-files --others', 'git diff --no-index /a /b', 'git grep --untracked foo', 'git diff --merge-base master > x'])
    assert.equal(izin(bash(c)), false, c);
});

test('eklenmemiş dosyalar: yalnız `git ls-files --others --exclude-standard` tam biçimi serbest', () => {
  assert.equal(izin(bash('git ls-files --others --exclude-standard')), true);
  assert.equal(izin(bash('  git ls-files --others --exclude-standard  ')), true);
  for (const c of ['git ls-files --others', 'git ls-files -o --exclude-standard', 'git ls-files --others --exclude-standard --ignored',
    'git ls-files --others --exclude-standard -i', 'git ls-files --others --exclude-standard -- .env', 'git ls-files --exclude-standard --others',
    'git ls-files --others --exclude-standard > x', 'git ls-files --others --exclude-standard; cat a'])
    assert.equal(izin(bash(c)), false, c);
});

test('tur kapısı status --ignored komutunu engeller', () => {
  for (const c of ['git status --ignored', 'git status --porcelain --ignored'])
    assert.equal(izin(bash(c)), false, c);
});

test('Bash: agent_type hiçbir ajana istisna sağlamaz', () => {
  const k = 'node --test --test-reporter=dot test/a.testi.mjs';
  const girdi = (agent_type, komut = k) => ({ tool_name: 'Bash', agent_type, agent_id: 'a1', tool_input: { command: komut } });
  for (const t of ['guvenlik-yok', undefined, '', 'guvenlik-inceleyici', 'guvenlik-inceleyici-x'])
    assert.equal(izin(girdi(t)), false, String(t));
  assert.equal(izin(girdi('guvenlik-dogrulayici', 'node baslat.mjs')), false, 'rastgele node betiği');
  assert.equal(izin(girdi('guvenlik-inceleyici', 'git status --porcelain')), true, 'izinli git');
});

test('engel mesajları beş ajanı sayar', () => {
  const s = denetle({ tool_name: 'Agent', tool_input: { subagent_type: 'general-purpose' } }, KOK).sebep;
  for (const a of ['guvenlik-tanici', 'guvenlik-harita', 'guvenlik-inceleyici', 'guvenlik-dogrulayici', 'guvenlik-liste']) assert.ok(s.includes(a), a);
});

test('gitleaks yalnız tam komut biçimi ve raporlar altı yol ile serbest', () => {
  const on = 'gitleaks git --redact --ignore-gitleaks-allow --report-format json --report-path';
  for (const c of [`${on} .claude/guvenlik/raporlar/2026-12-07-tam-calisma/gitleaks.json`, `${on} .claude/guvenlik/raporlar/g.json`])
    assert.equal(izin(bash(c)), true, c);
  for (const c of [`${on} /private/tmp/x/gitleaks.json`, `${on} gitleaks.json`, `${on} .claude/guvenlik/raporlar/../../x.json`,
    `${on} .claude/guvenlik/raporlar/`, `${on} -`, `${on} .claude/guvenlik/raporlar/g.json --no-git`, `${on} .claude/guvenlik/raporlar/g.json extra`,
    `${on} .claude/guvenlik/raporlar/g.json; rm x`, `${on} .claude/guvenlik/raporlar/g.json > x`, `${on} $HOME/a.json`,
    `${on} .claude/guvenlik/raporlar/*.json`,
    'gitleaks dir --redact --report-format json --report-path .claude/guvenlik/raporlar/g.json',
    'gitleaks git --redact --report-format json --report-path .claude/guvenlik/raporlar/g.json',
    'gitleaks git --report-format json --report-path .claude/guvenlik/raporlar/g.json',
    'gitleaks git --redact --report-format json --report-path .claude/guvenlik/raporlar/g.json --config x',
    'gitleaks git --redact --report-format csv --report-path .claude/guvenlik/raporlar/g.json',
    'gitleaks git --redact --report-path .claude/guvenlik/raporlar/g.json --report-format json',
    'gitleaks git --staged --redact --report-format json --report-path .claude/guvenlik/raporlar/g.json',
    'gitleaks git', 'gitleaks', 'gitleaks detect --redact --report-format json --report-path .claude/guvenlik/raporlar/g.json',
    'npx gitleaks git --redact --report-format json --report-path .claude/guvenlik/raporlar/g.json'])
    assert.equal(izin(bash(c)), false, c);
});

test('gitleaks rapor yolu kök çözülerek denetlenir (sembolik bağ ile dışarı kaçış yok)', () => {
  const d = mkdtempSync(join(tmpdir(), 'gk-kapi-'));
  mkdirSync(join(d, '.claude/guvenlik/raporlar'), { recursive: true });
  mkdirSync(join(d, 'disari'));
  symlinkSync(join(d, 'disari/x.json'), join(d, '.claude/guvenlik/raporlar/g.json'));
  writeFileSync(join(d, 'disari/x.json'), '');
  const c = (n) => `gitleaks git --redact --ignore-gitleaks-allow --report-format json --report-path .claude/guvenlik/raporlar/${n}`;
  assert.equal(denetle(bash(c('g.json')), d).engel, true);
  assert.equal(denetle(bash(c('h.json')), d).engel, false);
  rmSync(d, { recursive: true, force: true });
});

test('baslat.mjs: kapsam + düzey (+ dal için ana dal) ya da denetle <raporlar altı klasör>', () => {
  const B = 'node .claude/skills/guvenlik-turu/scripts/baslat.mjs';
  for (const a of ['dal hafif', 'tam derin', 'src/api hafif', 'dal derin origin/main', 'dal hafif main', 'devam', 'commit derin', 'dal derin --klasor src/api',
    'dal derin origin/main --klasor src', 'commit hafif --klasor web', 'urun .claude/guvenlik/raporlar/a prompts/sistem.md',
    'denetle .claude/guvenlik/raporlar/2026-12-16-0905-tam', 'urun .claude/guvenlik/raporlar/a src/test', "urun .claude/guvenlik/raporlar/a tests 'app/(x)/test'"])
    assert.equal(izin(bash(`${B} ${a}`)), true, a);
  for (const a of ['', 'dal', 'dal orta', 'dal hafif main fazla', '../x hafif', '/etc hafif', '-x hafif', 'src/../.. hafif',
    'dal hafif -rf', 'dal hafif --output=x', 'tam derin --klasor src', 'dal derin --klasor', 'dal derin --klasor ../x', 'dal derin --klasor /etc',
    'commit derin main', 'dal --klasor src', 'dal derin --klasor src main', 'tam hafif main', 'denetle', 'denetle src/x', 'denetle .claude/guvenlik/raporlar/../x',
    'denetle .claude/guvenlik/raporlar/a fazla', 'devam x', 'devam hafif', 'urun', 'urun .claude/guvenlik/raporlar/a', 'urun src tests',
    'urun .claude/guvenlik/raporlar/a ../x', 'urun .claude/guvenlik/raporlar/a /etc', 'urun .claude/guvenlik/raporlar/a -x'])
    assert.equal(izin(bash(`${B} ${a}`.trim())), false, a);
});

test('adaylar.mjs, kapsam-say.mjs ve rapor.mjs: yalnız tek raporlar altı klasörle', () => {
  for (const b of ['adaylar.mjs', 'kapsam-say.mjs', 'rapor.mjs']) {
    const B = `node .claude/skills/guvenlik-turu/scripts/${b}`;
    assert.equal(izin(bash(`${B} .claude/guvenlik/raporlar/2026-12-16-0905-tam`)), true, b);
    for (const a of ['', 'src', '.claude/guvenlik/raporlar/../x', '.claude/guvenlik/raporlar/a .claude/guvenlik/raporlar/b', '/tmp/x'])
      assert.equal(izin(bash(`${B} ${a}`.trim())), false, `${b} ${a}`);
  }
});

test('Write: Türkçe adlı proje klasöründe yolun Unicode biçimi (NFD/NFC) fark etmez; dışarısı yine yasak (N4)',
  { skip: process.platform !== 'darwin' && 'yalnız macOS: APFS biçime duyarsız' }, (t) => {
    const ust = mkdtempSync(join(tmpdir(), 'kapi-'));
    t.after(() => rmSync(ust, { recursive: true, force: true }));
    const kok = join(ust, 'Güvenlik Ödev'.normalize('NFC'));
    mkdirSync(join(kok, '.claude/guvenlik/raporlar/t'), { recursive: true });
    const nfd = (p) => p.normalize('NFD');
    const hedef = join(kok, '.claude/guvenlik/raporlar/t/is-1.md');
    assert.equal(denetle(yaz('Write', nfd(hedef)), kok).engel, false);
    assert.equal(denetle(yaz('Write', hedef), nfd(kok)).engel, false);
    assert.equal(denetle(yaz('Write', nfd(join(kok, '.claude/guvenlik/profil.md'))), kok).engel, false);
    assert.equal(denetle(yaz('Write', nfd(join(kok, 'src/a.ts'))), kok).engel, true);
    assert.equal(denetle(yaz('Write', nfd(join(ust, 'baska/.claude/guvenlik/raporlar/x.md'))), kok).engel, true);
  });

test('baslat.mjs: adında boşluk ya da özel karakter olan klasör tırnakla verilebilir', () => {
  const B = 'node .claude/skills/guvenlik-turu/scripts/baslat.mjs';
  for (const c of [`${B} "src/iki kelime" hafif`, `${B} 'app/(grup)' derin`]) assert.equal(izin(bash(c)), true, c);
  for (const c of [`${B} src/iki kelime hafif`, `${B} {src,dal} hafif`, `${B} "../x" hafif`]) assert.equal(izin(bash(c)), false, c);
});

test('git -C: kapıda da yalnız proje kökü', () => {
  const k = mkdtempSync(join(tmpdir(), 'kapi-c-'));
  try {
    const engel = (command) => denetle({ tool_name: 'Bash', tool_input: { command } }, k).engel;
    assert.equal(engel(`git -C ${k} log --oneline -3`), false);
    assert.equal(engel(`git -C ${k} rev-parse HEAD`), false);
    assert.equal(engel('git -C /tmp log --oneline -3'), true);
    assert.equal(engel(`git -C ${k} show HEAD:.env`), true);
  } finally { rmSync(k, { recursive: true, force: true }); }
});
