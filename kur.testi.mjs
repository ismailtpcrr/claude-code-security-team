// kur.mjs testleri: boş projeye kurulum, araç seçimi, var olan ayarları koruma, yeniden çalıştırma, hatalar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BETIK = fileURLToPath(new URL('./kur.mjs', import.meta.url));
const calistir = (...a) => spawnSync('node', [BETIK, ...a], { encoding: 'utf8' });
const icinde = (is) => { const k = mkdtempSync(join(tmpdir(), 'kur-')); try { is(k); } finally { rmSync(k, { recursive: true, force: true }); } };
const json = (k, y) => JSON.parse(readFileSync(join(k, y), 'utf8'));
const yaz = (k, y, x) => { mkdirSync(join(k, y, '..'), { recursive: true }); writeFileSync(join(k, y), typeof x === 'string' ? x : JSON.stringify(x)); };

test('boş proje: dört araç da kurulur; test dosyası ve kişisel ayar gitmez; kurulan betikler çalışır', () => icinde((k) => {
  const r = calistir(k);
  assert.equal(r.status, 0, r.stderr);
  for (const y of ['.claude/skills/guvenlik-turu/SKILL.md', '.claude/skills/guvenlik-bilgi/SKILL.md', '.claude/agents/guvenlik-liste.md', '.claude/settings.json',
    '.agents/skills/guvenlik-turu/SKILL.md', '.agents/agents/guvenlik-liste.md', '.agents/hooks.json', '.codex/agents/guvenlik-liste.toml', '.codex/hooks.json',
    '.opencode/agents/guvenlik-liste.md', '.opencode/plugins/guvenlik-turu.js', '.opencode/commands/guvenlik-turu.md', '.opencode/skills/guvenlik-turu/SKILL.md'])
    assert.ok(existsSync(join(k, y)), y);
  assert.ok(!readdirSync(k, { recursive: true }).some((y) => /testi\.mjs$|settings\.local|\.DS_Store/.test(y)));
  const kanca = spawnSync('node', [join(k, '.claude/hooks/guvenlik-diger-araclar.mjs'), 'agy'], { cwd: k, encoding: 'utf8',
    input: JSON.stringify({ conversationId: 'a', toolCall: { name: 'run_command', args: { CommandLine: 'node .claude/hooks/guvenlik-diger-araclar.mjs basla' } } }) });
  assert.equal(kanca.stdout, '{}');
  assert.match(spawnSync('node', ['.claude/skills/guvenlik-turu/scripts/baslat.mjs'], { cwd: k, encoding: 'utf8' }).stderr, /Kullanım/);
}));

test('araç seçimi: yalnız istenen klasörler', () => icinde((k) => {
  assert.equal(calistir(k, 'gemini').status, 0);
  assert.ok(existsSync(join(k, '.claude/skills/guvenlik-turu/SKILL.md')) && existsSync(join(k, '.agents/hooks.json')));
  assert.ok(!existsSync(join(k, '.codex')) && !existsSync(join(k, '.opencode')) && !existsSync(join(k, '.claude/settings.json')));
}));

test('araç seçimi (opencode): yalnız .claude çekirdeği ve .opencode kurulur; kullanıcı dosyaları korunur', () => icinde((k) => {
  yaz(k, 'opencode.json', { model: 'x' });
  yaz(k, '.opencode/agents/benim.md', 'dokunma');
  const r = calistir(k, 'opencode');
  assert.equal(r.status, 0, r.stderr);
  for (const y of ['.claude/skills/guvenlik-turu/SKILL.md', '.opencode/plugins/guvenlik-turu.js', '.opencode/agents/guvenlik-inceleyici.md',
    '.opencode/commands/guvenlik-turu.md', '.opencode/skills/guvenlik-turu/SKILL.md'])
    assert.ok(existsSync(join(k, y)), y);
  assert.ok(!existsSync(join(k, '.agents')) && !existsSync(join(k, '.codex')) && !existsSync(join(k, '.claude/settings.json')));
  assert.equal(readFileSync(join(k, '.opencode/agents/benim.md'), 'utf8'), 'dokunma');
  assert.deepEqual(json(k, 'opencode.json'), { model: 'x' });
  assert.match(r.stdout, /OpenCode/);
}));

test('var olan ayarlar korunur, eksikler eklenir; ikinci çalıştırma bir şey değiştirmez', () => icinde((k) => {
  yaz(k, '.claude/settings.json', { model: 'x', permissions: { allow: ['Bash(ls)'], deny: ['Read(benim)', 'Read(**/.env)'] } });
  yaz(k, '.agents/hooks.json', { benim: { Stop: [] } });
  yaz(k, '.codex/hooks.json', { hooks: { Stop: [1], PreToolUse: [{ matcher: 'Bash', hooks: [] }] } });
  yaz(k, '.claude/agents/benim.md', 'dokunma');
  const r = calistir(k);
  assert.equal(r.status, 0, r.stderr);
  const s = json(k, '.claude/settings.json');
  assert.equal(s.model, 'x');
  assert.deepEqual(s.permissions.allow, ['Bash(ls)']);
  assert.equal(s.permissions.deny[0], 'Read(benim)');
  assert.equal(s.permissions.deny.filter((d) => d === 'Read(**/.env)').length, 1);
  assert.ok(s.permissions.deny.includes('Read(**/*.pem)'));
  assert.deepEqual(Object.keys(json(k, '.agents/hooks.json')), ['benim', 'guvenlik-turu']);
  assert.equal(json(k, '.codex/hooks.json').hooks.PreToolUse.length, 2);
  assert.deepEqual(json(k, '.codex/hooks.json').hooks.Stop, [1]);
  assert.equal(readFileSync(join(k, '.claude/agents/benim.md'), 'utf8'), 'dokunma');
  const once = ['.claude/settings.json', '.agents/hooks.json', '.codex/hooks.json'].map((y) => readFileSync(join(k, y), 'utf8'));
  assert.doesNotMatch(calistir(k).stdout, /eklendi/);
  assert.deepEqual(['.claude/settings.json', '.agents/hooks.json', '.codex/hooks.json'].map((y) => readFileSync(join(k, y), 'utf8')), once);
}));

test('okunamayan ayar dosyasına dokunulmaz, söylenir, çıkış 1', () => icinde((k) => {
  yaz(k, '.claude/settings.json', '{ // yorum\n}');
  yaz(k, '.codex/hooks.json', { hooks: { PreToolUse: 'bozuk' } });
  const r = calistir(k);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /dokunulmadı.*\.claude\/settings\.json/);
  assert.match(r.stdout, /dokunulmadı.*\.codex\/hooks\.json/);
  assert.equal(readFileSync(join(k, '.claude/settings.json'), 'utf8'), '{ // yorum\n}');
}));

test('hatalar: klasör yok, bilinmeyen araç, deponun kendisi, sembolik bağ', () => icinde((k) => {
  for (const a of [[], [join(k, 'yok')], [k, 'baska'], [fileURLToPath(new URL('.', import.meta.url))]]) assert.equal(calistir(...a).status, 2, String(a));
  const dis = mkdtempSync(join(tmpdir(), 'dis-'));
  try {
    symlinkSync(dis, join(k, '.claude'));
    const r = calistir(k);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /sembolik bağ/);
    assert.deepEqual(readdirSync(dis), []);
  } finally { rmSync(dis, { recursive: true, force: true }); }
}));
