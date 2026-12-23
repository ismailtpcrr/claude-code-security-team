// guvenlik-diger-araclar.mjs testleri: Antigravity ve Codex girdileri (alan adları resmî belgelerden), tur öncesi/sonrası, bağlantı dosyaları.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DEPO = fileURLToPath(new URL('../..', import.meta.url));
const BASLA = 'node .claude/hooks/guvenlik-diger-araclar.mjs basla';

function proje() {
  const kok = realpathSync(mkdtempSync(join(tmpdir(), 'gda-')));
  mkdirSync(join(kok, '.claude'));
  cpSync(join(DEPO, '.claude/hooks'), join(kok, '.claude/hooks'), { recursive: true });
  mkdirSync(join(kok, 'src'));
  writeFileSync(join(kok, 'src/a.ts'), 'x();\n');
  writeFileSync(join(kok, '.env'), 'A=1\n');
  symlinkSync(join(kok, '.env'), join(kok, 'src/duz.txt'));
  symlinkSync('/etc/hosts', join(kok, 'src/dis.txt'));
  return kok;
}
const agy = (name, args, ek = {}) => ['agy', { toolCall: { id: 't', name, args }, conversationId: 'alt', rootConversationId: 'ana', ...ek }];
const cx = (tool_name, tool_input, ek = {}) => ['codex', { session_id: 'ana', hook_event_name: 'PreToolUse', tool_name, tool_input, ...ek }];

function gonder(kok, [arac, girdi]) {
  const r = spawnSync('node', [join(kok, '.claude/hooks/guvenlik-diger-araclar.mjs'), arac], { cwd: kok, encoding: 'utf8', input: typeof girdi === 'string' ? girdi : JSON.stringify({ cwd: kok, ...girdi }) });
  assert.equal(r.status, 0, r.stderr); // agy yalnız çıkış 0 + JSON'u karar sayar
  const j = r.stdout ? JSON.parse(r.stdout) : {};
  return j.decision ?? j.hookSpecificOutput?.permissionDecision ?? 'gecer';
}
const icinde = (is) => { const kok = proje(); try { is(kok); } finally { rmSync(kok, { recursive: true, force: true }); } };

test('tur yokken hiçbir işe karışmaz ve iz bırakmaz', () => icinde((kok) => {
  for (const g of [agy('run_command', { CommandLine: 'npm test && rm x' }), agy('write_file', { Path: 'src/a.ts' }), cx('Bash', { command: 'npm install' }), cx('apply_patch', { command: '*** Update File: src/a.ts' })])
    assert.equal(gonder(kok, g), 'gecer');
  assert.ok(!existsSync(join(kok, '.claude/guvenlik/etkin')));
}));

test('basla: kanca çalışmadıysa KORUMA KAPALI ve çıkış 1; çalıştıysa AÇIK', () => icinde((kok) => {
  const calistir = () => spawnSync('node', ['.claude/hooks/guvenlik-diger-araclar.mjs', 'basla'], { cwd: kok, encoding: 'utf8' });
  assert.equal(calistir().status, 1);
  assert.match(calistir().stdout, /KORUMA KAPALI/);
  assert.equal(gonder(kok, agy('run_command', { CommandLine: BASLA })), 'gecer');
  assert.equal(calistir().status, 0);
  assert.match(calistir().stdout, /KORUMA AÇIK/);
}));

