// guvenlik-diger-araclar.mjs testleri: Antigravity, Codex ve OpenCode girdileri (alan adları resmî belgelerden), tur öncesi/sonrası, eklenti ve bağlantı dosyaları.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
const oc = (tool, input, ek = {}) => ['opencode', { tool, input, sessionID: 'alt', rootSessionID: 'ana', ...ek }];

function gonder(kok, [arac, girdi]) {
  const r = spawnSync('node', [join(kok, '.claude/hooks/guvenlik-diger-araclar.mjs'), arac], { cwd: kok, encoding: 'utf8', input: typeof girdi === 'string' ? girdi : JSON.stringify({ cwd: kok, ...girdi }) });
  assert.equal(r.status, 0, r.stderr); // agy yalnız çıkış 0 + JSON'u karar sayar
  const j = r.stdout ? JSON.parse(r.stdout) : {};
  return j.decision ?? j.hookSpecificOutput?.permissionDecision ?? 'gecer';
}
const icinde = (is) => { const kok = proje(); try { is(kok); } finally { rmSync(kok, { recursive: true, force: true }); } };

test('tur yokken hiçbir işe karışmaz ve iz bırakmaz', () => icinde((kok) => {
  for (const g of [agy('run_command', { CommandLine: 'npm test && rm x' }), agy('write_file', { Path: 'src/a.ts' }), cx('Bash', { command: 'npm install' }), cx('apply_patch', { command: '*** Update File: src/a.ts' }), oc('shell', { command: 'npm test && rm x' }), oc('write', { path: 'src/a.ts' })])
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
  ['opencode', (c, ek) => oc('shell', { command: c }, ek), (y) => oc('write', { path: y, content: 'x' }), (a) => oc('subagent', { agent: a, description: 'd', prompt: 'x' })],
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
    for (const a of ['self', 'worker', 'general', undefined]) assert.equal(k(ajan(a)), 'deny', String(a));
    assert.equal(k(komut('git status', { cwd: join(kok, 'src') })), 'deny', 'kök dışı klasör');
    // Başka oturum etkilenmez.
    assert.equal(k(komut('npm test', { session_id: 'baska', conversationId: 'baska', rootConversationId: 'baska', sessionID: 'baska', rootSessionID: 'baska' })), 'gecer');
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

test('opencode: gizli dosya/bağ okuma, arama, yama, ağ, Code Mode ve MCP engellenir', () => icinde((kok) => {
  const k = (...g) => gonder(kok, oc(...g));
  k('shell', { command: BASLA });
  assert.equal(k('read', { path: join(kok, 'src/a.ts') }), 'gecer');
  assert.equal(k('read', { path: '.' }), 'gecer');
  for (const y of [join(kok, '.env'), 'src/duz.txt', 'src/dis.txt', '/etc/hosts', '']) assert.equal(k('read', { path: y }), 'deny', y);
  assert.equal(k('read', {}), 'deny');
  assert.equal(k('edit', { path: 'src/a.ts' }), 'deny');
  assert.equal(k('edit', { path: '.claude/guvenlik/profil.md' }), 'gecer');
  const R = '.claude/guvenlik/raporlar/t/a.md';
  assert.equal(k('patch', { patchText: `*** Begin Patch\n*** Add File: ${R}\n+x\n*** End Patch` }), 'gecer');
  for (const y of [`*** Add File: ${R}\n+x\n*** Update File: src/a.ts`, `*** Update File: ${R}\n*** Move to: src/b.ts`, 'bozuk'])
    assert.equal(k('patch', { patchText: y }), 'deny', y);
  assert.equal(k('grep', { pattern: 'secret', path: 'src' }), 'gecer');
  assert.equal(k('glob', { pattern: 'src/**/*.ts' }), 'gecer');
  for (const [t, inp] of [['grep', { pattern: '.', path: '.env' }], ['grep', { pattern: '.', path: 'src/duz.txt' }], ['grep', { pattern: '.', path: '/etc' }],
    ['grep', { pattern: '.', include: '*.pem' }], ['glob', { pattern: '**/.env*' }], ['glob', { pattern: '*', path: '/etc' }]])
    assert.equal(k(t, inp), 'deny', JSON.stringify([t, inp]));
  assert.equal(k('shell', { command: 'git status', workdir: '/tmp' }, { cwd: '/tmp' }), 'deny');
  assert.equal(k('shell', { command: 'git status', workdir: 'src' }, { cwd: '' }), 'deny');
  for (const a of ['execute', 'webfetch', 'websearch', 'generate_image', 'browser', 'opencode_worktree_create', 'postgres_query', 'github_create_issue', ''])
    assert.equal(k(a, {}), 'deny', a);
  for (const a of ['question', 'skill', 'todowrite', 'todoread']) assert.equal(k(a, {}), 'gecer', a);
}));

test('opencode eklentisi: alt ajan parentID kök oturuma çözülür, başka oturum/proje etkilenmez, hata kapalıdır', async () => {
  const kok = proje();
  try {
    mkdirSync(join(kok, '.opencode/plugins'), { recursive: true });
    cpSync(join(DEPO, '.opencode/plugins/guvenlik-turu.js'), join(kok, '.opencode/plugins/guvenlik-turu.js'));
    const mod = await import(`${pathToFileURL(join(kok, '.opencode/plugins/guvenlik-turu.js')).href}?t=${Date.now()}`);
    assert.equal(mod.default.id, 'guvenlik-turu');
    let kancaFn;
    let oturumSorgusu = 0;
    const oturumlar = {
      ana: { id: 'ana', location: { directory: kok } },
      alt: { id: 'alt', parentID: 'ana', location: { directory: kok } },
      baska: { id: 'baska', location: { directory: kok } },
      disProje: { id: 'disProje', location: { directory: '/tmp' } },
    };
    await mod.default.setup({
      location: { directory: kok },
      session: {
        async get({ sessionID }) {
          oturumSorgusu++;
          if (sessionID === 'bozuk') throw new Error('db yok');
          return oturumlar[sessionID];
        },
      },
      tool: { async hook(ad, fn) { assert.equal(ad, 'execute.before'); kancaFn = fn; } },
    });
    // Tur yokken normal işe karışmaz ve oturum sorgusu bile yapmaz.
    await kancaFn({ tool: 'shell', sessionID: 'ana', input: { command: 'npm test' } });
    assert.equal(oturumSorgusu, 0);
    // Başka projeden gelen basla bu projenin izini açmaz.
    await kancaFn({ tool: 'shell', sessionID: 'disProje', input: { command: BASLA } });
    assert.ok(!existsSync(join(kok, '.claude/guvenlik/etkin')));
    // Tur bu projede başlar → basla KORUMA AÇIK verir.
    await kancaFn({ tool: 'shell', sessionID: 'ana', input: { command: BASLA } });
    assert.match(spawnSync('node', ['.claude/hooks/guvenlik-diger-araclar.mjs', 'basla'], { cwd: kok, encoding: 'utf8' }).stdout, /KORUMA AÇIK/);
    // Alt ajan (parentID → ana) aynı tur kapısına tabidir.
    await kancaFn({ tool: 'shell', sessionID: 'alt', input: { command: 'git status' } });
    await assert.rejects(() => kancaFn({ tool: 'shell', sessionID: 'alt', input: { command: 'rm -rf x' } }), /Güvenlik turunda Bash/);
    await assert.rejects(() => kancaFn({ tool: 'read', sessionID: 'alt', input: { path: 'src/duz.txt' } }), /Gizli dosya/);
    await assert.rejects(() => kancaFn({ tool: 'execute', sessionID: 'ana', input: {} }), /kapalı/);
    await assert.rejects(() => kancaFn({ tool: 'shell', sessionID: 'ana', input: { command: 'git status', workdir: 'src' } }), /proje kökünden/);
    // Başka oturum serbest kalır.
    await kancaFn({ tool: 'shell', sessionID: 'baska', input: { command: 'npm test' } });
    // Oturum doğrulanamazsa hata fırlatarak engeller (fail-closed).
    await assert.rejects(() => kancaFn({ tool: 'shell', sessionID: 'bozuk', input: { command: 'git status' } }), /engellendi/);
    // Sanal/olmayan process.argv[1] (ör. OpenCode Bun /$bunfs) ile modül içe aktarma çökmez.
    const eskiArgv1 = process.argv[1];
    try {
      process.argv[1] = '/$bunfs/root/opencode';
      const tekrar = await import(`${pathToFileURL(join(kok, '.claude/hooks/guvenlik-diger-araclar.mjs')).href}?bunfs=${Date.now()}`);
      assert.equal(typeof tekrar.karar, 'function');
    } finally {
      process.argv[1] = eskiArgv1;
    }
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test('bozuk girdi, eksik kural dosyası ve kimliksiz tur engellenir', () => icinde((kok) => {
  for (const arac of ['agy', 'codex', 'opencode']) assert.equal(gonder(kok, [arac, '{bozuk']), 'deny');
  assert.equal(gonder(kok, ['codex', { tool_name: 'Bash', tool_input: { command: BASLA } }]), 'deny');
  assert.equal(gonder(kok, ['opencode', { tool: 'shell', input: { command: BASLA } }]), 'deny');
  gonder(kok, cx('Bash', { command: BASLA }));
  rmSync(join(kok, '.claude/hooks/guvenlik-tur-kapisi.mjs'));
  assert.equal(gonder(kok, cx('Bash', { command: 'git status' })), 'deny');
}));

test('bağlantı dosyaları: her Claude ajanının üç araçta karşılığı var, asıl dosyayı gösterir; kancalar doğru betiği çağırır', () => {
  const oku = (y) => readFileSync(join(DEPO, y), 'utf8');
  const adlar = (k, u) => readdirSync(join(DEPO, k)).filter((f) => f.startsWith('guvenlik-') && f.endsWith(u)).map((f) => f.slice(0, -u.length)).sort();
  const asil = adlar('.claude/agents', '.md');
  assert.deepEqual(adlar('.agents/agents', '.md'), asil);
  assert.deepEqual(adlar('.codex/agents', '.toml'), asil);
  assert.deepEqual(adlar('.opencode/agents', '.md'), asil);
  for (const a of asil) {
    for (const y of [`.agents/agents/${a}.md`, `.codex/agents/${a}.toml`, `.opencode/agents/${a}.md`])
      assert.ok(oku(y).includes(`.claude/agents/${a}.md`) && /^name\s*[:=]\s*"?guvenlik-/m.test(oku(y)), y);
    const ocAjan = oku(`.opencode/agents/${a}.md`);
    assert.ok(/^mode:\s*subagent$/m.test(ocAjan) && ocAjan.includes('resource: "*.env"'), a);
  }
  const agyK = JSON.parse(oku('.agents/hooks.json'))['guvenlik-turu'].PreToolUse[0].hooks[0].command;
  const cxK = JSON.parse(oku('.codex/hooks.json')).hooks.PreToolUse[0].hooks[0].command;
  assert.match(agyK, /guvenlik-diger-araclar\.mjs" agy$/);
  assert.match(cxK, /guvenlik-diger-araclar\.mjs" codex$/);
  assert.ok(oku('.opencode/plugins/guvenlik-turu.js').includes('guvenlik-diger-araclar.mjs'));
  for (const b of ['.agents/skills/guvenlik-turu/SKILL.md', '.opencode/skills/guvenlik-turu/SKILL.md']) {
    const beceri = oku(b);
    assert.ok(beceri.includes(BASLA) && beceri.includes('.claude/skills/guvenlik-turu/SKILL.md'), b);
  }
  const komut = oku('.opencode/commands/guvenlik-turu.md');
  assert.ok(komut.includes('.opencode/skills/guvenlik-turu/SKILL.md') && komut.includes('$ARGUMENTS'));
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