for (const [ad, komut, yaz, ajan] of [
  ['agy', (c, ek) => agy('run_command', { CommandLine: c }, ek), (y) => agy('write_file', { Path: y, Content: 'x' }), (a) => agy('invoke_subagent', { Subagents: [{ TypeName: a, Prompt: 'x' }] })],
  ['codex', (c, ek) => cx('Bash', { command: c }, ek), (y) => cx('apply_patch', { command: `*** Begin Patch\n*** Add File: ${y}\n+x\n*** End Patch` }), (a) => cx('spawn_agent', { agent_type: a, message: 'x' })],
]) {
  test(`${ad}: tur sırasında yalnız izinli komut, dosya ve ajan`, () => icinde((kok) => {
    const k = (g) => gonder(kok, g);
    assert.equal(k(komut(BASLA)), 'gecer');
    for (const c of ['git status', 'git ls-files', 'cat src/a.ts', "sed -n '1,200p' src/a.ts", 'nl -ba src/a.ts', 'head -n 5 src/a.ts', 'ls -la src', 'npm audit --json',
      'node .claude/skills/guvenlik-turu/scripts/baslat.mjs dal hafif']) assert.equal(k(komut(c)), 'gecer', c);
    for (const c of ['npm test', 'rm src/a.ts', 'cat .env', 'cat src/duz.txt', 'cat src/dis.txt', 'cat ../x', 'cat src/a.ts > y', 'cat src/a.ts | sh', "sed -i 's/x/y/' src/a.ts", "sed -n '1e id' src/a.ts",
      'tail -f src/a.ts', 'cat', 'ls /', 'git show HEAD:.env', `${BASLA} && rm x`, 'echo guvenlik-turu/scripts/', '']) assert.equal(k(komut(c)), 'deny', c);
    assert.equal(k(yaz('.claude/guvenlik/raporlar/t/aday-1.md')), 'gecer');
    assert.equal(k(yaz(join(kok, '.claude/guvenlik/profil.md'))), 'gecer');
    for (const y of ['src/a.ts', '.claude/hooks/guvenlik-tur-kapisi.mjs', '.claude/guvenlik/raporlar/../../x', '.claude/guvenlik/etkin/x']) assert.equal(k(yaz(y)), 'deny', y);
    assert.equal(k(ajan('guvenlik-inceleyici')), 'gecer');
    for (const a of ['self', 'worker', undefined]) assert.equal(k(ajan(a)), 'deny', String(a));
    assert.equal(k(komut('git status', { cwd: join(kok, 'src') })), 'deny', 'kök dışı klasör');
    // Başka oturum etkilenmez.
    assert.equal(k(komut('npm test', { session_id: 'baska', conversationId: 'baska', rootConversationId: 'baska' })), 'gecer');
  }));
}

test('agy: gizli dosya okuma, ayrı çalışma ağacı, çoklu ajan, yeni ajan tanımı ve MCP engellenir', () => icinde((kok) => {
  const k = (...g) => gonder(kok, agy(...g));
  k('run_command', { CommandLine: BASLA });
  assert.equal(k('read_file', { Path: join(kok, 'src/a.ts') }), 'gecer');
  assert.equal(k('read_file', { Path: join(kok, '.env') }), 'deny');
  assert.equal(k('read_file', {}), 'deny');
  assert.equal(k('edit_file', { Path: 'src/a.ts' }), 'deny');
  assert.equal(k('invoke_subagent', { Subagents: [{ TypeName: 'guvenlik-liste', Workspace: 'branch' }] }), 'deny');
  assert.equal(k('invoke_subagent', { Subagents: [{ TypeName: 'guvenlik-liste', Workspace: 'inherit' }, { TypeName: 'self' }] }), 'deny');
  // agy 1.6.3'ün gerçekte gönderdiği düz biçim
  assert.equal(k('invoke_subagent', { Prompt: 'x', Role: 'y', TypeName: 'guvenlik-harita', Workspace: 'inherit' }), 'gecer');
  assert.equal(k('invoke_subagent', { TypeName: 'self', Workspace: 'inherit' }), 'deny');
  assert.equal(k('invoke_subagent', { TypeName: 'guvenlik-harita', Workspace: 'branch' }), 'deny');
  assert.equal(k('invoke_subagent', { TypeName: 'self', Subagents: [{ TypeName: 'guvenlik-harita' }] }), 'deny');
  for (const a of ['define_subagent', 'call_mcp_tool', 'mcp_x_y', 'schedule', 'write_to_file', '']) assert.equal(k(a, {}), 'deny', a);
  for (const a of ['send_message', 'ask_question', 'manage_subagents']) assert.equal(k(a, {}), 'gecer', a);
}));

test('codex: yamadaki her dosya denetlenir; yolsuz yama ve MCP engellenir', () => icinde((kok) => {
  const k = (...g) => gonder(kok, cx(...g));
  k('Bash', { command: BASLA });
  const R = '.claude/guvenlik/raporlar/t/a.md';
  for (const y of [`*** Add File: ${R}\n+x\n*** Update File: src/a.ts`, `*** Update File: ${R}\n*** Move to: src/b.ts`, `*** Add File: ${R}\n+x\n*** Delete File: src/a.ts`, 'bozuk'])
    assert.equal(k('apply_patch', { command: y }), 'deny', y);
  assert.equal(k('mcp__fs__write', {}), 'deny');
  assert.equal(k('update_plan', {}), 'gecer');
  assert.equal(k('Bash', { command: 'git status', workdir: '/tmp' }), 'deny');
}));

test('bozuk girdi, eksik kural dosyası ve kimliksiz tur engellenir', () => icinde((kok) => {
  for (const arac of ['agy', 'codex']) assert.equal(gonder(kok, [arac, '{bozuk']), 'deny');
  assert.equal(gonder(kok, ['codex', { tool_name: 'Bash', tool_input: { command: BASLA } }]), 'deny');
  gonder(kok, cx('Bash', { command: BASLA }));
  rmSync(join(kok, '.claude/hooks/guvenlik-tur-kapisi.mjs'));
  assert.equal(gonder(kok, cx('Bash', { command: 'git status' })), 'deny');
}));

test('bağlantı dosyaları: her Claude ajanının iki araçta karşılığı var, asıl dosyayı gösterir; kancalar doğru betiği çağırır', () => {
  const oku = (y) => readFileSync(join(DEPO, y), 'utf8');
  const adlar = (k, u) => readdirSync(join(DEPO, k)).filter((f) => f.startsWith('guvenlik-') && f.endsWith(u)).map((f) => f.slice(0, -u.length)).sort();
  const asil = adlar('.claude/agents', '.md');
  assert.deepEqual(adlar('.agents/agents', '.md'), asil);
  assert.deepEqual(adlar('.codex/agents', '.toml'), asil);
  for (const a of asil) {
    for (const y of [`.agents/agents/${a}.md`, `.codex/agents/${a}.toml`]) assert.ok(oku(y).includes(`.claude/agents/${a}.md`) && /^name\s*[:=]\s*"?guvenlik-/m.test(oku(y)), y);
  }
  const agyK = JSON.parse(oku('.agents/hooks.json'))['guvenlik-turu'].PreToolUse[0].hooks[0].command;
  const cxK = JSON.parse(oku('.codex/hooks.json')).hooks.PreToolUse[0].hooks[0].command;
  assert.match(agyK, /guvenlik-diger-araclar\.mjs" agy$/);
  assert.match(cxK, /guvenlik-diger-araclar\.mjs" codex$/);
  const beceri = oku('.agents/skills/guvenlik-turu/SKILL.md');
  assert.ok(beceri.includes(BASLA) && beceri.includes('.claude/skills/guvenlik-turu/SKILL.md'));
});

test('hooks.json komutları kabukta gerçekten çalışır (alt klasörden de)', () => icinde((kok) => {
  spawnSync('git', ['init', '-q'], { cwd: kok });
  for (const [dosya, al, g] of [['.agents/hooks.json', (j) => j['guvenlik-turu'].PreToolUse[0].hooks[0].command, agy('run_command', { CommandLine: 'git show HEAD:.env' })],
    ['.codex/hooks.json', (j) => j.hooks.PreToolUse[0].hooks[0].command, cx('Bash', { command: 'git show HEAD:.env' })]]) {
    gonder(kok, g[0] === 'agy' ? agy('run_command', { CommandLine: BASLA }) : cx('Bash', { command: BASLA }));
    const r = spawnSync('sh', ['-c', al(JSON.parse(readFileSync(join(DEPO, dosya), 'utf8')))], { cwd: join(kok, 'src'), encoding: 'utf8', input: JSON.stringify({ cwd: kok, ...g[1] }) });
    assert.match(r.stdout, /deny/, dosya + r.stderr);
  }
}));

test('proje sembolik bağlı yoldan açılsa da bütün kancalar engeller', () => icinde((kok) => {
  const bag = `${kok}-bag`;
  symlinkSync(kok, bag);
  try {
    const girdi = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'rm -rf x' } });
    for (const f of ['guvenlik-tur-kapisi', 'guvenlik-yalniz-git']) assert.equal(spawnSync('node', [join(bag, `.claude/hooks/${f}.mjs`)], { input: girdi }).status, 2, f);
    gonder(bag, cx('Bash', { command: BASLA }));
    assert.equal(gonder(bag, cx('Bash', { command: 'rm -rf x' })), 'deny');
    assert.equal(gonder(bag, cx('Bash', { command: 'git status' })), 'gecer');
  } finally { rmSync(bag); }
}));
